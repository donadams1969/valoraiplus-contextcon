# STPAUL_NODE_SEALED — manifest and verification format

`STPAUL_NODE_SEALED` is **this project's own audit manifest layout**. It is not an
external standard, not a blockchain, and not a legal certification. The name is a
reference to the "Saint Paul reference node" format requested for the build.

The format is implemented in `packages/core/src/valoraiplus_anchor.ts` and tested in
`tests/valoraiplus_anchor.test.ts`.

## Leaf order

Every decision has exactly seven canonical leaves, in this order:

| Index | Agent | Kind | Payload |
|---:|---|---|---|
| 0 | Agent 1 | `agent1_turn` | Intake turn: input/output summaries, reasoning, plan, context token count, tool-call summary, retrieved memory IDs, DB row IDs |
| 1 | Agent 1 | `retrieved_memory_ids` | The exact Meko memory IDs retrieved for the intake turn |
| 2 | Agent 2 | `retrieved_rule_ids` | The exact policy rule IDs retrieved for the compliance turn |
| 3 | Agent 1 | `postgres_row_ids` | Vendor, request, and prior-decision row IDs read from PostgreSQL |
| 4 | Agent 2 | `agent2_turn` | Compliance turn: retrieved evidence, reasoning, gate findings |
| 5 | Gate | `gate_verdict` | Verdict, required approval tier/signatory, policy rule IDs, precedent memory ID, the Millennium solver summary (risk index, satisfied/total constraints, contradictions), and the ValorAiCoder++ policy hash |
| 6 | Agent 3 | `agent3_turn` | Decision turn: explanation, because clause, cited rules, memory writes |

The order is fixed in code. A different order produces a different root and fails
verification against an existing manifest.

## Hashing

```
leafHash = SHA-256(0x00 || canonicalJson(payload))
nodeHash = SHA-256(0x01 || leftHash || rightHash)
```

- `canonicalJson` sorts object keys at every depth, removes `undefined`, and emits
  no whitespace.
- Leaves are hashed with the `0x00` domain-separation prefix.
- Internal nodes use the `0x01` prefix.
- Odd nodes are **promoted unchanged** to the next level; they are never duplicated.
- An empty tree has root `SHA-256(0x00)`.

The domain prefixes prevent a second-preimage ambiguity between a leaf and an
internal node with the same byte length.

## Manifest

```json
{
  "decisionId": "dec_VAP-001",
  "root": "c031…a8fa",
  "leafCount": 7,
  "algo": "SHA-256",
  "tag": "STPAUL_NODE_SEALED",
  "timestamp": "2026-12-06T03:28:38.516Z",
  "schemaVersion": "1.0",
  "leafOrder": ["agent1_turn", "retrieved_memory_ids", "retrieved_rule_ids", "postgres_row_ids", "agent2_turn", "gate_verdict", "agent3_turn"],
  "mekoTraceHash": "b878…bd6f",
  "mekoConversationId": "7088…f0e1",
  "mekoConversationIds": ["cc37…b65b", "7088…f0e1", "e8eb…26e1"],
  "publicKey": "MCowBQYDK2VwAyEA…",
  "signature": "…",
  "previousRoot": "optional, for resumed workflows",
  "resumedFrom": "optional, wf_VAP-012"
}
```

### Meko trace digest

Meko conversations are agent-owned. A conversation created by the Intake Agent cannot
receive a turn from the Decision Agent. The pipeline therefore creates three linked
conversations per request:

1. Intake conversation (agent `valoraiplus_intake_agent`)
2. Compliance conversation (agent `valoraiplus_compliance_agent`)
3. Decision conversation (agent `valoraiplus_decision_agent`)

For each conversation, `hashMekoConversation` hashes the stable turn fields:

```json
{
  "conversationId": "…",
  "turns": [
    {
      "message_id": "…",
      "agent_id": "…",
      "input": "…",
      "output": "…",
      "reasoning": "…",
      "plan": ["…"],
      "calls": [{ "tool": "…", "ok": true, "ms": 12 }]
    }
  ]
}
```

The manifest's `mekoTraceHash` is:

```
SHA-256(canonicalJson({ conversations: [digest1, digest2, digest3] }))
```

This binds all three agent conversations into one seal while preserving per-agent
ownership in Meko.

## Ed25519 signature

- Private key: `SHA-256(VALOR_SIGNING_SEED)` wrapped in the PKCS#8 Ed25519 prefix.
- Public key: DER SPKI, base64.
- Signature: Ed25519 over `canonicalJson(manifest without signature, including publicKey)`.
- The public key is embedded in the manifest so a verifier does not need a key server.

The signature covers the public key itself, but an attacker can replace the entire manifest and sign with a different key. The core verifier now requires an independently approved SHA-256 fingerprint of the Ed25519 SPKI public key. See [the trust model](valoraiplus_trust_model.md). Key identity, freshness and revocation still require external controls.

## Verification algorithm

`verifyTraceIntegrity(decisionId, sources, options)`:

1. Load the manifest and leaves from PostgreSQL.
2. Recompute every leaf hash from its payload.
3. Rebuild the tree and compare the root with `manifest.root`.
4. Fetch every conversation in `mekoConversationIds` (or the single
   `mekoConversationId` for older manifests) from Meko.
5. Recompute the combined Meko digest and compare it with `manifest.mekoTraceHash`.
6. Verify the Ed25519 signature.
7. Require the independently approved signer fingerprint and matching decision ID. Missing or malformed pins fail closed.
8. `verified` requires root match, signature validity, signer trust, decision-ID match, and Meko readback (or explicitly offline snapshot mode with Meko unavailable).

If `options.tamper` is true, the verifier mutates one leaf **in memory** (the gate
leaf by default), recomputes the root, and builds an inclusion proof for the
mutated leaf. The stored leaves and Meko are never changed. The result includes
`tamperedLeaf.proofValidAgainstStoredRoot: false`.

Snapshot mode (`VALOR_DATA_MODE=snapshot`) can verify the PostgreSQL root and
signature from the exported snapshot, but it cannot re-fetch Meko. The UI labels
this state and never claims a live Meko check.

## What the seal does and does not prove

**Proves:** the recorded leaves, root, and Meko conversation digest match the signed
manifest, and the manifest was signed by the holder of the configured seed.

**Does not prove:** that the policy is correct, that the vendor data is true, that
the agent's reasoning is sound, or that a human approved an escalation. It is an
integrity and replayability mechanism, not a compliance certification.
