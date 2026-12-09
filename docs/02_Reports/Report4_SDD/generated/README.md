# Generated design evidence

Regenerate from the repository root:

```powershell
python docs/02_Reports/Report4_SDD/generated/generate_inventory.py
```

- `source-inventory.json` records source class names, public implementation methods, mapped JPA tables, controller route declarations, locked frontend versions, migration names and individual source hashes.
- `package-structure.txt` contains generated directory views for each codebase and backend module subdirectories.
- `migration-chain.sql` preserves the ordered V1–V29 migration sources, including later alterations and required reference-data statements. It is source evidence, not a flattened live schema or a script to execute manually. Apply migrations through the application's Flyway process.

The inventory was generated on 9 December 2026 from the current working tree. Its commit field identifies the checkout; file hashes distinguish subsequent local source changes. It is not an immutable release tag, deployment verification or executed-test result. Route extraction lists mapping annotations and may contain overloads; it is not a replacement for Springdoc's runtime OpenAPI document at `/v3/api-docs`.

The current source maps 46 JPA entities. V1's four legacy tables remain in the migration history and are not mapped by those entities. PostgreSQL's `flyway_schema_history` is an additional deployment-management table. No running database was inspected by this generator. The SDD must distinguish source schema evidence from a live-schema reconciliation.

Keep credentials, model weights, environment-file contents and customer data out of these exports. This generator does not read them, launch services, connect to a database or modify application code.

V29 adds a partial index on revenue-recognition subscription events; it introduces no new mapped entity.
