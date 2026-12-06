/**
 * ValorAiPlus//e — structured audit store.
 *
 * PostgreSQL 16 and YugabyteDB YSQL share this schema. The SQL deliberately
 * avoids extensions and vendor-only types so the same migration runs unchanged
 * on both engines. JSONB, NUMERIC, TIMESTAMPTZ, and TEXT are supported by YSQL.
 */

import { Pool } from "pg";
import { buildTree, verifyManifestSignature } from "./valoraiplus_anchor.js";
import type {
  CheckpointState,
  DecisionRecord,
  DecisionSummary,
  MerkleLeaf,
  MerkleLeafInput,
  MerkleManifest,
  PriorDecisionRow,
  PriorRequestRow,
  Scenario,
  Vendor,
  VendorRow,
  Verdict,
} from "./valoraiplus_types.js";

export interface ValorDbOptions {
  connectionString?: string;
}

export interface Snapshot {
  generatedAt: string;
  mode: "postgres";
  decisions: DecisionRecord[];
  manifests: Record<string, MerkleManifest>;
  leaves: Record<string, MerkleLeaf[]>;
  vendors: VendorRow[];
  requests: PriorRequestRow[];
  benchmark: unknown;
}

const MIGRATIONS = `
CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  risk_tier TEXT NOT NULL,
  restricted BOOLEAN NOT NULL DEFAULT FALSE,
  country TEXT NOT NULL,
  soc2_type_ii BOOLEAN NOT NULL DEFAULT FALSE,
  soc2_report_age_months INTEGER,
  dpa_signed BOOLEAN NOT NULL DEFAULT FALSE,
  data_residency TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL UNIQUE,
  vendor_id TEXT NOT NULL,
  amount_usd NUMERIC(12,2) NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  title TEXT NOT NULL DEFAULT '',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  scenario_id TEXT NOT NULL,
  vendor_id TEXT NOT NULL,
  vendor_name TEXT NOT NULL,
  title TEXT NOT NULL,
  amount_usd NUMERIC(12,2) NOT NULL,
  category TEXT NOT NULL,
  verdict TEXT NOT NULL,
  explanation TEXT NOT NULL,
  because TEXT NOT NULL,
  cited_rule_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  tokens_total INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed',
  conversation_id TEXT NOT NULL DEFAULT '',
  datapack_id TEXT NOT NULL DEFAULT '',
  merkle_root TEXT NOT NULL DEFAULT '',
  meko_trace_hash TEXT NOT NULL DEFAULT '',
  artifact_hash TEXT,
  trace_json JSONB NOT NULL,
  gate_json JSONB NOT NULL,
  retrieved_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  db_rows_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  failure_json JSONB,
  resumed_from TEXT,
  previous_root TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trace_leaves (
  decision_id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  agent TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  leaf_hash TEXT NOT NULL,
  PRIMARY KEY (decision_id, idx)
);

CREATE TABLE IF NOT EXISTS merkle_roots (
  decision_id TEXT PRIMARY KEY,
  root_hash TEXT NOT NULL,
  algo TEXT NOT NULL DEFAULT 'SHA-256',
  tag TEXT NOT NULL DEFAULT 'STPAUL_NODE_SEALED',
  manifest_json JSONB NOT NULL,
  signature TEXT NOT NULL,
  public_key TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS checkpoints (
  workflow_id TEXT PRIMARY KEY,
  step TEXT NOT NULL,
  state_json JSONB NOT NULL,
  status TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS valoraiplus_meta (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS decisions_vendor_idx ON decisions (vendor_id);
CREATE INDEX IF NOT EXISTS decisions_scenario_idx ON decisions (scenario_id);
CREATE INDEX IF NOT EXISTS decisions_created_idx ON decisions (created_at);
CREATE INDEX IF NOT EXISTS requests_vendor_idx ON requests (vendor_id, created_at);
CREATE INDEX IF NOT EXISTS leaves_decision_idx ON trace_leaves (decision_id, idx);
`;

export class ValorDb {
  readonly pool: Pool;

