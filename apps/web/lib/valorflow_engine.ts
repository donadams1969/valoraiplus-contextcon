/**
 * VALORAIIPLUS // Millennium Research Core
 * Core Eulerian-Lagrangian Simulation & VALORCHAIN-C Cryptographic Verification Engine
 * Written in TypeScript (ES6+) for browser and Node.js runtime environments.
 * Co-authored by Donny Gillson & N.E.W.T. (Revision 2026.6)
 *
 * Hardened integration notes (2026-12):
 * - Fixed a boundary-loop variable shadowing bug in the original listing that
 *   made setBnd() index a number instead of the field array.
 * - Replaced the placeholder enstrophy value with a discrete vorticity sum.
 * - The SHA-256 block now commits to the full u/v/density state, not only to
 *   selected scalar diagnostics. It remains integrity metadata, not a proof.
 */

export interface SimulationState {
  frame: number;
  timestamp: number;
  resolution: number;
  viscosity: number;
  gravity: number;
  kineticEnergy: number;
  enstrophy: number;
  intervalEnclosure: IntervalEnclosure;
  stateHash: string;
  stateDigest: string;
}

export interface IntervalEnclosure {
  min: number;
  max: number;
}

const ZERO_HASH = "0".repeat(64);

export class ValorFlowEngine {
  public N: number;
  public u: Float32Array;
  public v: Float32Array;
  public uPrev: Float32Array;
  public vPrev: Float32Array;
  public dens: Float32Array;
  public densPrev: Float32Array;
  public obstacles: Uint8Array;
  public viscosity: number;
  public gravity: number;
  public dt: number;
  public pressureIterations: number;
  public frameCount: number;
  public lastHash: string;

  constructor(resolution = 128, viscosity = 0.001, gravity = 0.15) {
    this.N = resolution;
    const size = resolution * resolution;
    this.u = new Float32Array(size);
    this.v = new Float32Array(size);
    this.uPrev = new Float32Array(size);
    this.vPrev = new Float32Array(size);
    this.dens = new Float32Array(size);
    this.densPrev = new Float32Array(size);
    this.obstacles = new Uint8Array(size);

    this.viscosity = viscosity;
    this.gravity = gravity;
    this.dt = 0.2;
    this.pressureIterations = 6;
    this.frameCount = 0;
    this.lastHash = ZERO_HASH;

    this.initializeBoundaries();
  }

  private idx(x: number, y: number): number {
    return x + y * this.N;
  }

  /** Clear every field, rebuild the aquarium walls, and reset the hash chain. */
  public initializeBoundaries(): void {
    this.obstacles.fill(0);
    this.dens.fill(0);
    this.densPrev.fill(0);
    this.u.fill(0);
    this.v.fill(0);
    this.uPrev.fill(0);
    this.vPrev.fill(0);
    this.frameCount = 0;
    this.lastHash = ZERO_HASH;

    for (let x = 0; x < this.N; x++) {
      this.obstacles[this.idx(x, 0)] = 1;
      this.obstacles[this.idx(x, this.N - 1)] = 1;
    }
    for (let y = 0; y < this.N; y++) {
      this.obstacles[this.idx(0, y)] = 1;
      this.obstacles[this.idx(this.N - 1, y)] = 1;
    }
  }

  public addDensity(x: number, y: number, amount: number): void {
    const i = Math.round(x);
    const j = Math.round(y);
    if (i > 0 && i < this.N - 1 && j > 0 && j < this.N - 1 && !this.obstacles[this.idx(i, j)]) {
      this.dens[this.idx(i, j)] = (this.dens[this.idx(i, j)] ?? 0) + amount;
    }
  }

  public addVelocity(x: number, y: number, amountX: number, amountY: number): void {
    const i = Math.round(x);
    const j = Math.round(y);
    if (i > 0 && i < this.N - 1 && j > 0 && j < this.N - 1 && !this.obstacles[this.idx(i, j)]) {
      const id = this.idx(i, j);
      this.u[id] = (this.u[id] ?? 0) + amountX;
      this.v[id] = (this.v[id] ?? 0) + amountY;
    }
  }

