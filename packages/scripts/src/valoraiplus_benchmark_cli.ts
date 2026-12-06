/** `pnpm benchmark` — 10 measured runs of the 12 scenarios, baseline vs Meko. */

import { ValorDb, createMekoClient, loadMekoConfig } from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";
import { loadScenarioFile } from "./valoraiplus_seed.js";
import { runBenchmark } from "./valoraiplus_benchmark.js";

async function main(): Promise<void> {
  loadEnv();
  const meko = createMekoClient(loadMekoConfig());
  const health = await meko.health();
  if (!health.ok) throw new Error(`Meko is not reachable at ${loadMekoConfig().baseUrl}; start it with \`meko serve\`.`);
  const db = new ValorDb();
  try {
    const benchmark = await runBenchmark(db, meko, loadScenarioFile(), { runs: 10, writeReadme: true });
    await db.setMeta("benchmark", benchmark);
    const snapshot = await db.exportSnapshot(benchmark);
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(new URL("../../../apps/web/data", import.meta.url), { recursive: true });
    writeFileSync(new URL("../../../apps/web/data/snapshot.json", import.meta.url), JSON.stringify(snapshot, null, 2));
    console.log(`\n${benchmark.markdown}`);
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
