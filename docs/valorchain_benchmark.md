# VALORCHAIN-G v4 — reported local benchmark

> **Provenance.** These results were reported by the separate VALORCHAIN-G v4 prototype, which targets a different local pipeline API. They were not re-run against this repository's live Meko + PostgreSQL pipeline and are not part of the audited decision traces. The permanent mirror presents them on a separate, labelled research page: `/valorchain/`.

Local synthetic pipeline; no LLM calls or blockchain consensus; SHA3-256 commitments and classical signed Merkle manifests.

| Metric | Result |
|---|---:|
| Scenarios × repetitions | 12 × 10 |
| Paired executions | 120 |
| Baseline UTF-8 bytes | 269350 |
| Optimized UTF-8 bytes | 158430 |
| Weighted byte reduction | 41.1806% |
| Weighted cl100k reduction | BLOCKED |
| Weighted o200k reduction | BLOCKED |
| Mean commitment creation (ms) | 0.0479 |
| p95 commitment creation (ms) | 0.0789 |
| Mean classical signing (ms) | 0.1263 |
| Mean full chain verification (ms) | 0.5779 |
| Integrity / tamper / replay checks | 120/120 pairs |
| Required evidence checks | 120/120 pairs |
| Expected outcomes / recovery | 120/120 pairs |
| ML-DSA-65 signing | BLOCKED |
| Consensus latency saved | NOT MEASURED |

SHA3-256 is a hash, not a lattice signature or a consensus protocol. The dimensionless acceleration index is 100 / positive o200k token reduction; it is not Newtonian physical acceleration. Missing token counts produce null, not estimates. No real provider token usage, on-chain finality, or network security improvement measured. The commitment binds the observed context and signed decision root. Demonstration public keys require external trust for production use.
