"use client";

import { useMemo, useState } from "react";

const ZERO_HASH = "0".repeat(64);

interface ModelBlock {
  index: number;
  n: number;
  k: number;
  t0: number;
  raw: number;
  meko: number;
  ratio: number;
  complement: number;
  prevHash: string;
  hash: string;
  timestamp: string;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (Math.abs(value) >= 1e15) return value.toExponential(4);
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

async function sha256Hex(message: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error("Web Crypto is required for the SHA-256 model chain.");
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(message));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function payloadOf(block: ModelBlock) {
  return {
    index: block.index,
    n: block.n,
    k: block.k,
    t0: block.t0,
    raw: block.raw,
    meko: block.meko,
    ratio: block.ratio,
    complement: block.complement,
  };
}

export default function TheoremDModel() {
  const [n, setN] = useState(12);
  const [k, setK] = useState(1000);
  const [t0, setT0] = useState(1000);
  const [chain, setChain] = useState<ModelBlock[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verification, setVerification] = useState("No blocks recorded");

  const model = useMemo(() => {
    const raw = n * n * k * t0;
    const meko = t0;
    const ratio = n * n * k;
    const complement = ratio > 1 ? 1 - 1 / ratio : 0;
    return { raw, meko, ratio, complement };
  }, [n, k, t0]);

  const recordBlock = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setVerification("Recorded — verify chain");
    try {
      const index = chain.length + 1;
      const prevHash = chain.length > 0 ? chain[chain.length - 1]!.hash : ZERO_HASH;
      const payload = {
        index,
        n,
        k,
        t0,
        raw: model.raw,
        meko: model.meko,
        ratio: model.ratio,
        complement: model.complement,
      };
      const hash = await sha256Hex(`${prevHash}|${JSON.stringify(payload)}`);
      setChain((previous) => [
        ...previous,
        { ...payload, prevHash, hash, timestamp: new Date().toISOString() },
      ]);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The model block could not be hashed.");
    } finally {
      setBusy(false);
    }
  };

