import { publicKeyBase64, publicKeyFingerprint, signingKeyFromSeed } from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";

loadEnv();
const seed = process.env.VALOR_SIGNING_SEED;
if (!seed || seed.length < 32) {
  throw new Error("Configure the approved signing seed locally before deriving a public fingerprint.");
}
console.log(publicKeyFingerprint(publicKeyBase64(signingKeyFromSeed(seed))));
