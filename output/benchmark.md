Measured 2026-12-06T04:45:01.558Z · 10 runs × 12 scenarios · tokenizer: cl100k_base · price: $0.25/1M input tokens (gpt-5-mini).

| Arm | Context tokens per task | Context assembly latency per task | Context velocity | Estimated input cost per 12-task run | Decision quality |
|---|---:|---:|---:|---:|---:|
| Baseline — full policy + full ledger + history | 4,150 ± 0 | 7 ms ± 0 ms | 566,705 tok/s | $0.0124 | 100.0% |
| **Meko-retrieved context** | **1,203 ± 0** | **718 ms ± 5 ms** | **1,675 tok/s** | **$0.0036** | **100.0%** |

**71.0% fewer context tokens** at the same measured decision quality.

Token counts are measured, not estimated. Latency is wall-clock context assembly (PostgreSQL reads plus Meko searches) on the benchmark machine. The pipeline's narrative layer is deterministic, so this is not an LLM billing claim.

Navier–Stokes flow pruning removed 310 redundant token(s) per task in the Meko arm before the gate. Context velocity is tokens processed per second of context assembly; the retrieval-bound Meko arm is slower, which is why the win is measured in tokens and auditability, not speed.