  /** Set (rather than accumulate) a source velocity, which keeps jets bounded. */
  public setVelocity(x: number, y: number, velocityX: number, velocityY: number): void {
    const i = Math.round(x);
    const j = Math.round(y);
    if (i > 0 && i < this.N - 1 && j > 0 && j < this.N - 1 && !this.obstacles[this.idx(i, j)]) {
      const id = this.idx(i, j);
      this.u[id] = velocityX;
      this.v[id] = velocityY;
    }
  }

  /** Add a solid circular obstacle and clear the fields inside it. */
  public addObstacleCircle(cx: number, cy: number, radius: number): void {
    const r2 = radius * radius;
    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const dx = i - cx;
        const dy = j - cy;
        if (dx * dx + dy * dy <= r2) {
          const id = this.idx(i, j);
          this.obstacles[id] = 1;
          this.u[id] = 0;
          this.v[id] = 0;
          this.dens[id] = 0;
        }
      }
    }
  }

  private setBnd(b: number, field: Float32Array): void {
    for (let i = 1; i < this.N - 1; i++) {
      field[this.idx(i, 0)] = b === 2 ? -(field[this.idx(i, 1)] ?? 0) : field[this.idx(i, 1)] ?? 0;
      field[this.idx(i, this.N - 1)] =
        b === 2 ? -(field[this.idx(i, this.N - 2)] ?? 0) : field[this.idx(i, this.N - 2)] ?? 0;
      field[this.idx(0, i)] = b === 1 ? -(field[this.idx(1, i)] ?? 0) : field[this.idx(1, i)] ?? 0;
      field[this.idx(this.N - 1, i)] =
        b === 1 ? -(field[this.idx(this.N - 2, i)] ?? 0) : field[this.idx(this.N - 2, i)] ?? 0;
    }

    // The original listing reused `x` for both the array and the loop index.
    // Here the field stays `field`, so this loop writes to the array.
    for (let j = 0; j < this.N; j++) {
      for (let i = 0; i < this.N; i++) {
        const id = this.idx(i, j);
        if (this.obstacles[id]) {
          field[id] = 0;
        }
      }
    }
  }

  private diffuse(b: number, field: Float32Array, source: Float32Array, diff: number, dt: number): void {
    const a = dt * diff * this.N * this.N;
    for (let k = 0; k < 6; k++) {
      for (let j = 1; j < this.N - 1; j++) {
        for (let i = 1; i < this.N - 1; i++) {
          const id = this.idx(i, j);
          if (this.obstacles[id]) continue;
          field[id] =
            ((source[id] ?? 0) +
              a *
                ((field[this.idx(i + 1, j)] ?? 0) +
                  (field[this.idx(i - 1, j)] ?? 0) +
                  (field[this.idx(i, j + 1)] ?? 0) +
                  (field[this.idx(i, j - 1)] ?? 0))) /
            (1 + 4 * a);
        }
      }
      this.setBnd(b, field);
    }
  }

  private advect(
    b: number,
    field: Float32Array,
    source: Float32Array,
    velocityX: Float32Array,
    velocityY: Float32Array,
    dt: number,
  ): void {
    const dtx = dt * (this.N - 2);
    const dty = dt * (this.N - 2);
    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const id = this.idx(i, j);
        if (this.obstacles[id]) continue;
        let x = i - dtx * (velocityX[id] ?? 0);
        let y = j - dty * (velocityY[id] ?? 0);
        if (x < 0.5) x = 0.5;
        if (x > this.N - 1.5) x = this.N - 1.5;
        const i0 = Math.floor(x);
        const i1 = i0 + 1;
        if (y < 0.5) y = 0.5;
        if (y > this.N - 1.5) y = this.N - 1.5;
        const j0 = Math.floor(y);
        const j1 = j0 + 1;
        const s1 = x - i0;
        const s0 = 1 - s1;
        const t1 = y - j0;
        const t0 = 1 - t1;
        field[id] =
          s0 *
            (t0 * (source[this.idx(i0, j0)] ?? 0) + t1 * (source[this.idx(i0, j1)] ?? 0)) +
          s1 *
            (t0 * (source[this.idx(i1, j0)] ?? 0) + t1 * (source[this.idx(i1, j1)] ?? 0));
      }
    }
    this.setBnd(b, field);
  }

  private project(
    velocityX: Float32Array,
    velocityY: Float32Array,
    pressure: Float32Array,
    divergence: Float32Array,
  ): void {
    const h = 1 / this.N;
    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const id = this.idx(i, j);
        if (this.obstacles[id]) {
          divergence[id] = 0;
          pressure[id] = 0;
          continue;
        }
        divergence[id] =
          -0.5 *
          h *
          ((velocityX[this.idx(i + 1, j)] ?? 0) -
            (velocityX[this.idx(i - 1, j)] ?? 0) +
            (velocityY[this.idx(i, j + 1)] ?? 0) -
            (velocityY[this.idx(i, j - 1)] ?? 0));
        pressure[id] = 0;
      }
    }
    this.setBnd(0, divergence);
    this.setBnd(0, pressure);

    for (let k = 0; k < this.pressureIterations; k++) {
      for (let j = 1; j < this.N - 1; j++) {
        for (let i = 1; i < this.N - 1; i++) {
          const id = this.idx(i, j);
          if (this.obstacles[id]) continue;
          pressure[id] =
            ((divergence[id] ?? 0) +
              (pressure[this.idx(i + 1, j)] ?? 0) +
              (pressure[this.idx(i - 1, j)] ?? 0) +
              (pressure[this.idx(i, j + 1)] ?? 0) +
              (pressure[this.idx(i, j - 1)] ?? 0)) /
            4;
        }
      }
      this.setBnd(0, pressure);
    }

    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const id = this.idx(i, j);
        if (this.obstacles[id]) continue;
        velocityX[id] =
          (velocityX[id] ?? 0) - (0.5 * ((pressure[this.idx(i + 1, j)] ?? 0) - (pressure[this.idx(i - 1, j)] ?? 0))) / h;
        velocityY[id] =
          (velocityY[id] ?? 0) - (0.5 * ((pressure[this.idx(i, j + 1)] ?? 0) - (pressure[this.idx(i, j - 1)] ?? 0))) / h;
      }
    }
    this.setBnd(1, velocityX);
    this.setBnd(2, velocityY);
  }

  public step(): void {
    this.frameCount++;

    for (let i = 0; i < this.v.length; i++) {
      if (!this.obstacles[i]) {
        this.v[i] = (this.v[i] ?? 0) + this.gravity * 0.02;
      }
    }

    this.diffuse(1, this.uPrev, this.u, this.viscosity, this.dt);
    this.diffuse(2, this.vPrev, this.v, this.viscosity, this.dt);
    this.project(this.uPrev, this.vPrev, this.u, this.v);

    this.advect(1, this.u, this.uPrev, this.uPrev, this.vPrev, this.dt);
    this.advect(2, this.v, this.vPrev, this.uPrev, this.vPrev, this.dt);
    this.project(this.u, this.v, this.uPrev, this.vPrev);

    this.diffuse(0, this.densPrev, this.dens, 0.00001, this.dt);
    this.advect(0, this.dens, this.densPrev, this.u, this.v, this.dt);

    for (let i = 0; i < this.dens.length; i++) {
      this.dens[i] = (this.dens[i] ?? 0) * 0.992;
    }
  }

  /**
   * Kinetic energy and a discrete enstrophy proxy in grid units:
   * omega = 0.5 * (dv/dx - du/dy) computed with central differences, then
   * summed as 0.5 * omega^2 over fluid cells. These are relative diagnostics,
   * not calibrated physical units.
   */
  public computeDiagnostics(): {
    kineticEnergy: number;
    enstrophy: number;
    enclosure: IntervalEnclosure;
  } {
    let ke = 0;
    let ens = 0;
    let minSpeedSq = Infinity;
    let maxSpeedSq = 0;
    for (let j = 1; j < this.N - 1; j++) {
      for (let i = 1; i < this.N - 1; i++) {
        const id = this.idx(i, j);
        if (this.obstacles[id]) continue;
        const ux = this.u[id] ?? 0;
        const vy = this.v[id] ?? 0;
        const speedSq = ux * ux + vy * vy;
        ke += 0.5 * speedSq;
        if (speedSq < minSpeedSq) minSpeedSq = speedSq;
        if (speedSq > maxSpeedSq) maxSpeedSq = speedSq;
        const dvdx = 0.5 * ((this.v[this.idx(i + 1, j)] ?? 0) - (this.v[this.idx(i - 1, j)] ?? 0));
        const dudy = 0.5 * ((this.u[this.idx(i, j + 1)] ?? 0) - (this.u[this.idx(i, j - 1)] ?? 0));
        const omega = dvdx - dudy;
        ens += 0.5 * omega * omega;
      }
    }
    // This is the observed range of computed cell speeds, not a verified
    // floating-point error bound. The original revision's "rigorous" label
    // and fixed 1e-15 padding overstated what the code actually computes.
    const enclosure: IntervalEnclosure = {
      min: Number.isFinite(minSpeedSq) ? minSpeedSq : 0,
      max: maxSpeedSq,
    };
    return { kineticEnergy: ke, enstrophy: ens, enclosure };
  }

  private stateBytes(): Uint8Array<ArrayBuffer> {
    const size = this.N * this.N;
    const header = 16;
    const bytes = new Uint8Array(header + size * 4 * 3);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, this.frameCount, true);
    view.setUint32(4, this.N, true);
    view.setFloat32(8, this.viscosity, true);
    view.setFloat32(12, this.gravity, true);
    bytes.set(new Uint8Array(this.u.buffer, this.u.byteOffset, this.u.byteLength), header);
    bytes.set(new Uint8Array(this.v.buffer, this.v.byteOffset, this.v.byteLength), header + size * 4);
    bytes.set(new Uint8Array(this.dens.buffer, this.dens.byteOffset, this.dens.byteLength), header + size * 8);
    return bytes;
  }

  private async sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      throw new Error("Web Crypto SubtleCrypto is required for the VALORCHAIN-C state hash.");
    }
    const hashBuffer = await subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  /**
   * Commit to the full velocity/density state plus the previous block hash.
   * The returned block is a deterministic function of the simulation state;
   * `timestamp` is wall-clock metadata and is not part of the hash.
   */
  public async generateValorchainBlock(): Promise<SimulationState> {
    const diag = this.computeDiagnostics();
    const stateDigest = await this.sha256Hex(this.stateBytes());
    const payload = JSON.stringify({
      frame: this.frameCount,
      res: this.N,
      viscosity: this.viscosity,
      gravity: this.gravity,
      ke: diag.kineticEnergy.toFixed(6),
      enstrophy: diag.enstrophy.toFixed(6),
      speedRange: [diag.enclosure.min.toFixed(9), diag.enclosure.max.toFixed(9)],
      prevHash: this.lastHash,
      stateDigest,
    });
    const hashHex = await this.sha256Hex(new TextEncoder().encode(payload));
    this.lastHash = hashHex;

    return {
      frame: this.frameCount,
      timestamp: Date.now(),
      resolution: this.N,
      viscosity: this.viscosity,
      gravity: this.gravity,
      kineticEnergy: diag.kineticEnergy,
      enstrophy: diag.enstrophy,
      intervalEnclosure: diag.enclosure,
      stateHash: hashHex,
      stateDigest,
    };
  }
}
