/** `pnpm seed` — seed PostgreSQL rows, Meko datapacks, the policy KB, and collective memory. */

import { ValorDb, ValorPipeline, createMekoClient, loadMekoConfig, loadPipelineConfig } from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";
import { loadScenarioFile, seedMeko, seedStructuredData } from "./valoraiplus_seed.js";

async function main(): Promise<void> {
  loadEnv();
  const meko = createMekoClient(loadMekoConfig());
  const health = await meko.health();
  if (!health.ok) throw new Error(`Meko is not reachable at ${loadMekoConfig().baseUrl}; start it with \`meko serve\`.`);
  const db = new ValorDb();
  try {
    const file = loadScenarioFile();
    await seedStructuredData(db, file);
    const pipeline = new ValorPipeline(db, meko, loadPipelineConfig());
    const seeded = await seedMeko(pipeline, meko, db, file, { force: process.argv.includes("--force") });
    console.log(`Seeded ${file.vendors.length} vendors, ${file.scenarios.length} requests, ${seeded.chunks} policy chunks.`);
    console.log(`intake=${seeded.intakeDatapackId} compliance=${seeded.complianceDatapackId} mode=${meko.mode}`);
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
