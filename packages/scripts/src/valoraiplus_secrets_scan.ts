/**
 * `pnpm secrets:scan` — fail if a credential or a populated secret assignment is
 * committed. .env is intentionally ignored; .env.example must stay empty.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ROOT } from "./valoraiplus_env.js";

const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", "coverage", "output", "data"]);
const TEXT_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".md", ".yml", ".yaml", ".sql", ".example", ".txt", ".html", ".css", ".sh",
]);

const PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "OpenAI-style API key", pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "PEM private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "Populated secret assignment", pattern: /^\s*(?:MEKO_API_KEY|LLM_API_KEY|VALOR_SIGNING_SEED|DATABASE_URL)=[^\s#]+/m },
];

function walk(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory)) {
    if (SKIP_DIRS.has(entry)) continue;
    const path = join(directory, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (TEXT_EXTENSIONS.has(entry.slice(entry.lastIndexOf("."))) || entry === ".env.example") out.push(path);
  }
  return out;
}

function main(): void {
  const findings: Array<{ file: string; line: number; pattern: string; excerpt: string }> = [];
  for (const file of walk(ROOT)) {
    if (file.endsWith(".env")) continue;
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      for (const rule of PATTERNS) {
        if (rule.pattern.test(line)) {
          findings.push({
            file: relative(ROOT, file),
            line: index + 1,
            pattern: rule.name,
            excerpt: line.replace(/(?:sk-|gh[pousr]_)[A-Za-z0-9_-]+/g, "<redacted>").slice(0, 120),
          });
        }
      }
    }
  }

  if (findings.length === 0) {
    console.log(`Secrets scan clean: ${walk(ROOT).length} text files checked, no credential patterns found.`);
    return;
  }
  console.error(`Secrets scan found ${findings.length} issue(s):`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line}  ${finding.pattern}  ${finding.excerpt}`);
  }
  process.exitCode = 1;
}

main();
