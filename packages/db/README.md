# Facturae DB

This package will contain PostgreSQL migrations for Facturae.

Phase 00a only creates the package skeleton. Real schema migrations start in Phase 00b.

Planned structure:

```text
packages/db/
  migrations/
    001_identity.sql
    002_clients_catalog.sql
    ...
```

Phase 00b will add:

- SQL migrations for the ERD v6 tables.
- A repeatable local migration command.
- Sanity checks for constraints, indexes, and `updated_at` triggers.
