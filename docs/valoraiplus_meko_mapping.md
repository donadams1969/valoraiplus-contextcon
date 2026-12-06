# Meko Primitive Mapping (verified 2026-12-06)

**Meko version:** 1.20261126.1 (commit 71d8417), local Linux arm64, SQLite 3.53.4, schema 16.  
**Server:** `http://127.0.0.1:7777` (REST `/api/v1`, MCP `/mcp`, health `/healthz`).  
**Auth:** `Authorization: Bearer $(meko token)`; the client token is stable across restarts.

This document records the real method names used by `packages/core/src/valoraiplus_meko_client.ts`.
Where the build specification assumed a method that local Meko does not expose, the adaptation is
recorded below rather than hidden.

| Spec primitive | Assumed name | Verified Meko 1.20261126.1 | Evidence | Adaptation in code |
|---|---|---|---|---|
| Datapacks | `datapack_create` | REST `GET/POST /api/v1/datapacks`; MCP `datapack_create`, `datapack_list` | `POST /datapacks` returned `{datapack_id, name}` for `valoraiplus_intake_dp`, `valoraiplus_compliance_dp`, and `valoraiplus_coder_dp` | `ensureDatapack()` lists by name, then creates |
| Knowledge Base | `kb_upload` | MCP `knowledgebase_upload_file` (local path) | Uploaded `valoraiplus_policies.md`; document-status reached `completed` with 14 chunks | `uploadKnowledgeFile()` + `waitForKnowledge()` |
| KB search | `knowledgebase_search` | MCP `knowledgebase_search`; `context_search` | Returned `{results:[{id, chunk_text, document_id, rerank_score}]}` | `search()` extracts `POL-x.y` IDs from `chunk_text` |
| Memory add | `memory_add` | MCP `memory_add` | **Requires `conversation_id`**; without it returns `conversation_id_required` | Always create a conversation first; pass `conversation_id` |
| Memory search | `memory_search` / `context_search` | MCP `context_search` with `force_source: "memory"`; REST `POST /datapacks/:id/search` | `POST /search` returned `{results:{knowledge_base, memory, conversation}, token_savings}` | `search()` normalizes all three buckets |
| Conversations | `conversation_create` | MCP `conversation_create` | Returns `{id}` (32-hex) | `createConversation()` |
| Traces / turns | `conversation_add_message` | MCP `conversation_add_message` | Returns `{status:"accepted", message_id}`; REST `GET /datapacks/:id/conversations/:cid` returns `data.conversation.thread[]` with `message_id, input, output, reasoning, plan, calls` | `addTurn()`, `getConversation()`; digest over the thread |
| Token tracking | `track_token_usage` | **Not present on local Meko**; listed only in Cloud docs | `tools/list` on local 1.20261126.1 has 40 tools and no `track_token_usage`; calling it returns `unknown tool` | `trackTokenUsage()` checks `tools/list`, returns `{supported:false}`; token totals are stored in turn metadata and PostgreSQL `decisions.tokens_total` |
| Artifacts | `artifact_put` | MCP `artifact_put`, `artifact_get` | Tools present in `tools/list`; content-addressed by SHA-256 | `putArtifact()` stores the signed audit manifest |
| Metrics | `datapack_metrics` | REST `GET /api/v1/datapacks/:id/metrics` | Route documented and present | `getMetrics()` |
| Health | — | `GET /healthz` returns `{data:{status:"ok",version}}` | Verified | `health()` |

## MCP transport

The local server uses the official MCP Go SDK with `Stateless` + `JSONResponse`:
`POST /mcp` with `Content-Type: application/json`, `Accept: application/json, text/event-stream`.
No session ID is required. A single POST can carry `initialize`, `tools/list`, or `tools/call`.
The reply is JSON-RPC; tool payloads are a JSON string in `result.content[0].text` and duplicated in
`result.structuredContent.result`.

## Datapack IDs created during development

These are local-only and must not be hardcoded in the app; `ensureDatapack()` discovers them.

- `valoraiplus_intake_dp`: `84400e0a-c55a-4a76-acf7-05f20faaa5dd`
- `valoraiplus_compliance_dp`: `7a71ab90-5809-4fd9-8809-163e010694d7`
- `valoraiplus_coder_dp`: created by `pnpm setup`; holds the compiled policy catalog, the query
  plans, and one patch memory per diagnosed failure.

