/**
 * ValorAiPlus//e — cryptographic anchor engine.
 *
 * Leaf order is fixed by the build specification:
 *   0 Agent 1 turn
 *   1 retrieved memory IDs
 *   2 retrieved KB rule IDs
 *   3 PostgreSQL row IDs
 *   4 Agent 2 turn
 *   5 compliance gate verdict
 *   6 Agent 3 turn
 *
 * Hashing follows the addendum:
 *   leaf = SHA-256(0x00 || canonical-json-bytes)
 *   node = SHA-256(0x01 || left || right)
 * Odd nodes are promoted unchanged, never duplicated.
 *
 * "STPAUL_NODE_SEALED" is this project's own manifest layout, defined in
 * docs/valoraiplus_saint_paul_format.md. It is not an external standard.
 */

import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign as edSign,
  verify as edVerify,
  type KeyObject,
} from "node:crypto";
import type {
  ContextSearchResult,
  MekoConversation,
  MerkleLeaf,
  MerkleLeafInput,
  MerkleManifest,
  MerkleProof,
  MerkleProofStep,
  MerkleTree,
  VerificationResult,
} from "./valoraiplus_types.js";

const LEAF_PREFIX = Buffer.from([0x00]);
const NODE_PREFIX = Buffer.from([0x01]);
const EMPTY_ROOT = sha256Hex(LEAF_PREFIX);
const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

/** Deterministic JSON: object keys sorted at every depth, no whitespace. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalize(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      if (source[key] !== undefined) out[key] = canonicalize(source[key]);
    }
    return out;
  }
  return value;
}

export function sha256Hex(input: Buffer | string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function hashLeafPayload(payload: unknown): string {
  return sha256Hex(Buffer.concat([LEAF_PREFIX, Buffer.from(canonicalJson(payload), "utf8")]));
}

export function hashNode(leftHex: string, rightHex: string): string {
  return sha256Hex(
    Buffer.concat([NODE_PREFIX, Buffer.from(leftHex, "hex"), Buffer.from(rightHex, "hex")]),
  );
}

/** Build a Merkle tree over the supplied leaves. Empty, 1, odd, and even counts are supported. */
export function buildTree(inputs: MerkleLeafInput[]): MerkleTree {
  const ordered = [...inputs].sort((a, b) => a.idx - b.idx);
  const leaves: MerkleLeaf[] = ordered.map((leaf) => ({
    ...leaf,
    leafHash: hashLeafPayload(leaf.payload),
  }));

  if (leaves.length === 0) {
    return { root: EMPTY_ROOT, levels: [[]], leaves: [] };
  }

  const levels: string[][] = [leaves.map((leaf) => leaf.leafHash)];
  while (levels[levels.length - 1]!.length > 1) {
    const current = levels[levels.length - 1]!;
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i]!;
      const right = current[i + 1];
      next.push(right === undefined ? left : hashNode(left, right));
    }
    levels.push(next);
  }

  return { root: levels[levels.length - 1]![0]!, levels, leaves };
}

export function getProof(tree: MerkleTree, leafIdx: number): MerkleProof {
  const position = tree.leaves.findIndex((leaf) => leaf.idx === leafIdx);
  if (position === -1) {
    throw new Error(`Leaf ${leafIdx} is not part of this tree`);
  }

  const steps: MerkleProofStep[] = [];
  let index = position;
  for (let level = 0; level < tree.levels.length - 1; level += 1) {
    const nodes = tree.levels[level]!;
    const siblingIndex = index ^ 1;
    if (siblingIndex < nodes.length) {
      steps.push({
        sibling: nodes[siblingIndex]!,
        side: index % 2 === 0 ? "right" : "left",
      });
    } else {
      steps.push({ sibling: null, side: "promote" });
    }
    index = Math.floor(index / 2);
  }

  return {
    leafIndex: leafIdx,
    leafHash: tree.leaves[position]!.leafHash,
    root: tree.root,
    steps,
  };
}

