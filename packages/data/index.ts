import { fileURLToPath } from "node:url";

export const POLICIES_PATH = fileURLToPath(new URL("./valoraiplus_policies.md", import.meta.url));
export const SCENARIOS_PATH = fileURLToPath(new URL("./valoraiplus_scenarios.json", import.meta.url));
