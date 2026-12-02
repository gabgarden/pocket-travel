---
name: software-architect
description: >-
  Architectural guidance, refactoring playbooks, and design patterns based on Domain-Driven Design (DDD),
  Clean Architecture, SOLID principles, the Test Pyramid with temporal determinism, and robust DevOps/infrastructure
  standards. Use this skill whenever designing, analyzing, reviewing, or refactoring backend, frontend, or full-stack
  codebases to adhere to enterprise-grade software engineering best practices.
---

# Software Architect Skill: DDD, Clean Architecture & Engineering Excellence

This skill codifies the architectural standards, design patterns, and engineering practices used to build scalable, robust, and highly maintainable software systems. It is domain-agnostic and serves as a blueprint for architecting new applications or refactoring legacy codebases.

---

## 1. The Core Architectural Pillars

```
+---------------------------------------------------------------------------------+
|                               Clean Architecture                                |
|   Dependency Rule: Dependencies point strictly inward toward the pure domain    |
+---------------------------------------------------------------------------------+
|                          Domain-Driven Design (DDD)                             |
|   Ubiquitous Language • Bounded Contexts • Aggregates • Rich Invariants • Ports |
+---------------------------------------------------------------------------------+
|                               SOLID Principles                                  |
|   Single Responsibility Use Cases • Composition Over Inheritance • DIP Adapters |
+---------------------------------------------------------------------------------+
|                        Deterministic Test Pyramid                               |
|   Temporal Determinism • 95%+ Core Branch Coverage • Pure Fast Domain Unit Tests |
+---------------------------------------------------------------------------------+
|                         Production Gateway DevOps                               |
|   Multi-Stage Rootless Builds • Zero-CORS Reverse Proxy • API-Driven Seeding    |
+---------------------------------------------------------------------------------+
```

---

## 2. Quick Reference Documentation

For in-depth explanations, code snippets, and specific technical guidelines, consult the specialized reference manuals:

| Reference Manual | Focus Area |
|---|---|
| [Backend Architecture & DDD](./references/backend-architecture-ddd.md) | Domain purity, 4 layers, aggregates, static factories, command use cases, repository adapters, two-moment OCC, snapshot allocations. |
| [Frontend Architecture](./references/frontend-architecture.md) | "Thin Pages, Fat Hooks", pure functional services, centralized HTTP client, route guards, UI primitives vs domain components. |
| [Testing Strategy & Pyramid](./references/testing-strategy-pyramid.md) | Test pyramid, temporal determinism, eliminating flakiness, AAA structure, BDD naming conventions, coverage goals. |
| [DevOps & Infrastructure](./references/devops-infrastructure.md) | Multi-stage Docker builds, dependency layer caching, Nginx reverse proxy gateway, SPA cache headers, API-driven seeding. |
| [Refactoring Playbook](./references/refactoring-playbook.md) | 8-step migration workflow, diagnostic smells table, and legacy code transformation roadmap. |

### Code Templates
- [Rich Domain Entity Template](./examples/backend-domain-entity-template.java)
- [Single-Responsibility Use Case Template](./examples/backend-usecase-template.java)
- [Repository Adapter Template](./examples/backend-repository-adapter-template.java)
- [Frontend Service, Hook & Page Template](./examples/frontend-hook-service-template.ts)

---

## 3. Rules of Engagement: Architectural Laws

When reviewing, designing, or refactoring systems under this architecture, enforce the following non-negotiable rules:

### Law 1: Absolute Domain Purity
- **Rule**: The `domain` package must have **zero framework dependencies** (no Spring annotations, no JPA/Hibernate annotations, no Jackson/JSON tags, no Mongo document tags).
- **Enforcement**: Domain entities, value objects, and repository port interfaces must compile with vanilla language primitives alone. Persistence concerns belong strictly in `infra/persistence`.

### Law 2: No Anemic Domain Models
- **Rule**: Entities must NOT be passive data bags (`@Data` / public getters and setters).
- **Enforcement**: Private fields, constructors acting as integrity chokepoints, static factory methods (`create()` vs `reconstitute()`), and expressive business mutation methods.