export function verifyProof(root: string, leafHash: string, proof: MerkleProof): boolean {
  let current = leafHash;
  for (const step of proof.steps) {
    if (step.side === "promote") continue;
    if (!step.sibling) return false;
    current = step.side === "left" ? hashNode(step.sibling, current) : hashNode(current, step.sibling);
  }
  return current === root;
}

export function emptyRoot(): string {
  return EMPTY_ROOT;
}

/* ------------------------------------------------------------------ */
/* Ed25519 signing                                                     */
/* ------------------------------------------------------------------ */

/** Derive a deterministic Ed25519 private key from VALOR_SIGNING_SEED. */
export function signingKeyFromSeed(seed: string): KeyObject {
  if (!seed || seed.trim().length < 16) {
    throw new Error("VALOR_SIGNING_SEED must contain at least 16 characters");
  }
  const raw = createHash("sha256").update(seed, "utf8").digest();
  return createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519_PREFIX, raw]),
    format: "der",
    type: "pkcs8",
  });
}

export function publicKeyBase64(privateKey: KeyObject): string {
  const publicKey = createPublicKey(privateKey);
  return publicKey.export({ format: "der", type: "spki" }).toString("base64");
}

export function signManifest(manifest: MerkleManifest, seed: string): MerkleManifest {
  const privateKey = signingKeyFromSeed(seed);
  const publicKey = publicKeyBase64(privateKey);
  // The signature covers the manifest including the embedded public key, so a
  // verifier can reconstruct exactly the bytes that were signed.
  const payload = { ...unsignedManifest(manifest), publicKey };
  const signature = edSign(null, Buffer.from(canonicalJson(payload), "utf8"), privateKey);
  return {
    ...manifest,
    publicKey,
    signature: signature.toString("base64"),
  };
}

export function unsignedManifest(manifest: MerkleManifest): Omit<MerkleManifest, "signature"> {
  const { signature: _signature, ...unsigned } = manifest;
  return unsigned;
}

export function verifyManifestSignature(manifest: MerkleManifest): boolean {
  try {
    const publicKey = createPublicKey({
      key: Buffer.from(manifest.publicKey, "base64"),
      format: "der",
      type: "spki",
    });
    if (publicKey.asymmetricKeyType !== "ed25519") return false;
    return edVerify(
      null,
      Buffer.from(canonicalJson(unsignedManifest(manifest)), "utf8"),
      publicKey,
      Buffer.from(manifest.signature, "base64"),
    );
  } catch {
    return false;
  }
}

/** SHA-256 of the canonical DER SubjectPublicKeyInfo of an Ed25519 key. */
export function publicKeyFingerprint(publicKeyBase64Value: string): string {
  const key = createPublicKey({
    key: Buffer.from(publicKeyBase64Value, "base64"),
    format: "der",
    type: "spki",
  });
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Expected Ed25519 public key");
  return sha256Hex(key.export({ format: "der", type: "spki" }));
}

