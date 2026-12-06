import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";

export const ROOT = resolve(process.cwd());

/** Load .env without adding a runtime dependency. Existing variables win. */
export function loadEnv(root = ROOT): void {
  const path = resolve(root, ".env");
  if (!existsSync(path)) return;
  for (const rawLine of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

/**
 * Create .env from .env.example when missing, fill a fresh signing seed and,
 * on a local install, the Meko client token printed by `meko token`.
 */
export function ensureEnvFile(root = ROOT): { created: boolean; path: string } {
  const path = resolve(root, ".env");
  if (existsSync(path)) return { created: false, path };

  let template = readFileSync(resolve(root, ".env.example"), "utf8");
  template = template.replace(/^VALOR_SIGNING_SEED=.*$/m, `VALOR_SIGNING_SEED=${randomBytes(32).toString("hex")}`);
  template = template.replace(/^DATABASE_URL=.*$/m, "DATABASE_URL=postgresql://valor:valor@localhost:5432/valoraiplus");

  try {
    const token = execFileSync("meko", ["token"], { encoding: "utf8", timeout: 5_000 }).trim();
    if (token) template = template.replace(/^MEKO_API_KEY=.*$/m, `MEKO_API_KEY=${token}`);
  } catch {
    // Meko is not installed on this machine; the judge fills MEKO_API_KEY.
  }

  writeFileSync(path, template, { mode: 0o600 });
  return { created: true, path };
}
