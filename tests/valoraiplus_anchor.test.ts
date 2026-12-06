import { describe, expect, it } from "vitest";
import {
  buildTree,
  canonicalJson,
  emptyRoot,
  getProof,
  hashLeafPayload,
  hashNode,
  signManifest,
  verifyManifestSignature,
  verifyProof,
  type MerkleLeafInput,
  type MerkleManifest,
} from "@valoraiplus/core";

const leaf = (idx: number, payload: unknown): MerkleLeafInput => ({
  idx,
  agent: "agent",
  kind: `leaf_${idx}`,
  payload,
});

function manifestFor(root: string, leafCount: number): MerkleManifest {
  return {
    decisionId: "dec_TEST",
    root,
    leafCount,
    algo: "SHA-256",
    tag: "STPAUL_NODE_SEALED",
    timestamp: "2026-01-01T00:00:00.000Z",
    schemaVersion: "1.0",
    leafOrder: [],
    mekoTraceHash: "a".repeat(64),
    mekoConversationId: "b".repeat(32),
    publicKey: "",
    signature: "",
  };
}

describe("Merkle anchor", () => {
  it("returns the domain-separated empty root for an empty tree", () => {
    const tree = buildTree([]);
    expect(tree.leaves).toHaveLength(0);
    expect(tree.root).toBe(emptyRoot());
  });

  it("uses the leaf hash as the root for one leaf", () => {
    const tree = buildTree([leaf(0, { verdict: "APPROVE" })]);
    expect(tree.root).toBe(hashLeafPayload({ verdict: "APPROVE" }));
  });

  it("hashes even pairs with the node prefix", () => {
    const inputs = [leaf(0, "a"), leaf(1, "b"), leaf(2, "c"), leaf(3, "d")];
    const tree = buildTree(inputs);
    const left = hashNode(hashLeafPayload("a"), hashLeafPayload("b"));
    const right = hashNode(hashLeafPayload("c"), hashLeafPayload("d"));
    expect(tree.root).toBe(hashNode(left, right));
    expect(tree.levels).toHaveLength(3);
  });

  it("promotes an odd node without duplicating it", () => {
    const inputs = [leaf(0, "a"), leaf(1, "b"), leaf(2, "c"), leaf(3, "d"), leaf(4, "e")];
    const tree = buildTree(inputs);
    const left = hashNode(hashLeafPayload("a"), hashLeafPayload("b"));
    const right = hashNode(hashLeafPayload("c"), hashLeafPayload("d"));
    const promoted = hashLeafPayload("e");
    expect(tree.root).toBe(hashNode(hashNode(left, right), promoted));
  });

  it("verifies an inclusion proof for every leaf", () => {
    const inputs = [leaf(0, "a"), leaf(1, "b"), leaf(2, "c"), leaf(3, "d"), leaf(4, "e"), leaf(5, "f"), leaf(6, "g")];
    const tree = buildTree(inputs);
    for (const input of inputs) {
      const proof = getProof(tree, input.idx);
      expect(verifyProof(tree.root, hashLeafPayload(input.payload), proof)).toBe(true);
      expect(proof.root).toBe(tree.root);
    }
  });

  it("rejects a tampered leaf and its proof", () => {
    const inputs = [leaf(0, "a"), leaf(1, "b"), leaf(2, "c"), leaf(3, "d")];
    const tree = buildTree(inputs);
    const proof = getProof(tree, 2);
    expect(verifyProof(tree.root, hashLeafPayload("tampered"), proof)).toBe(false);
    expect(buildTree([...inputs.slice(0, 2), leaf(2, "tampered"), inputs[3]!]).root).not.toBe(tree.root);
  });

  it("canonicalizes object keys deterministically", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  it("signs and verifies the manifest including the public key", () => {
    const seed = "unit-test-signing-seed-00000000000000000000";
    const tree = buildTree([leaf(0, "a"), leaf(1, "b")]);
    const signed = signManifest(manifestFor(tree.root, 2), seed);
    expect(signed.publicKey.length).toBeGreaterThan(20);
    expect(signed.signature.length).toBeGreaterThan(20);
    expect(verifyManifestSignature(signed)).toBe(true);
    expect(verifyManifestSignature({ ...signed, root: "0".repeat(64) })).toBe(false);
    expect(verifyManifestSignature({ ...signed, publicKey: "" })).toBe(false);
  });
});
