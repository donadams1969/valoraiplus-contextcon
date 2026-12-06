"use client";

import { useState } from "react";
import type { MerkleProof, VerificationResult } from "@valoraiplus/core";
import { MerkleBadge } from "./valor_badges";

interface Props {
  decisionId: string;
  initial: VerificationResult;
  proof: MerkleProof;
  leafKind: string;
}

const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function short(hash: string | null | undefined, size = 16): string {
  if (!hash) return "—";
  return hash.length <= size * 2 ? hash : `${hash.slice(0, size)}…${hash.slice(-6)}`;
}

export function ProofPanel({ decisionId, initial, proof, leafKind }: Props) {
  const [result, setResult] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state = loading
    ? "checking"
    : result.tamper && !result.verified
      ? "tampered"
      : result.verified
        ? "verified"
        : result.meko.status === "mismatch"
          ? "tampered"
          : "unknown";

  async function run(tamper: boolean) {
    setLoading(true);
    setError(null);
    try {
      if (STATIC_SITE) {
        const response = await fetch(`${BASE_PATH}/data/static_verification.json`);
        if (!response.ok) throw new Error("Build-time verification bundle is unavailable");
        const bundle = (await response.json()) as {
          results: Record<string, { normal: VerificationResult; tamper: VerificationResult }>;
        };
        const entry = bundle.results[decisionId];
        if (!entry) throw new Error("No build-time verification result for this decision");
        setResult(tamper ? entry.tamper : entry.normal);
        return;
      }
      const response = await fetch(`/api/decisions/${decisionId}/verify?tamper=${tamper ? 1 : 0}`, { method: "POST" });
      const payload = (await response.json()) as VerificationResult & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Verification failed");
      setResult(payload);
    } catch (caught) {
      setError((caught as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="surface-strong p-4" aria-labelledby="proof-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="kicker">Cryptographic seal</div>
          <h2 id="proof-title" className="text-lg font-bold tracking-tight">Merkle integrity proof</h2>
        </div>
        <MerkleBadge state={state} />
      </div>

      <p className="text-[11.5px] muted mt-2 leading-relaxed">
        {STATIC_SITE
          ? "This permanent mirror runs the same verifier over the sealed snapshot at build time: it recomputes the SHA-256 tree, compares the stored digest, and checks the Ed25519 manifest signature. The live stack additionally re-fetches the three agent-owned Meko conversations."
          : "The verifier recomputes the SHA-256 tree from the PostgreSQL leaves, re-fetches the three agent-owned Meko conversations, compares the combined digest, and checks the Ed25519 manifest signature."}
      </p>

      <div className="flex flex-wrap gap-2 mt-3">
        <button className="btn btn-primary" onClick={() => run(false)} disabled={loading}>
          {loading ? "Checking…" : "Verify trace"}
        </button>
        <button className="btn btn-danger" onClick={() => run(true)} disabled={loading}>
          Simulate tamper
        </button>
        {STATIC_SITE ? <span className="badge badge-gray self-center">Build-time verification · snapshot</span> : null}
      </div>
      {error ? <p className="text-xs mt-2" style={{ color: "var(--red)" }}>{error}</p> : null}

      <div className="mt-4">
        <div className="detail-row">
          <span className="faint">Stored root</span>
          <span className="hash">{result.root.stored}</span>
        </div>
        <div className="detail-row">
          <span className="faint">Recomputed root</span>
          <span className="hash" style={{ color: result.root.matches ? "var(--emerald)" : "var(--red)" }}>{result.root.recomputed}</span>
        </div>
        <div className="detail-row">
          <span className="faint">Leaves</span>
          <span>{result.leafCount} · schema v1.0 · STPAUL_NODE_SEALED</span>
        </div>
        <div className="detail-row">
          <span className="faint">Meko digest</span>
          <span className="hash" style={{ color: result.meko.matches ? "var(--emerald)" : "var(--red)" }}>
            {result.meko.status} · {short(result.meko.storedDigest, 12)}
          </span>
        </div>
        <div className="detail-row">
          <span className="faint">Ed25519 signature</span>
          <span style={{ color: result.signature.valid ? "var(--emerald)" : "var(--red)" }}>{result.signature.valid ? "valid" : "invalid"}</span>
        </div>
        <div className="detail-row">
          <span className="faint">Meko detail</span>
          <span className="text-[11.5px] muted">{result.meko.detail}</span>
        </div>
      </div>

      <details className="mt-3" open>
        <summary className="text-[11.5px] font-semibold" style={{ color: "var(--blue)" }}>
          Inclusion proof · leaf {proof.leafIndex} · {leafKind} ↓
        </summary>
        <div className="mt-2 rounded-lg border hairline p-3" style={{ background: "rgba(114,183,255,0.035)" }}>
          <div className="mono text-[10px] faint mb-2">leaf {short(proof.leafHash, 18)}</div>
          <ol className="space-y-1.5">
            {proof.steps.map((step, index) => (
              <li key={index} className="flex items-center justify-between gap-2 mono text-[10.5px]">
                <span className="faint">step {index + 1} · {step.side}</span>
                <span className="hash">{short(step.sibling, 14)}</span>
              </li>
            ))}
          </ol>
          <div className="mono text-[10px] mt-2" style={{ color: "var(--emerald)" }}>→ root {short(proof.root, 18)}</div>
        </div>
      </details>

      {result.tamperedLeaf ? (
        <div className="mt-3 rounded-lg border p-3" style={{ borderColor: "rgba(255,115,115,0.4)", background: "rgba(255,115,115,0.06)" }}>
          <div className="flex items-center justify-between">
            <span className="badge badge-red">Tamper simulated</span>
            <span className="mono text-[10px] faint">in-memory only</span>
          </div>
          <p className="text-[11.5px] mt-2 leading-relaxed">
            Leaf {result.tamperedLeaf.idx} ({result.tamperedLeaf.kind}) was mutated. Its inclusion proof no longer verifies against the stored root
            <strong style={{ color: "var(--red)" }}> ({String(result.tamperedLeaf.proofValidAgainstStoredRoot)})</strong>. The database and Meko are untouched.
          </p>
          <div className="mono text-[10px] mt-2 space-y-1">
            <div className="faint">original {short(result.tamperedLeaf.originalHash, 14)}</div>
            <div style={{ color: "var(--red)" }}>tampered {short(result.tamperedLeaf.tamperedHash, 14)}</div>
          </div>
        </div>
      ) : null}

      <p className="text-[10px] faint mt-3">
        Checked {new Date(result.checkedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC · mode {result.mode}
      </p>
    </section>
  );
}
