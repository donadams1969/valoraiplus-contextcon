/**
 * ValorAiPlus//e — Navier–Stokes context flow engine.
 *
 * This is a deliberately small, deterministic analogy, not a fluid simulation:
 * context is treated as an incompressible flow between three agents. The engine
 * measures advection (tokens carried per second), pressure (context-window
 * saturation), and viscosity (the share of retrieved evidence that is unique
 * and reusable). It also removes exact duplicate evidence before a handoff.
 *
 * The values are telemetry, not claims of physical accuracy. They exist so a
 * reviewer can see where context slows down and where tokens are discarded.
 */

import { encode } from "gpt-tokenizer";
import type { AgentName, AgentTurn, FlowTelemetry, FlowVector } from "./valoraiplus_types.js";

/** Context budget used for the pressure gauge. Kept explicit for the UI. */
export const CONTEXT_WINDOW_TOKENS = 8192;

export function countTextTokens(text: string): number {
  if (!text) return 0;
  return encode(text).length;
}

export interface PrunableItem {
  id?: string;
  text: string;
  score?: number;
}

export interface PruneResult<T extends PrunableItem> {
  kept: T[];
  removed: T[];
  savedTokens: number;
}

/**
 * Remove exact duplicates by ID or normalized text. This is conservative on
 * purpose: it never drops a rule or memory that differs in substance, so it
 * cannot change a verdict. The returned token count is measured.
 */
export function pruneRedundantContext<T extends PrunableItem>(items: T[]): PruneResult<T> {
  const kept: T[] = [];
  const removed: T[] = [];
  const ids = new Set<string>();
  const texts = new Set<string>();

  for (const item of items) {
    const normalized = normalizeText(item.text);
    const duplicate = (item.id ? ids.has(item.id) : false) || (normalized.length > 0 && texts.has(normalized));
    if (duplicate) {
      removed.push(item);
      continue;
    }
    kept.push(item);
    if (item.id) ids.add(item.id);
    if (normalized.length > 0) texts.add(normalized);
  }

  return {
    kept,
    removed,
    savedTokens: removed.reduce((sum, item) => sum + countTextTokens(item.text), 0),
  };
}

export interface FlowInput {
  agent: AgentName;
  stage: string;
  inputText: string;
  outputText: string;
  latencyMs: number;
  retrievedItems: number;
  prunedItems: number;
  prunedTokens: number;
  at?: string;
}

export function computeFlowVector(input: FlowInput): FlowVector {
  const inputTokens = countTextTokens(input.inputText);
  const outputTokens = countTextTokens(input.outputText);
  const totalTokens = inputTokens + outputTokens;
  const latencySeconds = Math.max(input.latencyMs, 1) / 1000;
  const uniqueShare =
    input.retrievedItems > 0
      ? Math.max(0, input.retrievedItems - input.prunedItems) / input.retrievedItems
      : 1;

  return {
    agent: input.agent,
    stage: input.stage,
    inputTokens,
    outputTokens,
    latencyMs: Math.round(input.latencyMs),
    contextVelocity: round(totalTokens / latencySeconds, 2),
    tokenPressure: round(Math.min(1, totalTokens / CONTEXT_WINDOW_TOKENS), 4),
    retrievalViscosity: round(uniqueShare, 4),
    prunedTokens: Math.max(0, Math.round(input.prunedTokens)),
    prunedItems: Math.max(0, Math.round(input.prunedItems)),
    advectedTokens: Math.max(0, totalTokens - Math.round(input.prunedTokens)),
    at: input.at ?? new Date().toISOString(),
  };
}

export function buildFlowTelemetry(turns: AgentTurn[]): FlowTelemetry {
  const vectors = turns.map((turn) => turn.flow).filter((flow): flow is FlowVector => Boolean(flow));
  const average = (pick: (flow: FlowVector) => number): number =>
    vectors.length === 0 ? 0 : round(vectors.reduce((sum, flow) => sum + pick(flow), 0) / vectors.length, 2);
  return {
    vectors,
    averageVelocity: average((flow) => flow.contextVelocity),
    averagePressure: average((flow) => flow.tokenPressure),
    averageViscosity: average((flow) => flow.retrievalViscosity),
    prunedTokens: vectors.reduce((sum, flow) => sum + flow.prunedTokens, 0),
    prunedItems: vectors.reduce((sum, flow) => sum + flow.prunedItems, 0),
    contextWindowTokens: CONTEXT_WINDOW_TOKENS,
  };
}

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