## ValorAiCoder++ on Meko

The coder is not a fourth agent and does not own a conversation per request. It is a deterministic
policy compiler and self-healer that uses the same Meko primitives as the agents:

| Coder operation | Meko primitive | Stored object |
|---|---|---|
| Compile the playbook | `knowledgebase_upload_file` (once, at setup) | `valoraiplus_coder_dp` knowledge base, hashed into leaf 5 |
| Record the optimized query plan | `memory_add` in a coder-owned conversation | Plan memory; plan is also copied to the Agent 2 trace |
| Diagnose a failed run | `conversation_create` + `conversation_add_message` (agent `valoraiplus_coder_agent`) | Coder turn with the failure evidence |
| Log the patch | `memory_add` | Patch memory (`patchMemoryId`), surfaced in the resume trace as `coder_self_heal` |
| Seal the compiled artifact | `artifact_put` | `valoraiplus_coder_compiled` artifact |

Because the patch is a real memory in a real datapack, it can be searched on the next failure; the
resumed decision records its ID, and the Merkle leaf carries the hash of the compiled policy set.
If the policy text changes, `verifyCompiledGate()` reports a mismatch and the seal no longer
matches — which is the intended audit behavior.

## Differences that matter to judges

1. `track_token_usage` is a Meko Cloud tool, not a local tool. The UI labels token counts as
   "context tokens (cl100k)" rather than claiming Meko recorded them.
2. `memory_add` cannot run without a conversation; every agent turn therefore belongs to a real
   Meko conversation, which is also what makes the trace replayable.
3. Knowledge upload from a local path uses `knowledgebase_upload_file`; a Cloud deployment would use
   `knowledgebase_upload_document` with a presigned URL.
4. The local `GET /conversations/:cid` thread does not expose per-turn `agent_id`; agent attribution
   is carried in the turn metadata and in the PostgreSQL trace leaves.

## Conversations are agent-owned (important adaptation)

Verified behavior: `conversation_add_message` rejects a turn when the supplied
`agent_id` did not create the conversation:

```
MekoError: Conversation … belongs to another agent, not 'valoraiplus_intake_agent'.
Use the agent_id that created the conversation.
```

The original design assumed one conversation per request with turns from three
agents. Meko does not support that. The implementation now creates **three linked
conversations per request** in the compliance datapack, one per agent:

| Conversation | Owner | Turns |
|---|---|---|
| Intake | `valoraiplus_intake_agent` | Agent 1 input/output/reasoning/tool calls |
| Compliance | `valoraiplus_compliance_agent` | Agent 2 retrieval, gate, and resume marker |
| Decision | `valoraiplus_decision_agent` | Agent 3 verdict, memory writes, seal |

The decision record stores all three IDs in `conversationIds`; the manifest stores
`mekoConversationIds`. `mekoTraceHash` is the SHA-256 of the canonical array of the
three per-conversation digests. Verification re-fetches all three and compares the
combined digest. This is documented in `docs/valoraiplus_saint_paul_format.md`.

`conversation_delete` also requires the owning `agent_id`; the reset path tries each
known agent identity so a force reset actually clears old traces.

## Knowledge-base chunk normalization

Meko returns reranked chunks that can span several policy headings, and it renders
the uploaded markdown headings as `Section: ... > POL-x.y Title` lines. The client
splits on both `### POL-x.y` and `Section: ... > POL-x.y` boundaries, then strips
the `Document:` and `Section:` prefixes. Each `RetrievedRule` therefore carries the
text of its own rule, not the entire multi-rule chunk. Without this, a body
cross-reference such as "under POL-4.2" caused the POL-3.2 chunk to be attached to
POL-4.2 as well. `splitPolicyChunk()` is unit-tested in
`tests/valoraiplus_meko_chunk.test.ts`.

## Verified benchmark shape

The measured run used the same 12 scenarios and gate in both arms:

- baseline: full policy + full vendor/request ledger + prior decision summaries;
- Meko: primary `context_search`, targeted rule searches, precedent memory search,
  current vendor row, and prior requests for the same vendor/category.

Result: **4,166 → 1,661 context tokens per task (60.1% fewer)** at **100% decision
quality**, with retrieval latency rising from about 8 ms to about 1,023 ms per task.
These numbers are generated by `pnpm benchmark`; see
`docs/valoraiplus_benchmark_method.md`.
