# Saint Paul signer enrollment and rotation

1. On a controlled signing host, independently derive the fingerprint of the approved Ed25519 public key. Do not extract a trust pin from an unverified manifest.
2. Authenticate the fingerprint with the owner through a second trusted channel. Record approval and date; publish only the public fingerprint, never the seed.
3. Configure `VALOR_TRUSTED_KEY_SHA256` on the live verifier and independently configure the snapshot and mock pins where needed. The checked-in trust-root.json is an enrollment record template, not a runtime trust source.
4. On rotation, stop old signing, provision the new signer separately, and replace the pin only after explicit approval. Test valid, substituted, missing and malformed-key cases.
5. Existing records signed by a previous key will fail the new single-pin policy. Preserve their original evidence and independently archived old pin for historical verification; do not silently re-sign historical records. The demo does not implement a multi-key revocation registry.
6. If compromise is suspected, disable the affected signer and remove its pin immediately. Investigate past records; a pin does not prove freshness, signer identity, completeness, or factual correctness.

An attacker controlling both verifier configuration and evidence can defeat this local trust boundary. Use separate authenticated publication or protected configuration, least privilege and review.
