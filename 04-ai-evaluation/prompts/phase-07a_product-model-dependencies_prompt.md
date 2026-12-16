# Prompt used — Phase 07 (execution 01): Product model dependencies

Pasted into Code0 chat by the tester, 2026-12-16 (from `~/Desktop/k/06-product-model-dependencies.md`).
Raw response: `../raw_responses/phase-07a_product-model-dependencies_response_2026-12-16.md`
Execution record: `../../03-testing/manual/dependency_analysis/product_model_execution01.md`
Phase report: `../../08-phase-reports/phase_07_report.md`

```text
Investigate everything connected to the Product model (models/product.ts).

Report with exact paths:
1. The model definition: table name, all fields, and any model options (e.g. paranoid/deletedAt) you can verify
2. Every association involving Product in models/relations.ts (type, target, through-table/alias, line numbers)
3. Backend files that import or use the Product model / ProductModel — file + how it is used there
4. Frontend ProductService endpoints that touch products, and which backend route each one hits

Clearly separate direct code evidence from anything inferred. Read-only, do not edit.
```
