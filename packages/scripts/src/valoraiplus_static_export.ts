/**
 * Pre-compute the real verification result (normal and simulated tamper) for
 * every sealed decision in the web snapshot. The permanent GitHub Pages mirror
 * is static, so it cannot call the Next.js verify route; the ProofPanel loads
 * this bundle instead. The same `verifyTraceIntegrity` code path is used here,
 * in `snapshot` mode, and every hash/signature check is real.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  verifyTraceIntegrity,
  type IntegritySources,
  type Snapshot,
  type VerificationResult,
} from "@valoraiplus/core";

interface StaticVerificationBundle {
  generatedAt: string;
  mode: "snapshot";
  results: Record<string, { normal: VerificationResult; tamper: VerificationResult }>;
}

const snapshotPath = resolve(process.cwd(), "apps/web/data/snapshot.json");
const outputPath = resolve(process.cwd(), "apps/web/data/static_verification.json");
const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8")) as Snapshot;

const sources: IntegritySources = {
  getLeaves: async (decisionId) => snapshot.leaves[decisionId] ?? [],
  getManifest: async (decisionId) => snapshot.manifests[decisionId] ?? null,
  getMekoConversation: async () => null,
  getConversationDatapack: async () => null,
};

const results: StaticVerificationBundle["results"] = {};
for (const decision of snapshot.decisions) {
  const normal = await verifyTraceIntegrity(decision.id, sources, { mode: "snapshot" });
  const tamper = await verifyTraceIntegrity(decision.id, sources, { mode: "snapshot", tamper: true });
  if (!normal.verified) {
    throw new Error(`Snapshot verification failed for ${decision.id}; refusing to build a public mirror.`);
  }
  if (tamper.verified || !tamper.tamperedLeaf) {
    throw new Error(`Tamper check did not fail closed for ${decision.id}; refusing to build a public mirror.`);
  }
  results[decision.id] = { normal, tamper };
}

const bundle: StaticVerificationBundle = {
  generatedAt: new Date().toISOString(),
  mode: "snapshot",
  results,
};

writeFileSync(outputPath, JSON.stringify(bundle, null, 2));
console.log(
  `Wrote ${outputPath}: ${Object.keys(results).length}/${snapshot.decisions.length} decisions verified, tamper checks failed closed.`,
);