/** Independent key pin, never inferred from the manifest under verification. */
export function verifyTrustedManifest(manifest: MerkleManifest, trustedFingerprint: string): boolean {
  try {
    if (!/^[a-f0-9]{64}$/i.test(trustedFingerprint)) return false;
    return publicKeyFingerprint(manifest.publicKey) === trustedFingerprint.toLowerCase() &&
      verifyManifestSignature(manifest);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Meko trace digest                                                   */
/* ------------------------------------------------------------------ */

/**
 * Digest of the Meko-side conversation trace. Only stable fields are included:
 * each turn's agent, input, output, reasoning, plan, and tool-call summary.
 */
export function hashMekoConversations(conversations: Array<MekoConversation | null>): string | null {
  if (conversations.length === 0) return null;
  const digests = conversations.map((conversation) => hashMekoConversation(conversation));
  if (digests.some((digest) => digest === null)) return null;
  return sha256Hex(Buffer.from(canonicalJson({ conversations: digests }), "utf8"));
}

export function hashMekoConversation(conversation: MekoConversation | null): string | null {
  if (!conversation) return null;
  const payload = {
    conversationId: conversation.id,
    turns: conversation.turns.map((turn) => ({
      message_id: turn.id,
      agent_id: turn.agentId,
      input: turn.input,
      output: turn.output,
      reasoning: turn.reasoning,
      plan: turn.plan,
      calls: turn.calls.map((call) => ({
        tool: call.tool,
        ok: call.ok,
        ms: call.ms,
      })),
    })),
  };
  return sha256Hex(Buffer.from(canonicalJson(payload), "utf8"));
}

/* ------------------------------------------------------------------ */
/* Dual-source integrity verification                                  */
/* ------------------------------------------------------------------ */

export interface IntegritySources {
  getLeaves: (decisionId: string) => Promise<MerkleLeaf[]>;
  getManifest: (decisionId: string) => Promise<MerkleManifest | null>;
  getMekoConversation: (
    conversationId: string,
    datapackId: string,
  ) => Promise<MekoConversation | null>;
  getConversationDatapack: (decisionId: string) => Promise<string | null>;
}

export interface VerifyOptions {
  tamper?: boolean;
  tamperLeafIdx?: number;
  mode?: "live" | "mock" | "snapshot";
  /** Explicit verifier-owned pin; if omitted, use the mode-specific server environment. */
  trustedFingerprint?: string;
}

/**
 * Re-fetch the trace from Meko and the leaves from PostgreSQL, recompute both,
 * and compare them with the stored root and stored Meko digest.
 */
export async function verifyTraceIntegrity(
  decisionId: string,
  sources: IntegritySources,
  options: VerifyOptions = {},
): Promise<VerificationResult> {
  const manifest = await sources.getManifest(decisionId);
  const leaves = await sources.getLeaves(decisionId);
  const checkedAt = new Date().toISOString();

  if (!manifest) {
    throw new Error(`No Merkle manifest found for decision ${decisionId}`);
  }
  if (leaves.length === 0) {
    throw new Error(`No trace leaves found for decision ${decisionId}`);
  }

  const workingLeaves = leaves.map((leaf) => ({
    idx: leaf.idx,
    agent: leaf.agent,
    kind: leaf.kind,
    payload: leaf.payload,
  }));

  let tamperedLeaf: VerificationResult["tamperedLeaf"] = null;
  if (options.tamper) {
    const preferred = options.tamperLeafIdx ?? workingLeaves.find((leaf) => leaf.kind === "gate_verdict")?.idx;
    const target = workingLeaves.find((leaf) => leaf.idx === preferred) ?? workingLeaves[workingLeaves.length - 1]!;
    const originalHash = hashLeafPayload(target.payload);
    target.payload = tamperPayload(target.payload);
    const tamperedHash = hashLeafPayload(target.payload);
    const originalTree = buildTree(workingLeaves.map((leaf) => ({
      ...leaf,
      payload: leaf.idx === target.idx ? leaves.find((l) => l.idx === target.idx)!.payload : leaf.payload,
    })));
    const proof = getProof(originalTree, target.idx);
    tamperedLeaf = {
      idx: target.idx,
      agent: target.agent,
      kind: target.kind,
      originalHash,
      tamperedHash,
      proof,
      proofValidAgainstStoredRoot: verifyProof(manifest.root, tamperedHash, proof),
    };
  }

  const rebuilt = buildTree(workingLeaves);
  const rootMatches = rebuilt.root === manifest.root;

  const datapackId = await sources.getConversationDatapack(decisionId);
  let mekoStatus: VerificationResult["meko"]["status"] = "unavailable";
  let recomputedDigest: string | null = null;
  let mekoDetail = "Meko is not reachable in this data mode; the PostgreSQL root was still recomputed.";
  if (datapackId) {
    try {
      const conversationIds =
        manifest.mekoConversationIds && manifest.mekoConversationIds.length > 0
          ? manifest.mekoConversationIds
          : [manifest.mekoConversationId];
      const conversations = await Promise.all(
        conversationIds.map((conversationId) => sources.getMekoConversation(conversationId, datapackId)),
      );
      recomputedDigest = hashMekoConversations(conversations);
      if (conversations.some((conversation) => !conversation)) {
        mekoStatus = "unavailable";
        mekoDetail = "Meko returned no conversation for at least one recorded agent trace ID.";
      } else if (recomputedDigest === manifest.mekoTraceHash) {
        mekoStatus = "verified";
        mekoDetail = `The digest of ${conversations.length} agent-owned Meko conversation(s) matches the digest sealed in the manifest.`;
      } else {
        mekoStatus = "mismatch";
        mekoDetail = "At least one Meko agent conversation has changed since the manifest was sealed.";
      }
    } catch (error) {
      mekoStatus = "unavailable";
      mekoDetail = `Meko verification unavailable: ${(error as Error).message}`;
    }
  }

  const signatureValid = verifyManifestSignature(manifest);
  const mode = options.mode ?? "live";
  const configuredPin = options.trustedFingerprint ?? (
    mode === "snapshot" ? process.env.VALOR_SNAPSHOT_TRUSTED_KEY_SHA256 :
    mode === "mock" ? process.env.VALOR_MOCK_TRUSTED_KEY_SHA256 :
    process.env.VALOR_TRUSTED_KEY_SHA256
  );
  const trustedSigner = verifyTrustedManifest(manifest, configuredPin ?? "");
  let signerFingerprint: string | null = null;
  try { signerFingerprint = publicKeyFingerprint(manifest.publicKey); } catch { /* invalid key */ }
  const trustStatus = !configuredPin || !/^[a-f0-9]{64}$/i.test(configuredPin)
    ? "unconfigured" : signerFingerprint !== configuredPin.toLowerCase()
      ? "mismatch" : signatureValid ? "trusted" : "invalid-signature";
  const verified =
    manifest.decisionId === decisionId &&
    rootMatches &&
    signatureValid &&
    trustedSigner &&
    (mekoStatus === "verified" || (mekoStatus === "unavailable" && options.mode === "snapshot"));

  return {
    decisionId,
    verified,
    mode: options.mode ?? "live",
    tamper: Boolean(options.tamper),
    root: {
      stored: manifest.root,
      recomputed: rebuilt.root,
      matches: rootMatches,
    },
    meko: {
      status: mekoStatus,
      storedDigest: manifest.mekoTraceHash,
      recomputedDigest,
      matches: mekoStatus === "verified",
      conversationId: manifest.mekoConversationId,
      detail: mekoDetail,
    },
    signature: {
      valid: signatureValid,
      publicKey: manifest.publicKey,
      trusted: trustedSigner,
      fingerprint: signerFingerprint,
      trustStatus,
      detail: trustedSigner
        ? "Ed25519 signature and independent key pin verified."
        : trustStatus === "unconfigured"
          ? "Independent signer pin missing or malformed; verification fails closed."
          : trustStatus === "mismatch"
            ? "Signer key does not match the independent trust pin."
            : "Ed25519 signature does not verify.",
    },
    leafCount: leaves.length,
    tamperedLeaf,
    firstMismatchIdx: rootMatches ? null : (tamperedLeaf?.idx ?? null),
    checkedAt,
  };
}

function tamperPayload(payload: unknown): unknown {
  const clone = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>;
  if (typeof clone.verdict === "string") {
    clone.verdict = clone.verdict === "APPROVE" ? "REJECT" : "APPROVE";
  } else if (typeof clone.amountUsd === "number") {
    clone.amountUsd = clone.amountUsd + 1;
  } else if (Array.isArray(clone.ruleIds)) {
    clone.ruleIds = [...clone.ruleIds, "POL-9.9"];
  } else {
    clone._tampered = true;
  }
  return clone;
}

/** Convenience helper for the UI: map a Meko context_search reply into typed buckets. */
export function summarizeContextSearch(result: ContextSearchResult): string {
  return [
    `${result.memories.length} memories`,
    `${result.rules.length} policy rules`,
    `${result.conversationHits.length} prior turns`,
  ].join(" · ");
}
