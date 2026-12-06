/** `pnpm db:reset [-- --meko]` — truncate audit tables and optionally clear Meko state. */

import { ValorDb, ValorPipeline, createMekoClient, loadMekoConfig, loadPipelineConfig } from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";
import { cleanupMeko } from "./valoraiplus_seed.js";

async function main(): Promise<void> {
  loadEnv();
  const db = new ValorDb();
  try {
    await db.migrate();
    await db.reset();
    console.log("Truncated decisions, trace_leaves, merkle_roots, checkpoints, requests, vendors, and meta.");
    if (process.argv.includes("--meko")) {
      const meko = createMekoClient(loadMekoConfig());
      const health = await meko.health();
      if (!health.ok) throw new Error("Meko is not reachable; cannot clear Meko state.");
      const pipeline = new ValorPipeline(db, meko, loadPipelineConfig());
      const { intake, compliance, coder } = await pipeline.init();
      await cleanupMeko(meko, intake.id, compliance.id);
      await cleanupMeko(meko, coder.id, coder.id);
      console.log("Deleted Meko conversations and agent memories in the intake, compliance, and coder datapacks.");
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
