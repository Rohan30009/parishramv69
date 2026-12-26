# Persistence safety constraints

No storage keys or schemas changed in Batch 002. Preserve `SukaphaStore` as the sole browser storage adapter. Existing backups accept only allowlisted keys, validate JSON values and attempt rollback if a restore write fails. Future adapters must preserve this behavior, including diagnostic dynamic keys and subject-registry recall keys. Before changing storage, capture representative browser snapshots and test repeated migration, malformed state, interrupted migration, rollback, and historical attempt access. These runtime cases are NOT VERIFIED yet.
