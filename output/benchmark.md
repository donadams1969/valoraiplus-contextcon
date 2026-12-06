Measured 2026-12-06T03:50:00.224Z · 10 runs × 12 scenarios · tokenizer: cl100k_base · price: $0.25/1M input tokens (gpt-5-mini).

| Arm | Context tokens per task | Context assembly latency per task | Estimated input cost per 12-task run | Decision quality |
|---|---:|---:|---:|---:|
| Baseline — full policy + full ledger + history | 4,166 ± 0 | 8 ms ± 1 ms | $0.0125 | 100.0% |
| **Meko-retrieved context** | **1,661 ± 0** | **1023 ms ± 294 ms** | **$0.0050** | **100.0%** |

**60.1% fewer context tokens** at the same measured decision quality.

Token counts are measured, not estimated. Latency is wall-clock context assembly (PostgreSQL reads plus Meko searches) on the benchmark machine. The pipeline's narrative layer is deterministic, so this is not an LLM billing claim.