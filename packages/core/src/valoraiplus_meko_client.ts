/**
 * ValorAiPlus//e — Meko client.
 *
 * Live mode uses the Meko local/Cloud REST API (/api/v1) and the stateless
 * MCP endpoint (/mcp). Verified against Meko 1.20261126.1 on 2026-12-06.
 * Mock mode implements the same interface in memory and is always labelled.
 *
 * Mapping notes and version differences live in
 * docs/valoraiplus_meko_mapping.md.
 */

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { createHash } from "node:crypto";
import type {
  ContextSearchResult,
  MekoConversation,
  MekoConversationTurn,
  MekoDatapack,
  RetrievedMemory,
  RetrievedRule,
} from "./valoraiplus_types.js";

export interface MekoConfig {
  baseUrl: string;
  apiKey: string;
  mock: boolean;
}

/**
 * Normalize a Meko knowledge-base chunk into per-rule sections.
 *
 * Meko returns reranked chunks that can span several policy headings, and it
 * may render markdown headings as "Section: ... > POL-x.y Title" lines. Naive
 * ID extraction attaches the whole chunk to every ID it mentions (including
 * cross-references in the body), which mislabels the evidence. Split only at
 * real headings and keep each rule's own text.
 */
export function splitPolicyChunk(text: string, score?: number): RetrievedRule[] {
  const heading = /^(?:###\s*(?<markdown>POL-\d+\.\d+[^\n]*)|Section:.*?>\s*(?<section>POL-\d+\.\d+[^\n]*))/m;
  const parts = text
    .split(/(?=^(?:###\s*POL-\d+\.\d+|Section:.*?>\s*POL-\d+\.\d+))/gm)
    .map((part) => part.trim())
    .filter(Boolean);

  const rules: RetrievedRule[] = [];
  for (const part of parts) {
    const match = part.match(heading);
    const id = (match?.groups?.markdown ?? match?.groups?.section)?.match(/POL-\d+\.\d+/)?.[0];
    if (!id) continue;
    const cleaned = part
      .split("\n")
      .filter((line) => !line.startsWith("Document:"))
      .join("\n")
      .replace(/^Section:.*?>\s*(POL-\d+\.\d+[^\n]*)/m, "$1")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    rules.push({ id, text: cleaned, score, source: "knowledge_base" });
  }
  return rules;
}

export class MekoError extends Error {
  readonly code: string | number;
  readonly status?: number;

  constructor(message: string, code: string | number = "MEKO_ERROR", status?: number) {
    super(message);
    this.name = "MekoError";
    this.code = code;
    this.status = status;
  }
}

export interface SearchInput {
  datapackId: string;
  query: string;
  conversationId: string;
  agentId: string;
  limit?: number;
  forceSource?: "memory" | "knowledge_base" | "conversation" | "auto";
}

export interface AddMemoryInput {
  datapackId: string;
  conversationId: string;
  agentId: string;
  text: string;
  metadata?: Record<string, unknown>;
}

export interface AddTurnInput {
  datapackId: string;
  conversationId: string;
  agentId: string;
  input: string;
  output: string;
  reasoning: string;
  plan: string[];
  metadata?: Record<string, unknown>;
  seed?: string;
}

export interface PutArtifactInput {
  datapackId: string;
  conversationId: string;
  agentId: string;
  filename: string;
  contentBase64: string;
  contentType: string;
}

export interface MekoClient {
  readonly mode: "live" | "mock";
  health(): Promise<{ ok: boolean; version?: string; mode: "live" | "mock" }>;
  listDatapacks(): Promise<MekoDatapack[]>;
  ensureDatapack(name: string, description: string): Promise<MekoDatapack>;
  uploadKnowledgeFile(
    datapackId: string,
    filePath: string,
    conversationId: string,
  ): Promise<{ documentKey: string; state: string }>;
  waitForKnowledge(
    datapackId: string,
    documentKey: string,
    timeoutMs?: number,
  ): Promise<{ state: string; chunks: number }>;
  search(input: SearchInput): Promise<ContextSearchResult>;
  addMemory(input: AddMemoryInput): Promise<{ id: string; text: string }>;
  createConversation(input: {
    datapackId: string;
    agentId: string;
    title: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ id: string }>;
  addTurn(input: AddTurnInput): Promise<{ messageId: string }>;
  trackTokenUsage(input: {
    datapackId: string;
    conversationId: string;
    name: string;
    inputTokens: number;
    outputTokens: number;
    model: string;
  }): Promise<{ supported: boolean }>;
  putArtifact(input: PutArtifactInput): Promise<{ contentHash: string; sizeBytes: number }>;
  getArtifact(datapackId: string, contentHash: string): Promise<{ contentBase64: string }>;
  getConversation(datapackId: string, conversationId: string): Promise<MekoConversation | null>;
  listConversations(datapackId: string): Promise<Array<{ id: string; title: string }>>;
  deleteConversation(datapackId: string, conversationId: string, agentId?: string): Promise<void>;
  deleteAllMemories(datapackId: string, agentId: string): Promise<void>;
  getMetrics(datapackId: string): Promise<Record<string, unknown>>;
  hasTool(name: string): Promise<boolean>;
}

export function loadMekoConfig(env: NodeJS.ProcessEnv = process.env): MekoConfig {
  return {
    baseUrl: (env.MEKO_BASE_URL || "http://127.0.0.1:7777").replace(/\/+$/, ""),
    apiKey: env.MEKO_API_KEY || "",
    mock: String(env.MOCK_MEKO || "false").toLowerCase() === "true",
  };
}

export function createMekoClient(config: MekoConfig): MekoClient {
  return config.mock ? new MockMekoClient() : new LiveMekoClient(config);
}

/* ------------------------------------------------------------------ */
/* Live client                                                         */
/* ------------------------------------------------------------------ */

class LiveMekoClient implements MekoClient {
  readonly mode = "live" as const;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private rpcId = 0;
  private tools: Set<string> | null = null;

  constructor(config: MekoConfig) {
    this.baseUrl = config.baseUrl;
    this.apiKey = config.apiKey;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
  }

  private async rest<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers: { ...this.headers(), ...(init.headers ?? {}) },
    });
    const text = await response.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      throw new MekoError(`Meko returned non-JSON (${response.status}): ${text.slice(0, 200)}`, "INVALID_JSON", response.status);
    }
    if (!response.ok) {
      const envelope = body as { error?: { code?: string; message?: string } } | null;
      throw new MekoError(
        envelope?.error?.message || `Meko REST ${path} failed with ${response.status}`,
        envelope?.error?.code || "HTTP_ERROR",
        response.status,
      );
    }
    const envelope = body as { data?: T; error?: { code?: string; message?: string } } | null;
    if (envelope && typeof envelope === "object" && "error" in envelope && envelope.error) {
      throw new MekoError(envelope.error.message || "Meko returned an error", envelope.error.code || "MEKO_ERROR", response.status);
    }
    return (envelope && typeof envelope === "object" && "data" in envelope ? envelope.data : body) as T;
  }

  private async rpc(method: string, params: Record<string, unknown>): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}/mcp`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ jsonrpc: "2.0", id: ++this.rpcId, method, params }),
    });
    const text = await response.text();
    let body: {
      result?: { content?: Array<{ text?: string }>; structuredContent?: { result?: string }; isError?: boolean };
      error?: { code?: number; message?: string };
    };
    try {
      body = JSON.parse(text);
    } catch {
      throw new MekoError(`Meko MCP returned non-JSON (${response.status}): ${text.slice(0, 200)}`, "INVALID_JSON", response.status);
    }
    if (!response.ok || body.error) {
      throw new MekoError(body.error?.message || `Meko MCP failed with ${response.status}`, body.error?.code ?? "MCP_ERROR", response.status);
    }
    const raw = body.result?.content?.[0]?.text ?? body.result?.structuredContent?.result ?? null;
    let parsed: unknown = raw;
    if (typeof raw === "string") {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = raw;
      }
    }
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const toolError = parsed as { error: string; detail?: string };
      throw new MekoError(toolError.detail || toolError.error, toolError.error);
    }
    return parsed;
  }

  private async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    return this.rpc("tools/call", { name, arguments: args });
  }

  async hasTool(name: string): Promise<boolean> {
    if (!this.tools) {
      try {
        const result = (await this.rpc("tools/list", {})) as { tools?: Array<{ name: string }> };
        this.tools = new Set((result.tools ?? []).map((tool) => tool.name));
      } catch {
        this.tools = new Set();
      }
    }
    return this.tools.has(name);
  }

  async health(): Promise<{ ok: boolean; version?: string; mode: "live" }> {
    try {
      const response = await fetch(`${this.baseUrl}/healthz`);
      if (!response.ok) return { ok: false, mode: "live" };
      const body = (await response.json()) as { data?: { status?: string; version?: string } };
      return { ok: body.data?.status === "ok", version: body.data?.version, mode: "live" };
    } catch {
      return { ok: false, mode: "live" };
    }
  }

  async listDatapacks(): Promise<MekoDatapack[]> {
    const rows = await this.rest<Array<{ datapack_id: string; datapack_name: string; description?: string }>>("/datapacks");
    return rows.map((row) => ({
      id: row.datapack_id,
      name: row.datapack_name,
      description: row.description ?? "",
    }));
  }

  async ensureDatapack(name: string, description: string): Promise<MekoDatapack> {
    const existing = (await this.listDatapacks()).find((datapack) => datapack.name === name);
    if (existing) return existing;
    const created = await this.rest<{ datapack_id: string; name: string }>("/datapacks", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    });
    return { id: created.datapack_id, name: created.name ?? name, description };
  }

  async uploadKnowledgeFile(
    datapackId: string,
    filePath: string,
    conversationId: string,
  ): Promise<{ documentKey: string; state: string }> {
    const result = (await this.callTool("knowledgebase_upload_file", {
      datapack_id: datapackId,
      conversation_id: conversationId,
      path: filePath,
      agent_id: "valoraiplus_system",
    })) as { document_key?: string; state?: string; already_uploaded?: boolean };
    if (!result?.document_key) {
      throw new MekoError("knowledgebase_upload_file returned no document_key", "UPLOAD_FAILED");
    }
    return { documentKey: result.document_key, state: result.state ?? "indexing" };
  }

  async waitForKnowledge(
    datapackId: string,
    documentKey: string,
    timeoutMs = 60_000,
  ): Promise<{ state: string; chunks: number }> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const status = await this.rest<{
        state: string;
        document?: { chunks_processed?: number };
        chunks_processed?: number;
      }>(
        `/datapacks/${datapackId}/knowledge-bases/document-status?document_key=${encodeURIComponent(documentKey)}`,
      );
      if (status.state === "completed") {
        return { state: status.state, chunks: status.document?.chunks_processed ?? status.chunks_processed ?? 0 };
      }
      if (status.state === "failed") {
        throw new MekoError(`Knowledge indexing failed for ${basename(documentKey)}`, "INDEX_FAILED");
      }
      await sleep(700);
    }
    throw new MekoError(`Knowledge indexing timed out for ${basename(documentKey)}`, "INDEX_TIMEOUT");
  }

  async search(input: SearchInput): Promise<ContextSearchResult> {
    const data = await this.rest<{
      results?: RawResults;
      token_savings?: Record<string, unknown>;
    }>(`/datapacks/${input.datapackId}/search`, {
      method: "POST",
      body: JSON.stringify({
        query: input.query,
        limit: input.limit ?? 8,
        force_source: input.forceSource && input.forceSource !== "auto" ? input.forceSource : undefined,
        agent_id: input.agentId,
        conversation_id: input.conversationId,
      }),
    });
    return normalizeSearch(data?.results ?? (data as unknown as RawResults), data?.token_savings ?? null, data);
  }

  async addMemory(input: AddMemoryInput): Promise<{ id: string; text: string }> {
    const result = (await this.callTool("memory_add", {
      datapack_id: input.datapackId,
      conversation_id: input.conversationId,
      agent_id: input.agentId,
      text: input.text,
      metadata: input.metadata ? JSON.stringify(input.metadata) : undefined,
    })) as { results?: Array<{ id: string; memory?: string }> } | Array<{ id: string; memory?: string }>;
    const rows = Array.isArray(result) ? result : result?.results ?? [];
    const first = rows[0];
    if (!first?.id) throw new MekoError("memory_add returned no memory id", "MEMORY_ADD_FAILED");
    return { id: first.id, text: first.memory ?? input.text };
  }

  async createConversation(input: {
    datapackId: string;
    agentId: string;
    title: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ id: string }> {
    const result = (await this.callTool("conversation_create", {
      datapack_id: input.datapackId,
      agent_id: input.agentId,
      title: input.title,
      metadata: input.metadata ? JSON.stringify(input.metadata) : undefined,
    })) as { id?: string; conversation_id?: string };
    const id = result?.id ?? result?.conversation_id;
    if (!id) throw new MekoError("conversation_create returned no id", "CONVERSATION_CREATE_FAILED");
    return { id };
  }

  async addTurn(input: AddTurnInput): Promise<{ messageId: string }> {
    const result = (await this.callTool("conversation_add_message", {
      datapack_id: input.datapackId,
      conversation_id: input.conversationId,
      agent_id: input.agentId,
      input: input.input,
      output: input.output,
      reasoning: input.reasoning,
      plan: input.plan,
      metadata: input.metadata ? JSON.stringify(input.metadata) : undefined,
      seed: input.seed,
    })) as { message_id?: string; id?: string };
    const messageId = result?.message_id ?? result?.id;
    if (!messageId) throw new MekoError("conversation_add_message returned no message id", "TURN_FAILED");
    return { messageId };
  }

  async trackTokenUsage(input: {
    datapackId: string;
    conversationId: string;
    name: string;
    inputTokens: number;
    outputTokens: number;
    model: string;
  }): Promise<{ supported: boolean }> {
    if (!(await this.hasTool("track_token_usage"))) {
      return { supported: false };
    }
    await this.callTool("track_token_usage", {
      datapack_id: input.datapackId,
      conversation_id: input.conversationId,
      name: input.name,
      input_tokens: input.inputTokens,
      output_tokens: input.outputTokens,
      total_tokens: input.inputTokens + input.outputTokens,
      model: input.model,
    });
    return { supported: true };
  }

  async putArtifact(input: PutArtifactInput): Promise<{ contentHash: string; sizeBytes: number }> {
    const result = (await this.callTool("artifact_put", {
      datapack_id: input.datapackId,
      conversation_id: input.conversationId,
      agent_id: input.agentId,
      filename: input.filename,
      content_base64: input.contentBase64,
      content_type: input.contentType,
    })) as { content_hash?: string; hash?: string; sha256?: string; size_bytes?: number };
    const contentHash = result?.content_hash ?? result?.hash ?? result?.sha256;
    if (!contentHash) throw new MekoError("artifact_put returned no content hash", "ARTIFACT_FAILED");
    return {
      contentHash,
      sizeBytes: result?.size_bytes ?? Buffer.from(input.contentBase64, "base64").byteLength,
    };
  }

  async getArtifact(datapackId: string, contentHash: string): Promise<{ contentBase64: string }> {
    const result = (await this.callTool("artifact_get", {
      datapack_id: datapackId,
      content_hash: contentHash,
    })) as { content_base64?: string; content?: string; path?: string };
    return { contentBase64: result?.content_base64 ?? result?.content ?? "" };
  }

  async getConversation(datapackId: string, conversationId: string): Promise<MekoConversation | null> {
    try {
      const data = await this.rest<{
        conversation?: {
          id: string;
          agent_id?: string;
          title?: string;
          thread?: RawThreadTurn[];
        };
      }>(`/datapacks/${datapackId}/conversations/${conversationId}`);
      const conversation = data?.conversation;
      if (!conversation) return null;
      return {
        id: conversation.id,
        title: conversation.title ?? "",
        agentId: conversation.agent_id ?? "",
        turns: (conversation.thread ?? []).map(mapThreadTurn),
        raw: data,
      };
    } catch (error) {
      if (error instanceof MekoError && error.status === 404) return null;
      throw error;
    }
  }

  async listConversations(datapackId: string): Promise<Array<{ id: string; title: string }>> {
    const data = await this.rest<{
      conversations?: Array<{ id: string; title?: string }>;
    }>(`/datapacks/${datapackId}/conversations`);
    return (data?.conversations ?? []).map((conversation) => ({
      id: conversation.id,
      title: conversation.title ?? "",
    }));
  }

  async deleteConversation(datapackId: string, conversationId: string, agentId = "valoraiplus_system"): Promise<void> {
    await this.callTool("conversation_delete", {
      datapack_id: datapackId,
      conversation_id: conversationId,
      agent_id: agentId,
    }).catch(() => undefined);
  }

  async deleteAllMemories(datapackId: string, agentId: string): Promise<void> {
    await this.callTool("memory_delete_all", {
      datapack_id: datapackId,
      agent_id: agentId,
    }).catch(() => undefined);
  }

  async getMetrics(datapackId: string): Promise<Record<string, unknown>> {
    try {
      return await this.rest<Record<string, unknown>>(`/datapacks/${datapackId}/metrics`);
    } catch {
      return {};
    }
  }
}

/* ------------------------------------------------------------------ */
/* Mock client                                                         */
/* ------------------------------------------------------------------ */

interface MockDatapack extends MekoDatapack {
  knowledge: Array<{ id: string; text: string; documentKey: string }>;
  memories: Array<{ id: string; text: string; agentId: string; metadata: Record<string, unknown> }>;
  conversations: Map<string, MekoConversation>;
  artifacts: Map<string, { contentBase64: string; sizeBytes: number }>;
}

class MockMekoClient implements MekoClient {
  readonly mode = "mock" as const;
  private datapacks = new Map<string, MockDatapack>();
  private nextId = 1;

  private id(prefix: string): string {
    return `${prefix}_${String(this.nextId++).padStart(4, "0")}`;
  }

  private datapack(name: string): MockDatapack | undefined {
    return [...this.datapacks.values()].find((datapack) => datapack.name === name);
  }

  async health(): Promise<{ ok: boolean; version?: string; mode: "mock" }> {
    return { ok: true, version: "mock", mode: "mock" };
  }

  async listDatapacks(): Promise<MekoDatapack[]> {
    return [...this.datapacks.values()].map(({ id, name, description }) => ({ id, name, description }));
  }

  async ensureDatapack(name: string, description: string): Promise<MekoDatapack> {
    const existing = this.datapack(name);
    if (existing) return { id: existing.id, name: existing.name, description: existing.description };
    const datapack: MockDatapack = {
      id: this.id("dp"),
      name,
      description,
      knowledge: [],
      memories: [],
      conversations: new Map(),
      artifacts: new Map(),
    };
    this.datapacks.set(datapack.id, datapack);
    return { id: datapack.id, name, description };
  }

  private require(datapackId: string): MockDatapack {
    const datapack = this.datapacks.get(datapackId);
    if (!datapack) throw new MekoError(`Mock datapack ${datapackId} not found`, "NOT_FOUND");
    return datapack;
  }

  async uploadKnowledgeFile(
    datapackId: string,
    filePath: string,
    _conversationId: string,
  ): Promise<{ documentKey: string; state: string }> {
    const datapack = this.require(datapackId);
    const content = await readFile(filePath, "utf8");
    const documentKey = `mock/${basename(filePath)}`;
    datapack.knowledge = datapack.knowledge.filter((chunk) => chunk.documentKey !== documentKey);
    const sections = content.split(/\n(?=### )/);
    for (const section of sections) {
      const ruleMatch = section.match(/### (POL-\d+\.\d+[^\n]*)/);
      const text = section.trim();
      if (!text) continue;
      datapack.knowledge.push({
        id: ruleMatch ? ruleMatch[1]!.split(/\s+/)[0]! : this.id("kb"),
        text,
        documentKey,
      });
    }
    return { documentKey, state: "completed" };
  }

  async waitForKnowledge(): Promise<{ state: string; chunks: number }> {
    return { state: "completed", chunks: 1 };
  }

  async search(input: SearchInput): Promise<ContextSearchResult> {
    const datapack = this.require(input.datapackId);
    const terms = tokenize(input.query);
    const limit = input.limit ?? 8;

    const memories: RetrievedMemory[] = datapack.memories
      .map((memory) => ({ memory, score: scoreText(memory.text, terms) }))
      .filter((row) => row.score > 0.12)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ memory, score }) => ({
        id: memory.id,
        text: memory.text,
        score,
        metadata: memory.metadata,
      }));

    const rules: RetrievedRule[] = datapack.knowledge
      .map((chunk) => ({ chunk, score: scoreText(chunk.text, terms) }))
      .filter((row) => row.score > 0.08)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ chunk, score }) => {
        const id = chunk.text.match(/POL-\d+\.\d+/)?.[0] ?? chunk.id;
        return { id, text: chunk.text, score, source: "knowledge_base" as const };
      });

    return {
      memories,
      rules: dedupeRules(rules),
      conversationHits: [],
      tokenSavings: { total_tokens: 10000 },
      raw: { mode: "mock" },
    };
  }

  async addMemory(input: AddMemoryInput): Promise<{ id: string; text: string }> {
    const datapack = this.require(input.datapackId);
    const memory = {
      id: this.id("mem"),
      text: input.text,
      agentId: input.agentId,
      metadata: input.metadata ?? {},
    };
    datapack.memories.push(memory);
    return { id: memory.id, text: memory.text };
  }

  async createConversation(input: {
    datapackId: string;
    agentId: string;
    title: string;
    metadata?: Record<string, unknown>;
  }): Promise<{ id: string }> {
    const datapack = this.require(input.datapackId);
    const conversation: MekoConversation = {
      id: this.id("conv"),
      title: input.title,
      agentId: input.agentId,
      turns: [],
      raw: { mode: "mock", metadata: input.metadata ?? {} },
    };
    datapack.conversations.set(conversation.id, conversation);
    return { id: conversation.id };
  }

  async addTurn(input: AddTurnInput): Promise<{ messageId: string }> {
    const datapack = this.require(input.datapackId);
    const conversation = datapack.conversations.get(input.conversationId);
    if (!conversation) throw new MekoError("Mock conversation not found", "NOT_FOUND");
    const turn: MekoConversationTurn = {
      id: this.id("msg"),
      input: input.input,
      output: input.output,
      reasoning: input.reasoning,
      plan: input.plan,
      agentId: input.agentId,
      createdAt: new Date().toISOString(),
      calls: [],
    };
    conversation.turns.push(turn);
    return { messageId: turn.id };
  }

  async trackTokenUsage(): Promise<{ supported: boolean }> {
    return { supported: false };
  }

  async putArtifact(input: PutArtifactInput): Promise<{ contentHash: string; sizeBytes: number }> {
    const datapack = this.require(input.datapackId);
    const bytes = Buffer.from(input.contentBase64, "base64");
    const contentHash = createHash("sha256").update(bytes).digest("hex");
    datapack.artifacts.set(contentHash, {
      contentBase64: input.contentBase64,
      sizeBytes: bytes.byteLength,
    });
    return { contentHash, sizeBytes: bytes.byteLength };
  }

  async getArtifact(datapackId: string, contentHash: string): Promise<{ contentBase64: string }> {
    const datapack = this.require(datapackId);
    return { contentBase64: datapack.artifacts.get(contentHash)?.contentBase64 ?? "" };
  }

  async getConversation(datapackId: string, conversationId: string): Promise<MekoConversation | null> {
    return this.require(datapackId).conversations.get(conversationId) ?? null;
  }

  async listConversations(datapackId: string): Promise<Array<{ id: string; title: string }>> {
    return [...this.require(datapackId).conversations.values()].map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
    }));
  }

  async deleteConversation(datapackId: string, conversationId: string, _agentId?: string): Promise<void> {
    this.require(datapackId).conversations.delete(conversationId);
  }

  async deleteAllMemories(datapackId: string, agentId: string): Promise<void> {
    const datapack = this.require(datapackId);
    datapack.memories = datapack.memories.filter((memory) => memory.agentId !== agentId);
  }

  async getMetrics(): Promise<Record<string, unknown>> {
    return { mode: "mock" };
  }

  async hasTool(name: string): Promise<boolean> {
    return ["memory_add", "conversation_create", "conversation_add_message", "artifact_put"].includes(name);
  }
}

/* ------------------------------------------------------------------ */
/* Normalization helpers                                               */
/* ------------------------------------------------------------------ */

interface RawResults {
  knowledge_base?: unknown[];
  memory?: unknown[];
  conversation?: { hits?: unknown[]; thread?: unknown[] };
}

interface RawThreadTurn {
  message_id?: string;
  id?: string;
  input?: string;
  output?: string;
  reasoning?: string | null;
  plan?: string[];
  agent_id?: string;
  started_at?: string;
  created_at?: string;
  calls?: Array<{ tool?: string; ok?: boolean; ms?: number }>;
}

function mapThreadTurn(turn: RawThreadTurn): MekoConversationTurn {
  return {
    id: turn.message_id ?? turn.id ?? "",
    input: turn.input ?? "",
    output: turn.output ?? "",
    reasoning: turn.reasoning ?? "",
    plan: turn.plan ?? [],
    agentId: turn.agent_id ?? "",
    createdAt: turn.started_at ?? turn.created_at ?? "",
    calls: (turn.calls ?? []).map((call) => ({
      tool: call.tool ?? "",
      ok: call.ok ?? null,
      ms: call.ms ?? null,
    })),
  };
}

function normalizeSearch(
  results: RawResults,
  tokenSavings: Record<string, unknown> | null,
  raw: unknown,
): ContextSearchResult {
  const memories: RetrievedMemory[] = (results.memory ?? []).map((item) => {
    const hit = item as Record<string, unknown>;
    return {
      id: String(hit.id ?? ""),
      text: String(hit.memory ?? hit.text ?? hit.data ?? ""),
      score: typeof hit.score === "number" ? hit.score : undefined,
      metadata: (hit.metadata as Record<string, unknown> | undefined) ?? {},
    };
  });

  const rules: RetrievedRule[] = [];
  for (const item of results.knowledge_base ?? []) {
    const hit = item as Record<string, unknown>;
    const text = String(hit.chunk_text ?? hit.text ?? hit.content ?? "");
    const score =
      typeof hit.rerank_score === "number" ? hit.rerank_score : typeof hit.score === "number" ? hit.score : undefined;
    const split = splitPolicyChunk(text, score);
    if (split.length > 0) {
      rules.push(...split);
      continue;
    }
    const ids = [...new Set(text.match(/POL-\d+\.\d+/g) ?? [])];
    for (const id of ids) rules.push({ id, text, score, source: "knowledge_base" });
  }

  const conversationHits = (results.conversation?.hits ?? []).map((item) => {
    const hit = item as Record<string, unknown>;
    return {
      id: String(hit.id ?? hit.message_id ?? ""),
      text: String(hit.text ?? hit.input ?? hit.output ?? ""),
      score: typeof hit.score === "number" ? hit.score : undefined,
      source: "conversation" as const,
    };
  });

  return {
    memories,
    rules: dedupeRules(rules),
    conversationHits,
    tokenSavings,
    raw,
  };
}

function dedupeRules(rules: RetrievedRule[]): RetrievedRule[] {
  const seen = new Map<string, RetrievedRule>();
  for (const rule of rules) {
    if (!seen.has(rule.id)) seen.set(rule.id, rule);
  }
  return [...seen.values()];
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter((term) => term.length > 2);
}

function scoreText(text: string, terms: string[]): number {
  if (terms.length === 0) return 0;
  const haystack = text.toLowerCase();
  let hits = 0;
  for (const term of terms) {
    if (haystack.includes(term)) hits += term.includes(".") ? 2 : 1;
  }
  return hits / (terms.length + 1);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
