# ADR 0001: One modular monolith, config-driven platforms
Status: accepted
**Context**: 14 business platforms share 80% of their behaviour (catalog, sales, payments, stock, staff, reports).
**Decision**: one Core + 4 engines (food, retail, health, special). A platform is configuration (`shared/platforms`: engine, modules, terminology, defaults), not code. ESLint enforces the dependency direction (core/platform/shared never import engines; features never import another feature's repository).
**Consequences**: a new platform is mostly config; engine bugs affect all platforms of that engine; one deployable to operate.
