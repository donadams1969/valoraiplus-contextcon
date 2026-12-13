# VALORCHAIN — Saint Paul independent trust anchor

## Scope
A mathematically valid signature proves only that a holder of the corresponding private key signed the manifest. It does not authorize the embedded public key. Replacing the entire record and re-signing with another key can pass embedded-key verification.

The new core verifier requires the signature, an independently approved signer pin, a matching Merkle root, and the requested decision ID. Live mode additionally requires matching Meko conversation readback. Snapshot mode can verify offline integrity and signer trust, but cannot verify current Meko context; mock mode is synthetic. Missing or invalid pin fails closed.

## Configuration
From the repository root, on the trusted signing machine with the existing .env and signing seed:
```sh
pnpm exec tsx packages/scripts/src/valoraiplus_print_fingerprint.ts
```
This prints the public-key SHA-256 fingerprint only. Independently authenticate the value and provision it in the verifier's environment, not in the manifest. Use:
- VALOR_TRUSTED_KEY_SHA256 for live
- VALOR_MOCK_TRUSTED_KEY_SHA256 for mock
- VALOR_SNAPSHOT_TRUSTED_KEY_SHA256 for read-only snapshots

Never copy a fingerprint from an untrusted snapshot or upload the signing seed. The snapshot exporter may have used a different authorized signing key, so verify its original signer separately. An existing environment file must be updated explicitly; setup does not silently enroll a key.

## Regression tests
```sh
pnpm exec vitest run tests/valoraiplus_trust.test.ts
pnpm typecheck
pnpm test
```
Tests include a full replacement with a valid signature and consistent Merkle root/digest, wrong/missing pin, tamper, different decision ID, and snapshot versus live behavior.

## Limits
This upgrade leaves the existing manifest serialization and seven-leaf production format unchanged. The isolated tests use one synthetic leaf. A pin does not prove the truth of policy/data, freshness, external timestamping, full display-to-record binding, or a blockchain anchor. Existing historical summary badges/static snapshot pages require independent review before claiming that they all enforce this trust gate. No official competition or production key has been enrolled in this branch.