  constructor(options: ValorDbOptions = {}) {
    const connectionString =
      options.connectionString ||
      process.env.DATABASE_URL ||
      "postgresql://valor:valor@localhost:5432/valoraiplus";
    this.pool = new Pool({
      connectionString,
      max: 6,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async migrate(): Promise<void> {
    await this.pool.query(MIGRATIONS);
  }

  async reset(): Promise<void> {
    await this.pool.query(
      "TRUNCATE decisions, trace_leaves, merkle_roots, checkpoints, requests, vendors, valoraiplus_meta RESTART IDENTITY CASCADE",
    );
  }

  async upsertVendors(vendors: Vendor[]): Promise<void> {
    for (const vendor of vendors) {
      await this.pool.query(
        `INSERT INTO vendors
          (id, name, risk_tier, restricted, country, soc2_type_ii, soc2_report_age_months, dpa_signed, data_residency, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, risk_tier = EXCLUDED.risk_tier, restricted = EXCLUDED.restricted,
          country = EXCLUDED.country, soc2_type_ii = EXCLUDED.soc2_type_ii,
          soc2_report_age_months = EXCLUDED.soc2_report_age_months, dpa_signed = EXCLUDED.dpa_signed,
          data_residency = EXCLUDED.data_residency, notes = EXCLUDED.notes`,
        [
          vendor.id,
          vendor.name,
          vendor.riskTier,
          vendor.restricted,
          vendor.country,
          vendor.soc2TypeII,
          vendor.soc2ReportAgeMonths,
          vendor.dpaSigned,
          vendor.dataResidency,
          vendor.notes,
        ],
      );
    }
  }

  async insertRequests(scenarios: Scenario[], baseTime = Date.now()): Promise<void> {
    for (const [index, scenario] of scenarios.entries()) {
      const createdAt = new Date(baseTime + index * 1000).toISOString();
      await this.pool.query(
        `INSERT INTO requests (id, scenario_id, vendor_id, amount_usd, category, status, title, payload, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (scenario_id) DO UPDATE SET
          vendor_id = EXCLUDED.vendor_id, amount_usd = EXCLUDED.amount_usd, category = EXCLUDED.category,
          title = EXCLUDED.title, payload = EXCLUDED.payload, created_at = EXCLUDED.created_at`,
        [
          `req_${scenario.scenarioId}`,
          scenario.scenarioId,
          scenario.vendorId,
          scenario.amountUsd,
          scenario.category,
          "pending",
          scenario.title,
          JSON.stringify(scenario),
          createdAt,
        ],
      );
    }
  }

  async getVendor(id: string): Promise<VendorRow | null> {
    const result = await this.pool.query(
      `SELECT id, name, risk_tier, restricted, country, soc2_type_ii, soc2_report_age_months,
              dpa_signed, data_residency, notes, created_at
       FROM vendors WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapVendorRow(row) : null;
  }

  async listVendors(): Promise<VendorRow[]> {
    const result = await this.pool.query(
      `SELECT id, name, risk_tier, restricted, country, soc2_type_ii, soc2_report_age_months,
              dpa_signed, data_residency, notes, created_at
       FROM vendors ORDER BY id`,
    );
    return result.rows.map(mapVendorRow);
  }

  async getRequestByScenario(scenarioId: string): Promise<PriorRequestRow | null> {
    const result = await this.pool.query(
      `SELECT id, scenario_id, vendor_id, amount_usd, category, status, created_at
       FROM requests WHERE scenario_id = $1`,
      [scenarioId],
    );
    const row = result.rows[0];
    return row ? mapRequestRow(row) : null;
  }

  async getRequestPayload(scenarioId: string): Promise<Scenario | null> {
    const result = await this.pool.query("SELECT payload FROM requests WHERE scenario_id = $1", [scenarioId]);
    return result.rows[0] ? (result.rows[0].payload as Scenario) : null;
  }

  async listRequests(): Promise<PriorRequestRow[]> {
    const result = await this.pool.query(
      `SELECT id, scenario_id, vendor_id, amount_usd, category, status, created_at
       FROM requests ORDER BY created_at`,
    );
    return result.rows.map(mapRequestRow);
  }

  async getPriorRequests(vendorId: string, category: string, beforeIso: string, excludeId: string): Promise<PriorRequestRow[]> {
    const result = await this.pool.query(
      `SELECT id, scenario_id, vendor_id, amount_usd, category, status, created_at
       FROM requests
       WHERE vendor_id = $1 AND category = $2 AND created_at < $3 AND id <> $4
       ORDER BY created_at`,
      [vendorId, category, beforeIso, excludeId],
    );
    return result.rows.map(mapRequestRow);
  }

  async getPriorDecisions(vendorId: string, beforeIso: string): Promise<PriorDecisionRow[]> {
    const result = await this.pool.query(
      `SELECT id, scenario_id, vendor_id, verdict, created_at
       FROM decisions
       WHERE vendor_id = $1 AND created_at < $2 AND status <> 'failed'
       ORDER BY created_at`,
      [vendorId, beforeIso],
    );
    return result.rows.map((row) => ({
      id: row.id,
      scenarioId: row.scenario_id,
      vendorId: row.vendor_id,
      verdict: row.verdict as Verdict,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  async setRequestStatus(scenarioId: string, status: string): Promise<void> {
    await this.pool.query("UPDATE requests SET status = $1 WHERE scenario_id = $2", [status, scenarioId]);
  }

  async insertDecision(record: DecisionRecord, leaves: MerkleLeafInput[], manifest: MerkleManifest): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO decisions
          (id, request_id, scenario_id, vendor_id, vendor_name, title, amount_usd, category, verdict,
           explanation, because, cited_rule_ids, tokens_total, latency_ms, status, conversation_id,
           datapack_id, merkle_root, meko_trace_hash, artifact_hash, trace_json, gate_json,
           retrieved_json, db_rows_json, tags, failure_json, resumed_from, previous_root, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)
         ON CONFLICT (id) DO UPDATE SET
          verdict = EXCLUDED.verdict, explanation = EXCLUDED.explanation, because = EXCLUDED.because,
          cited_rule_ids = EXCLUDED.cited_rule_ids, tokens_total = EXCLUDED.tokens_total,
          latency_ms = EXCLUDED.latency_ms, status = EXCLUDED.status, conversation_id = EXCLUDED.conversation_id,
          datapack_id = EXCLUDED.datapack_id, merkle_root = EXCLUDED.merkle_root,
          meko_trace_hash = EXCLUDED.meko_trace_hash, artifact_hash = EXCLUDED.artifact_hash,
          trace_json = EXCLUDED.trace_json, gate_json = EXCLUDED.gate_json,
          retrieved_json = EXCLUDED.retrieved_json, db_rows_json = EXCLUDED.db_rows_json,
          tags = EXCLUDED.tags, failure_json = EXCLUDED.failure_json,
          resumed_from = EXCLUDED.resumed_from, previous_root = EXCLUDED.previous_root`,
        [
          record.id,
          record.requestId,
          record.scenarioId,
          record.vendorId,
          record.vendorName,
          record.title,
          record.amountUsd,
          record.category,
          record.verdict,
          record.explanation,
          record.because,
          JSON.stringify(record.citedRuleIds),
          record.tokensTotal,
          record.latencyMs,
          record.status,
          record.conversationId,
          record.traceDatapackId,
          record.merkleRoot,
          record.mekoTraceHash,
          record.artifactHash ?? null,
          JSON.stringify(record),
          JSON.stringify(record.gate),
          JSON.stringify({ memories: record.retrievedMemories, rules: record.retrievedRules }),
          JSON.stringify(record.dbRows),
          JSON.stringify([]),
          record.failure ? JSON.stringify(record.failure) : null,
          record.resumedFrom ?? null,
          record.previousRoot ?? null,
          record.createdAt,
        ],
      );

      await client.query("DELETE FROM trace_leaves WHERE decision_id = $1", [record.id]);
      const tree = buildTree(leaves);
      for (const leaf of tree.leaves) {
        await client.query(
          `INSERT INTO trace_leaves (decision_id, idx, agent, kind, payload_json, leaf_hash)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [record.id, leaf.idx, leaf.agent, leaf.kind, JSON.stringify(leaf.payload), leaf.leafHash],
        );
      }

      await client.query(
        `INSERT INTO merkle_roots (decision_id, root_hash, algo, tag, manifest_json, signature, public_key, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (decision_id) DO UPDATE SET
          root_hash = EXCLUDED.root_hash, algo = EXCLUDED.algo, tag = EXCLUDED.tag,
          manifest_json = EXCLUDED.manifest_json, signature = EXCLUDED.signature,
          public_key = EXCLUDED.public_key, created_at = EXCLUDED.created_at`,
        [
          record.id,
          manifest.root,
          manifest.algo,
          manifest.tag,
          JSON.stringify(manifest),
          manifest.signature,
          manifest.publicKey,
          manifest.timestamp,
        ],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async getDecision(id: string): Promise<DecisionRecord | null> {
    const result = await this.pool.query("SELECT trace_json FROM decisions WHERE id = $1", [id]);
    const row = result.rows[0];
    return row ? (row.trace_json as DecisionRecord) : null;
  }

  async listDecisionRecords(): Promise<DecisionRecord[]> {
    const result = await this.pool.query("SELECT trace_json FROM decisions ORDER BY created_at");
    return result.rows.map((row) => row.trace_json as DecisionRecord);
  }

  async listDecisions(): Promise<DecisionSummary[]> {
    const result = await this.pool.query(
      `SELECT d.id, d.scenario_id, d.title, d.vendor_name, d.amount_usd, d.category, d.verdict,
              d.status, d.tokens_total, d.latency_ms, d.merkle_root, d.created_at, d.failure_json,
              d.resumed_from, d.trace_json, r.manifest_json, r.signature, r.public_key
       FROM decisions d LEFT JOIN merkle_roots r ON r.decision_id = d.id
       ORDER BY d.created_at`,
    );
    const summaries: DecisionSummary[] = [];
    for (const row of result.rows) {
      const manifest = row.manifest_json as MerkleManifest | null;
      const trace = row.trace_json as DecisionRecord | null;
      const leaves = await this.getLeaves(row.id);
      let verified = false;
      if (manifest && leaves.length > 0) {
        verified = buildTree(leaves).root === manifest.root && verifyManifestSignature(manifest);
      }
      summaries.push({
        id: row.id,
        scenarioId: row.scenario_id,
        title: row.title,
        vendorName: row.vendor_name,
        amountUsd: Number(row.amount_usd),
        category: row.category,
        verdict: row.verdict as Verdict,
        status: row.status,
        tokensTotal: row.tokens_total,
        latencyMs: row.latency_ms,
        merkleRoot: row.merkle_root,
        merkleVerified: verified,
        createdAt: new Date(row.created_at).toISOString(),
        tags: [],
        hasFailure: Boolean(row.failure_json),
        resumedFrom: row.resumed_from ?? undefined,
        flow: trace?.flow,
        riskIndex: trace?.gate?.riskIndex,
      });
    }
    return summaries;
  }

  async getLeaves(decisionId: string): Promise<MerkleLeaf[]> {
    const result = await this.pool.query(
      `SELECT idx, agent, kind, payload_json, leaf_hash
       FROM trace_leaves WHERE decision_id = $1 ORDER BY idx`,
      [decisionId],
    );
    return result.rows.map((row) => ({
      idx: row.idx,
      agent: row.agent,
      kind: row.kind,
      payload: row.payload_json,
      leafHash: row.leaf_hash,
    }));
  }

  async getManifest(decisionId: string): Promise<MerkleManifest | null> {
    const result = await this.pool.query(
      "SELECT manifest_json FROM merkle_roots WHERE decision_id = $1",
      [decisionId],
    );
    return result.rows[0] ? (result.rows[0].manifest_json as MerkleManifest) : null;
  }

  async getDecisionDatapack(decisionId: string): Promise<string | null> {
    const result = await this.pool.query("SELECT datapack_id FROM decisions WHERE id = $1", [decisionId]);
    return result.rows[0]?.datapack_id || null;
  }

  async saveCheckpoint(checkpoint: CheckpointState, status: "running" | "failed" | "completed"): Promise<void> {
    await this.pool.query(
      `INSERT INTO checkpoints (workflow_id, step, state_json, status, updated_at)
       VALUES ($1,$2,$3,$4,NOW())
       ON CONFLICT (workflow_id) DO UPDATE SET
        step = EXCLUDED.step, state_json = EXCLUDED.state_json, status = EXCLUDED.status, updated_at = NOW()`,
      [checkpoint.workflowId, "agent1_complete", JSON.stringify(checkpoint), status],
    );
  }

  async loadCheckpoint(workflowId: string): Promise<{ checkpoint: CheckpointState; status: string; step: string } | null> {
    const result = await this.pool.query(
      "SELECT state_json, status, step FROM checkpoints WHERE workflow_id = $1",
      [workflowId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { checkpoint: row.state_json as CheckpointState, status: row.status, step: row.step };
  }

  async setCheckpointStatus(workflowId: string, status: "running" | "failed" | "completed", step?: string): Promise<void> {
    await this.pool.query(
      "UPDATE checkpoints SET status = $1, step = COALESCE($2, step), updated_at = NOW() WHERE workflow_id = $3",
      [status, step ?? null, workflowId],
    );
  }

  async setMeta(key: string, value: unknown): Promise<void> {
    await this.pool.query(
      `INSERT INTO valoraiplus_meta (key, value) VALUES ($1,$2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, JSON.stringify(value)],
    );
  }

  async getMeta<T>(key: string): Promise<T | null> {
    const result = await this.pool.query("SELECT value FROM valoraiplus_meta WHERE key = $1", [key]);
    return result.rows[0] ? (result.rows[0].value as T) : null;
  }

  async countDecisions(): Promise<number> {
    const result = await this.pool.query("SELECT COUNT(*)::int AS count FROM decisions");
    return result.rows[0]?.count ?? 0;
  }

  async exportSnapshot(benchmark: unknown = null): Promise<Snapshot> {
    const decisions = await this.listDecisionRecords();
    const manifests: Record<string, MerkleManifest> = {};
    const leaves: Record<string, MerkleLeaf[]> = {};
    for (const decision of decisions) {
      const manifest = await this.getManifest(decision.id);
      if (manifest) manifests[decision.id] = manifest;
      leaves[decision.id] = await this.getLeaves(decision.id);
    }
    return {
      generatedAt: new Date().toISOString(),
      mode: "postgres",
      decisions,
      manifests,
      leaves,
      vendors: await this.listVendors(),
      requests: await this.listRequests(),
      benchmark,
    };
  }
}

function mapVendorRow(row: Record<string, unknown>): VendorRow {
  return {
    id: String(row.id),
    name: String(row.name),
    riskTier: row.risk_tier as VendorRow["riskTier"],
    restricted: Boolean(row.restricted),
    country: String(row.country),
    soc2TypeII: Boolean(row.soc2_type_ii),
    soc2ReportAgeMonths: row.soc2_report_age_months === null ? null : Number(row.soc2_report_age_months),
    dpaSigned: Boolean(row.dpa_signed),
    dataResidency: String(row.data_residency),
    notes: String(row.notes ?? ""),
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

function mapRequestRow(row: Record<string, unknown>): PriorRequestRow {
  return {
    id: String(row.id),
    scenarioId: String(row.scenario_id),
    vendorId: String(row.vendor_id),
    amountUsd: Number(row.amount_usd),
    category: String(row.category),
    status: String(row.status),
    createdAt: new Date(row.created_at as string).toISOString(),
  };
}

const globalForDb = globalThis as unknown as { __valorDb?: ValorDb };

export function getDb(connectionString?: string): ValorDb {
  if (!globalForDb.__valorDb) {
    globalForDb.__valorDb = new ValorDb({ connectionString });
  }
  return globalForDb.__valorDb;
}