  const verifyChain = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      for (let i = 0; i < chain.length; i++) {
        const block = chain[i]!;
        const expectedPrev = i === 0 ? ZERO_HASH : chain[i - 1]!.hash;
        if (block.prevHash !== expectedPrev) {
          setVerification(`Mismatch at block ${block.index}: previous hash`);
          return;
        }
        const expected = await sha256Hex(`${block.prevHash}|${JSON.stringify(payloadOf(block))}`);
        if (expected !== block.hash) {
          setVerification(`Mismatch at block ${block.index}: hash`);
          return;
        }
      }
      setVerification(chain.length > 0 ? `Verified — ${chain.length} block${chain.length === 1 ? "" : "s"}` : "No blocks recorded");
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "The chain could not be verified.");
    } finally {
      setBusy(false);
    }
  };

  const downloadManifest = () => {
    if (chain.length === 0) return;
    const manifest = {
      note: "Theorem D modelling note — model output, not a measurement",
      model: "T_raw = N^2 * K * T0; T_Meko = T0; eta = N^2 * K",
      currentParameters: { n, k, t0 },
      blocks: chain,
      disclaimer:
        "This manifest records the inputs and arithmetic of a bookkeeping model. It does not measure a retrieval system, prove O(1) retrieval, or establish semantic fidelity.",
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "theorem_d_model_chain.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const resetChain = () => {
    setChain([]);
    setVerification("No blocks recorded");
    setError(null);
  };

  return (
    <div className="surface p-5 mt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="kicker">Interactive model · not measured</div>
          <h3 className="text-lg font-bold tracking-tight mt-1">Run the accounting and record a local block</h3>
        </div>
        <span className="badge badge-amber">Model output</span>
      </div>

      <div className="grid sm:grid-cols-3 gap-4 mt-4">
        <label className="text-xs muted">
          Clusters N
          <input
            type="number"
            min={2}
            max={100}
            value={n}
            onChange={(event) => setN(Math.max(2, Math.min(100, Math.round(Number(event.target.value) || 2))))}
            className="w-full mt-1 px-3 py-2 rounded-lg mono"
            style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
          />
        </label>
        <label className="text-xs muted">
          Turns K
          <input
            type="number"
            min={1}
            max={100000}
            value={k}
            onChange={(event) => setK(Math.max(1, Math.min(100000, Math.round(Number(event.target.value) || 1))))}
            className="w-full mt-1 px-3 py-2 rounded-lg mono"
            style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
          />
        </label>
        <label className="text-xs muted">
          Slice T₀ (tokens)
          <input
            type="number"
            min={1}
            max={1000000}
            value={t0}
            onChange={(event) => setT0(Math.max(1, Math.min(1000000, Math.round(Number(event.target.value) || 1))))}
            className="w-full mt-1 px-3 py-2 rounded-lg mono"
            style={{ background: "var(--bg)", border: "1px solid var(--line)", color: "var(--ink)" }}
          />
        </label>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        <div className="surface p-3">
          <div className="text-[11px] muted uppercase tracking-wide">Siloed replay T_raw</div>
          <div className="mono text-lg mt-1">{formatNumber(model.raw)}</div>
        </div>
        <div className="surface p-3">
          <div className="text-[11px] muted uppercase tracking-wide">Shared slice T_Meko</div>
          <div className="mono text-lg mt-1">{formatNumber(model.meko)}</div>
        </div>
        <div className="surface p-3">
          <div className="text-[11px] muted uppercase tracking-wide">Ratio η = N²K</div>
          <div className="mono text-lg mt-1" style={{ color: "var(--blue)" }}>{formatNumber(model.ratio)}×</div>
        </div>
        <div className="surface p-3">
          <div className="text-[11px] muted uppercase tracking-wide">Modelled reduction</div>
          <div className="mono text-lg mt-1" style={{ color: "var(--amber)" }}>{(model.complement * 100).toFixed(4)}%</div>
        </div>
      </div>

      <p className="text-xs muted mt-3 leading-relaxed">
        T_raw = N² · K · T₀; T_Meko = T₀; η = N² · K. At the note&apos;s defaults, N = 12 and K = 10³ give
        η = 144,000. The numbers are model outputs; they are not measured traffic, latency, or cost.
      </p>

      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" className="btn btn-primary" onClick={recordBlock} disabled={busy}>
          {busy ? "Hashing…" : "Record model block"}
        </button>
        <button type="button" className="btn" onClick={verifyChain} disabled={busy || chain.length === 0}>
          Verify chain
        </button>
        <button type="button" className="btn" onClick={downloadManifest} disabled={chain.length === 0}>
          Download manifest
        </button>
        <button type="button" className="btn" onClick={resetChain} disabled={busy || chain.length === 0}>
          Reset chain
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="badge badge-gray">{verification}</span>
        <span className="muted">Local SHA-256 chain; verification recomputes every recorded block.</span>
      </div>

      {error ? <p className="text-xs mt-2" style={{ color: "#ff8a8a" }}>{error}</p> : null}

      <div className="mt-4 space-y-2">
        {chain.length === 0 ? (
          <p className="text-xs muted">
            No blocks yet. Each block records the current N, K, T₀, and the resulting model values, then hashes them
            with the previous block hash.
          </p>
        ) : (
          chain
            .slice(-5)
            .reverse()
            .map((block) => (
              <div key={block.hash} className="text-[11px] border-t pt-2" style={{ borderColor: "var(--line)" }}>
                <div className="flex flex-wrap justify-between gap-2 muted">
                  <span className="mono">block {block.index}</span>
                  <span className="mono">N={block.n} · K={block.k} · T₀={block.t0}</span>
                  <span className="mono">η={formatNumber(block.ratio)}×</span>
                </div>
                <div className="mono break-all mt-0.5" style={{ color: "var(--blue)" }}>{block.hash.slice(0, 32)}…</div>
              </div>
            ))
        )}
      </div>
    </div>
  );
}
