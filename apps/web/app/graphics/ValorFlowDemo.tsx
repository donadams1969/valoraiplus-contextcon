"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { ValorFlowEngine, type SimulationState } from "@/lib/valorflow_engine";

type Mode = "waterfall" | "aquarium" | "cylinders";

const N = 96;
const STEP_MS = 1000 / 30;
const BLOCK_FRAMES = 90;
const ZERO_HASH = "0".repeat(64);

const MODES: { id: Mode; label: string }[] = [
  { id: "waterfall", label: "Waterfall" },
  { id: "aquarium", label: "Aquarium" },
  { id: "cylinders", label: "Cylinders" },
];

interface Stats {
  frame: number;
  kineticEnergy: number;
  enstrophy: number;
  enclosureMin: number;
  enclosureMax: number;
  lastHash: string;
}

function configureScene(engine: ValorFlowEngine, mode: Mode): void {
  engine.initializeBoundaries();
  if (mode === "cylinders") {
    engine.addObstacleCircle(engine.N * 0.36, engine.N * 0.52, engine.N * 0.07);
    engine.addObstacleCircle(engine.N * 0.64, engine.N * 0.44, engine.N * 0.055);
  }
  if (mode === "aquarium") {
    engine.addDensity(engine.N * 0.33, engine.N * 0.4, 3);
    engine.addDensity(engine.N * 0.62, engine.N * 0.55, 2.5);
    engine.addVelocity(engine.N * 0.33, engine.N * 0.4, 0.25, 0.1);
  }
}

function applySource(engine: ValorFlowEngine, mode: Mode): void {
  if (mode === "waterfall") {
    const x = engine.N / 2 + Math.sin(engine.frameCount * 0.045) * engine.N * 0.08;
    engine.addDensity(x, 4, 1.2);
    engine.setVelocity(x, 4, 0, 0.35);
  }
  if (mode === "cylinders") {
    engine.addDensity(3, engine.N / 2, 1.3);
    engine.setVelocity(3, engine.N / 2, 0.5, 0);
  }
}

