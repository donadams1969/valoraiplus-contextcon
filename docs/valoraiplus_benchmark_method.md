# Benchmark method

The benchmark answers one narrow question: **for the same twelve scenarios and the
same deterministic decision gate, how much context does each arm need, and what does
that context cost?**

It does not claim an end-to-end LLM latency or billing improvement. The narrative
layer is deterministic; no model call is made during the benchmark.

## Arms

### Baseline — full context

For each scenario, the baseline assembles:

- the full policy playbook (`packages/data/valoraiplus_policies.md`);
- the full vendor ledger (all 12 vendors);
- the full request ledger (all 12 requests);
- every decision that existed before the request (id, scenario, vendor, category,
  amount, verdict, because clause);
- the current request and the prior requests for the same vendor/category.

This is the "load everything a naive agent can see" baseline. It is deliberately
generous: a production agent would not normally stuff the entire ledger.

### Meko — retrieved context

The Meko arm runs the same searches as the production agents:

- a primary `context_search` over the compliance datapack (policy + memory);
- targeted knowledge-base searches for any expected rule the primary search missed;
- a memory search for the precedent when `precedentFrom` is set;
- the current vendor row and prior requests for the same vendor/category.

It does **not** load the full policy file or the full ledger.

## Metrics

| Metric | Definition |
|---|---|
| Context tokens | `gpt-tokenizer` `encode()` length of the assembled context string. Tokenizer: `cl100k_base`. |
| Tokens per task | Run total ÷ 12. Mean and standard deviation are computed over 10 run totals, then divided by 12. |
| Context assembly latency | Wall-clock time to read PostgreSQL rows and execute Meko searches. Mean and standard deviation over 10 runs. |
| Estimated input cost | Measured tokens × `LLM_INPUT_PRICE_PER_M` ÷ 1,000,000. It is an input-context estimate, not an invoice. |
| Decision quality | Fraction of the 120 decisions (10 runs × 12 scenarios) whose gate verdict matches the expected verdict. |

Both arms run the same `evaluateCompliance` gate and the same 12 expected verdicts.
The benchmark does not write decisions, memories, or artifacts.

## Reproduce

```bash
pnpm setup -- --force     # seeds the stores
pnpm scenarios            # completes all 12, including resume
pnpm benchmark            # 10 runs × 12 scenarios
```

Raw output: `output/benchmark.json` and `output/benchmark.md`. The README block
between `<!-- BENCHMARK:START -->` and `<!-- BENCHMARK:END -->` is replaced with the
measured table on every run.

## Observed result (verified build)

| Arm | Context tokens/task | Context latency/task | Input cost per 12 tasks | Quality |
|---|---:|---:|---:|---:|
| Baseline | 4,166 ± 0 | 8 ms ± 1 ms | $0.0125 | 100.0% |
| Meko | 1,661 ± 0 | 1,023 ms ± 294 ms | $0.0050 | 100.0% |

**60.1% fewer context tokens at the same decision quality.** The Meko arm pays
roughly 1,015 ms more retrieval latency per task on this machine. That trade-off is
stated in the UI and README rather than hidden.

The zero token standard deviation is expected: tokenization and the fixed 12-scenario
set are deterministic. Latency varies slightly with Meko's search cache and process
scheduling.

## Threats to validity

- **Synthetic corpus.** The policy playbook is short (about 1,700 tokens). A larger
  real policy library would change the ratio.
- **Deterministic gate.** Quality measures verdict agreement, not whether the policy
  is good or whether an LLM would follow it.
- **Single machine.** Latency is machine-specific. The benchmark records wall-clock
  values, not a normalized throughput claim.
- **Baseline is a strawman by design.** It represents "load everything", not the
  best possible non-Meko implementation. A careful agent could summarize the policy
  and history and reduce the baseline; that summarization would itself cost tokens
  and introduce loss.
- **Mock mode is excluded.** `MOCK_MEKO=true` runs are labelled and are not used for
  the README table.