### Law 3: Dependency Inversion via Repository Adapters
- **Rule**: Application and domain layers must never depend on database frameworks.
- **Enforcement**: Domain defines pure repository interfaces (Ports). Infrastructure implements them using **Composition over Inheritance** (Adapter pattern composing the framework repository and a persistence mapper).

### Law 4: Single-Responsibility Use Cases (Command Pattern)
- **Rule**: Do not create monolithic services with dozens of disparate methods.
- **Enforcement**: Each business operation is its own Use Case class with a single `Output execute(Input input)` method. Input and Output are immutable Records/DTOs.

### Law 5: Two-Moment Optimistic Concurrency Control (OCC)
- **Rule**: Systems exposed to concurrent state updates must protect data integrity against lost updates without database-level table locks.
- **Enforcement**:
  1. *Moment 1 (Application)*: Fail-Fast version check in the use case before executing business logic.
  2. *Moment 2 (Persistence)*: Atomic version check on save/update (`@Version`).
  3. Violations trigger `ConcurrencyException` mapped to **HTTP 409 Conflict**.

### Law 6: Temporal Determinism
- **Rule**: Never call `LocalDate.now()` or `System.currentTimeMillis()` inside domain entities or business calculations.
- **Enforcement**: Pass reference dates (`asOfDate`, `currentDate`) or inject a `Clock` abstraction explicitly. This guarantees 100% deterministic tests across all time zones and dates.

### Law 7: Dynamic Snapshot Computation over Contended Counters
- **Rule**: Avoid maintaining shared mutable progress counters directly on parent entity tables.
- **Enforcement**: Compute aggregated progress on read via an in-memory snapshot domain service (e.g., FIFO with proportional ceilings). Appending events remains append-only and contention-free.

### Law 8: Thin Pages, Fat Hooks (Frontend)
- **Rule**: UI page components must contain zero direct HTTP calls, zero complex state transitions, and zero direct business algorithms.
- **Enforcement**: Pages only render UI primitives and consume dedicated custom hooks. Hooks coordinate async state; functional services execute HTTP calls.

### Law 9: Same-Origin Gateway Reverse Proxy
- **Rule**: Production architectures must avoid cross-origin CORS overhead and security pitfalls.
- **Enforcement**: Place an Nginx reverse proxy gateway in front of all services. Route `/api/*` to the backend and `/*` to the static frontend server.

### Law 10: Deterministic API-Driven Seeding
- **Rule**: Never bootstrap development or test environments by injecting raw SQL or Mongo documents directly into the database.
- **Enforcement**: Seed scripts must execute via the system's public REST API endpoints, validating business rules, geocoding, password hashing, and state machines under real-world conditions.

---

## 4. Verification & Refactoring Checklist

When evaluating any feature, pull request, or refactoring task, run through this checklist:

1. [ ] **Package Boundaries**: Is the code organized by feature/aggregate rather than horizontal technical layers?
2. [ ] **Domain Purity**: Are there any framework imports inside `domain/`? (If yes, move to `infra/`).
3. [ ] **Encapsulation**: Are there public setters on domain entities? (If yes, replace with domain methods).
4. [ ] **Factory Semantics**: Are entities instantiated via semantic static factories (`create` vs `reconstitute`)?
5. [ ] **Use Case Granularity**: Is the use case focused on a single business action with pure Input/Output records?
6. [ ] **Concurrency**: Does the mutation endpoint receive and verify the entity version?
7. [ ] **Time Independence**: Are reference dates passed explicitly rather than reading ambient system time?
8. [ ] **Frontend Layers**: Is the page component thin? Is async logic isolated in a custom hook? Are service calls pure functions?
9. [ ] **Test Coverage**: Do domain unit tests cover edge cases and invariants without spinning up a framework container? Is line coverage >98% and branch coverage >95% in domain and application core?
10. [ ] **Docker Efficiency**: Do Dockerfiles use multi-stage builds with dependency layer caching?

