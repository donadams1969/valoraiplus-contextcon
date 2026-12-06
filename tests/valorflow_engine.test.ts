import { describe, expect, it } from "vitest";
import { ValorFlowEngine } from "../apps/web/lib/valorflow_engine";

const HEX_64 = /^[0-9a-f]{64}$/;

function seededEngine(): ValorFlowEngine {
  const engine = new ValorFlowEngine(32, 0.001, 0.15);
  engine.addDensity(16, 8, 2);
  engine.addDensity(12, 14, 1.5);
  engine.addVelocity(16, 8, 0.2, 0.1);
  engine.addVelocity(12, 14, -0.15, 0.05);
  return engine;
}

describe("ValorFlowEngine", () => {
  it("steps without throwing and keeps diagnostics finite", () => {
    const engine = seededEngine();
    for (let i = 0; i < 10; i++) engine.step();
    const diagnostics = engine.computeDiagnostics();
    expect(engine.frameCount).toBe(10);
    expect(Number.isFinite(diagnostics.kineticEnergy)).toBe(true);
    expect(Number.isFinite(diagnostics.enstrophy)).toBe(true);
    expect(diagnostics.kineticEnergy).toBeGreaterThan(0);
    expect(diagnostics.enstrophy).toBeGreaterThan(0);
    expect(diagnostics.enclosure.min).toBeGreaterThanOrEqual(0);
    expect(diagnostics.enclosure.max).toBeGreaterThanOrEqual(diagnostics.enclosure.min);
  });

  it("reports an observed speed-squared range that contains a known cell", () => {
    const engine = new ValorFlowEngine(32);
    engine.addVelocity(16, 16, 0.5, 0);
    const diagnostics = engine.computeDiagnostics();
    expect(diagnostics.enclosure.min).toBe(0);
    expect(diagnostics.enclosure.max).toBeGreaterThanOrEqual(0.25);
  });

  it("keeps the aquarium walls solid and density out of the boundary", () => {
    const engine = seededEngine();
    engine.addDensity(0, 0, 100);
    for (let i = 0; i < 5; i++) engine.step();

    expect(engine.dens[0]).toBe(0);
    for (let x = 0; x < engine.N; x++) {
      expect(engine.dens[x]).toBe(0);
      expect(engine.dens[x + (engine.N - 1) * engine.N]).toBe(0);
    }
    for (let y = 0; y < engine.N; y++) {
      expect(engine.dens[y * engine.N]).toBe(0);
      expect(engine.dens[engine.N - 1 + y * engine.N]).toBe(0);
    }
  });

  it("supports circular obstacles that zero the fields inside", () => {
    const engine = new ValorFlowEngine(32);
    engine.addObstacleCircle(16, 16, 4);
    const id = 16 + 16 * engine.N;
    expect(engine.obstacles[id]).toBe(1);
    expect(engine.u[id]).toBe(0);
    expect(engine.dens[id]).toBe(0);
    expect(engine.obstacles[2 + 2 * engine.N]).toBe(0);
  });

  it("produces deterministic full-state blocks for identical runs", async () => {
    const a = seededEngine();
    const b = seededEngine();
    for (let i = 0; i < 6; i++) {
      a.step();
      b.step();
    }
    const blockA = await a.generateValorchainBlock();
    const blockB = await b.generateValorchainBlock();

    expect(blockA.stateHash).toMatch(HEX_64);
    expect(blockA.stateDigest).toMatch(HEX_64);
    expect(blockA.intervalEnclosure.max).toBeGreaterThanOrEqual(blockA.intervalEnclosure.min);
    expect(blockA.stateHash).toBe(blockB.stateHash);
    expect(blockA.stateDigest).toBe(blockB.stateDigest);
    expect(blockA.stateHash).toBe(a.lastHash);
  });

  it("chains blocks and changes the digest when the state is tampered with", async () => {
    const a = seededEngine();
    const b = seededEngine();
    const firstA = await a.generateValorchainBlock();
    const firstB = await b.generateValorchainBlock();
    expect(firstA.stateHash).toBe(firstB.stateHash);

    const tamperIndex = 16 + 16 * a.N;
    a.dens[tamperIndex] = (a.dens[tamperIndex] ?? 0) + 25;

    const secondA = await a.generateValorchainBlock();
    const secondB = await b.generateValorchainBlock();

    expect(secondA.stateHash).not.toBe(secondB.stateHash);
    expect(secondA.stateDigest).not.toBe(secondB.stateDigest);
    expect(secondA.stateHash).not.toBe(firstA.stateHash);
    expect(secondA.stateHash).toBe(a.lastHash);
  });
});