export default function ValorFlowDemo() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ValorFlowEngine | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const runningRef = useRef(true);
  const modeRef = useRef<Mode>("waterfall");
  const hashingRef = useRef(false);
  const lastBlockRef = useRef(0);
  const firstModeRef = useRef(true);

  const [running, setRunning] = useState(true);
  const [mode, setMode] = useState<Mode>("waterfall");
  const [viscosity, setViscosity] = useState(0.001);
  const [gravity, setGravity] = useState(0.15);
  const [pressureIterations, setPressureIterations] = useState(6);
  const [stats, setStats] = useState<Stats>({
    frame: 0,
    kineticEnergy: 0,
    enstrophy: 0,
    enclosureMin: 0,
    enclosureMax: 0,
    lastHash: ZERO_HASH,
  });
  const [chain, setChain] = useState<SimulationState[]>([]);
  const [error, setError] = useState<string | null>(null);

  const resetScene = useCallback((nextMode: Mode) => {
    const engine = engineRef.current;
    if (!engine) return;
    configureScene(engine, nextMode);
    lastBlockRef.current = 0;
    setChain([]);
    setError(null);
    const diag = engine.computeDiagnostics();
    setStats({
      frame: 0,
      kineticEnergy: diag.kineticEnergy,
      enstrophy: diag.enstrophy,
      enclosureMin: diag.enclosure.min,
      enclosureMax: diag.enclosure.max,
      lastHash: ZERO_HASH,
    });
    drawRef.current();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const engine = new ValorFlowEngine(N, viscosity, gravity);
    engine.pressureIterations = pressureIterations;
    engineRef.current = engine;
    configureScene(engine, modeRef.current);

    const image = ctx.createImageData(N, N);
    const draw = () => {
      const data = image.data;
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const id = i + j * N;
          const p = id * 4;
          if (engine.obstacles[id]) {
            data[p] = 74;
            data[p + 1] = 86;
            data[p + 2] = 108;
            data[p + 3] = 255;
            continue;
          }
          const dye = Math.min(1, (engine.dens[id] ?? 0) * 0.75);
          const speed = Math.hypot(engine.u[id] ?? 0, engine.v[id] ?? 0);
          const flow = Math.min(1, speed * 2.2);
          data[p] = Math.min(255, 6 + dye * 55 + flow * 120);
          data[p + 1] = Math.min(255, 16 + dye * 185 + flow * 35);
          data[p + 2] = Math.min(255, 31 + dye * 190);
          data[p + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    drawRef.current = draw;
    draw();

    let raf = 0;
    let disposed = false;
    let lastTime = performance.now();
    let accumulator = 0;
    let lastStatsTime = 0;

    const updateStats = (now: number) => {
      if (now - lastStatsTime < 250) return;
      lastStatsTime = now;
      const diag = engine.computeDiagnostics();
      setStats({
        frame: engine.frameCount,
        kineticEnergy: diag.kineticEnergy,
        enstrophy: diag.enstrophy,
        enclosureMin: diag.enclosure.min,
        enclosureMax: diag.enclosure.max,
        lastHash: engine.lastHash,
      });
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const elapsed = Math.min(100, now - lastTime);
      lastTime = now;
      if (!runningRef.current) return;

      accumulator += elapsed;
      let steps = 0;
      while (accumulator >= STEP_MS && steps < 2) {
        applySource(engine, modeRef.current);
        engine.step();
        accumulator -= STEP_MS;
        steps++;
      }
      if (steps === 0) return;

      draw();
      updateStats(now);

      const blockIndex = Math.floor(engine.frameCount / BLOCK_FRAMES);
      if (blockIndex > lastBlockRef.current && !hashingRef.current) {
        lastBlockRef.current = blockIndex;
        hashingRef.current = true;
        engine
          .generateValorchainBlock()
          .then((block) => {
            if (disposed) return;
            setChain((previous) => [...previous.slice(-5), block]);
            setStats((previous) => ({ ...previous, lastHash: block.stateHash }));
          })
          .catch((reason: unknown) => {
            if (disposed) return;
            setError(reason instanceof Error ? reason.message : "The state hash could not be computed.");
          })
          .finally(() => {
            hashingRef.current = false;
          });
      }
    };

    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      engineRef.current = null;
    };
    // The engine is created once; controls mutate it through refs/handlers.
  }, []);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    modeRef.current = mode;
    if (firstModeRef.current) {
      firstModeRef.current = false;
      return;
    }
    resetScene(mode);
  }, [mode, resetScene]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.viscosity = viscosity;
  }, [viscosity]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.gravity = gravity;
  }, [gravity]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.pressureIterations = pressureIterations;
  }, [pressureIterations]);

  const pointerRef = useRef<{ down: boolean; x: number; y: number }>({ down: false, x: 0, y: 0 });

  const cellFromEvent = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * N,
      y: ((event.clientY - rect.top) / rect.height) * N,
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const cell = cellFromEvent(event);
    pointerRef.current = { down: true, ...cell };
    engine.addDensity(cell.x, cell.y, 1.6);
    drawRef.current();
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || !pointerRef.current.down) return;
    const cell = cellFromEvent(event);
    const dx = cell.x - pointerRef.current.x;
    const dy = cell.y - pointerRef.current.y;
    engine.addDensity(cell.x, cell.y, 0.9);
    engine.addVelocity(cell.x, cell.y, dx * 0.06, dy * 0.06);
    pointerRef.current = { down: true, ...cell };
  };

  const endPointer = () => {
    pointerRef.current.down = false;
  };

  const downloadChain = () => {
    if (chain.length === 0) return;
    const payload = {
      engine: "ValorFlowEngine",
      revision: "2026.6",
      resolution: N,
      note: "VALORCHAIN-C blocks commit to the full u/v/density state. Integrity metadata only; not a proof of correctness.",
      blocks: chain,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "valorflow_chain.json";
    anchor.click();
    // Give the browser a moment to start the download before releasing the blob.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const shownHash = stats.lastHash === ZERO_HASH ? "waiting for frame 90…" : stats.lastHash;

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-4 mt-5">
      <div>
        <canvas
          ref={canvasRef}
          aria-label="Interactive ValorFlow simulation. Drag on the canvas to add dye and velocity."
          className="w-full rounded-xl border"
          style={{ aspectRatio: "1", background: "#06101f", touchAction: "none", borderColor: "var(--line)" }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
        />
        <div className="flex flex-wrap gap-2 mt-3">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="btn"
              style={mode === item.id ? { borderColor: "var(--blue)", color: "var(--ink)" } : undefined}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button type="button" className="btn" onClick={() => setRunning((value) => !value)}>
            {running ? "Pause" : "Run"}
          </button>
          <button type="button" className="btn" onClick={() => resetScene(mode)}>
            Reset
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 mt-4">
          <label className="text-xs muted">
            Viscosity <span className="mono" style={{ color: "var(--ink)" }}>{viscosity.toFixed(4)}</span>
            <input
              type="range"
              min={0.0001}
              max={0.01}
              step={0.0001}
              value={viscosity}
              onChange={(event) => setViscosity(Number(event.target.value))}
              className="w-full mt-1"
              style={{ accentColor: "var(--blue)" }}
            />
          </label>
          <label className="text-xs muted">
            Gravity <span className="mono" style={{ color: "var(--ink)" }}>{gravity.toFixed(2)}</span>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.01}
              value={gravity}
              onChange={(event) => setGravity(Number(event.target.value))}
              className="w-full mt-1"
              style={{ accentColor: "var(--blue)" }}
            />
          </label>
          <label className="text-xs muted">
            Pressure iterations <span className="mono" style={{ color: "var(--ink)" }}>{pressureIterations}</span>
            <input
              type="range"
              min={2}
              max={20}
              step={1}
              value={pressureIterations}
              onChange={(event) => setPressureIterations(Number(event.target.value))}
              className="w-full mt-1"
              style={{ accentColor: "var(--blue)" }}
            />
          </label>
        </div>
      </div>

      <aside className="surface p-4">
        <div className="kicker">Live diagnostics</div>
        <div className="grid grid-cols-2 gap-3 mt-2 text-sm">
          <div>
            <div className="text-xs muted">Frame</div>
            <div className="mono">{stats.frame}</div>
          </div>
          <div>
            <div className="text-xs muted">Kinetic energy</div>
            <div className="mono">{stats.kineticEnergy.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-xs muted">Enstrophy proxy</div>
            <div className="mono">
              {stats.enstrophy < 0.01 ? stats.enstrophy.toExponential(2) : stats.enstrophy.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs muted">Blocks</div>
            <div className="mono">{chain.length}</div>
          </div>
        </div>
        <div className="mt-3 text-xs muted">
          Observed speed² range{" "}
          <span className="mono" style={{ color: "var(--ink)" }}>
            {stats.enclosureMin.toExponential(2)} – {stats.enclosureMax.toExponential(2)}
          </span>
        </div>

        <div className="kicker mt-4">Latest VALORCHAIN-C block</div>
        <div className="mono text-[11px] break-all mt-1" style={{ color: "var(--amber)" }}>{shownHash}</div>

        {error ? <p className="text-xs mt-2" style={{ color: "#ff8a8a" }}>{error}</p> : null}

        <div className="kicker mt-4">Recent blocks</div>
        <div className="mt-2 space-y-2">
          {chain.length === 0 ? (
            <p className="text-xs muted">A block is committed every 90 frames. Each one hashes the full velocity and dye state.</p>
          ) : (
            chain
              .slice()
              .reverse()
              .map((block) => (
                <div key={block.stateHash} className="text-[11px] border-t pt-2" style={{ borderColor: "var(--line)" }}>
                  <div className="flex justify-between muted">
                    <span>frame {block.frame}</span>
                    <span>KE {block.kineticEnergy.toFixed(2)}</span>
                  </div>
                  <div className="mono break-all mt-0.5" style={{ color: "var(--blue)" }}>{block.stateHash.slice(0, 24)}…</div>
                </div>
              ))
          )}
        </div>

        <button type="button" className="btn w-full mt-4" onClick={downloadChain} disabled={chain.length === 0}>
          Download chain JSON
        </button>
        <p className="text-[11px] muted mt-2 leading-relaxed">
          Hashing is integrity metadata, not a correctness proof. The wall treatment and finite pressure solve are
          approximate.
        </p>
      </aside>
    </div>
  );
}
