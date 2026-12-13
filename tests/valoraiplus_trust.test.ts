import { describe, expect, it } from "vitest";
import {
  buildTree, hashMekoConversations, publicKeyBase64, publicKeyFingerprint,
  signManifest, signingKeyFromSeed, verifyManifestSignature,
  verifyTrustedManifest, verifyTraceIntegrity,
  type IntegritySources, type MekoConversation, type MerkleManifest,
} from "@valoraiplus/core";

const ownerSeed = "synthetic-owner-fixture-not-a-production-key";
const replacementSeed = "synthetic-replacement-fixture-not-a-production-key";
const pin = publicKeyFingerprint(publicKeyBase64(signingKeyFromSeed(ownerSeed)));
const conversation: MekoConversation = {
  id: "synthetic-conversation", title: "Synthetic fixture", agentId: "fixture",
  turns: [], raw: null,
};
function fixture(verdict = "APPROVE", seed = ownerSeed) {
  const tree = buildTree([{ idx: 0, agent: "audit", kind: "gate_verdict", payload: { verdict } }]);
  const unsigned: MerkleManifest = {
    decisionId: "dec_TEST", root: tree.root, leafCount: 1, algo: "SHA-256",
    tag: "STPAUL_NODE_SEALED", timestamp: "2026-01-01T00:00:00.000Z",
    schemaVersion: "1.0", leafOrder: ["gate_verdict"],
    mekoTraceHash: hashMekoConversations([conversation])!,
    mekoConversationId: conversation.id, publicKey: "", signature: "",
  };
  const manifest = signManifest(unsigned, seed);
  const sources: IntegritySources = {
    getManifest: async () => manifest,
    getLeaves: async () => tree.leaves,
    getConversationDatapack: async () => "synthetic-datapack",
    getMekoConversation: async () => conversation,
  };
  return { manifest, sources };
}

describe("Saint Paul independent signer trust", () => {
  it("accepts the explicitly approved signer", async () => {
    const { manifest, sources } = fixture();
    expect(verifyTrustedManifest(manifest, pin)).toBe(true);
    const result = await verifyTraceIntegrity("dec_TEST", sources, { mode: "mock", trustedFingerprint: pin });
    expect(result.verified).toBe(true);
    expect(result.signature.trustStatus).toBe("trusted");
  });
  it("rejects a complete replacement even with a valid signature and matching Merkle and Meko digests", async () => {
    const { manifest, sources } = fixture("REJECT", replacementSeed);
    expect(verifyManifestSignature(manifest)).toBe(true);
    const result = await verifyTraceIntegrity("dec_TEST", sources, { mode: "mock", trustedFingerprint: pin });
    expect(result.root.matches).toBe(true);
    expect(result.meko.matches).toBe(true);
    expect(result.signature.valid).toBe(true);
    expect(result.signature.trustStatus).toBe("mismatch");
    expect(result.verified).toBe(false);
  });
  it.each(["", "not-a-pin", "0".repeat(64)])("fails closed for invalid or wrong pin %s", async (trustedFingerprint) => {
    const { manifest, sources } = fixture();
    expect(verifyTrustedManifest(manifest, trustedFingerprint)).toBe(false);
    expect((await verifyTraceIntegrity("dec_TEST", sources, { trustedFingerprint })).verified).toBe(false);
  });
  it("rejects a modified manifest and a tampered leaf", async () => {
    const { manifest, sources } = fixture();
    expect(verifyTrustedManifest({ ...manifest, root: "0".repeat(64) }, pin)).toBe(false);
    const result = await verifyTraceIntegrity("dec_TEST", sources, { tamper: true, trustedFingerprint: pin });
    expect(result.signature.valid).toBe(true);
    expect(result.root.matches).toBe(false);
    expect(result.verified).toBe(false);
  });
  it("rejects an otherwise valid manifest for a different decision", async () => {
    const { sources } = fixture();
    expect((await verifyTraceIntegrity("dec_OTHER", sources, { trustedFingerprint: pin })).verified).toBe(false);
  });
  it("distinguishes snapshot verification from a live Meko readback", async () => {
    const { sources } = fixture();
    const offline = { ...sources, getConversationDatapack: async () => null, getMekoConversation: async () => null };
    const live = await verifyTraceIntegrity("dec_TEST", offline, { mode: "live", trustedFingerprint: pin });
    const snapshot = await verifyTraceIntegrity("dec_TEST", offline, { mode: "snapshot", trustedFingerprint: pin });
    expect(live.verified).toBe(false);
    expect(snapshot.verified).toBe(true);
    expect(snapshot.mode).toBe("snapshot");
    expect(snapshot.meko.matches).toBe(false);
    expect(snapshot.signature.trusted).toBe(true);
  });
});
