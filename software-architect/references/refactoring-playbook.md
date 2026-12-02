# Refactoring Playbook: Transforming Legacy Codebases into Clean DDD Architecture

This playbook provides a systematic, step-by-step procedure to evaluate, refactor, and migrate legacy or anemic software systems toward the clean, layered Domain-Driven Design standard.

---

## 1. Architectural Diagnostic Checklist

Before refactoring, run this diagnostic on the target codebase to identify architectural smells:

| Architectural Smell | Symptom in Legacy Code | Target Architectural State |
|---|---|---|
| **Anemic Domain Model** | Entities are just bags of getters/setters (`@Data`); all business rules live in giant procedural service classes. | Rich domain entities with private fields, invariant-enforcing constructors, and business mutation methods. |
| **Framework Leakage** | `@Entity`, `@Table`, Spring annotations, or Mongo attributes directly on domain classes. | Domain layer has zero framework imports. Dedicated persistence schemas in infrastructure with mappers. |
| **Monolithic Services** | Single `UserService` or `OrderService` with 30+ methods doing everything. | Single-responsibility Use Case classes implementing `Output execute(Input input)` (Command Pattern). |
| **Direct ORM Repositories** | Domain code directly calls Spring Data / Hibernate methods (`findAll()`, `save()`). | Domain defines repository interfaces (Ports); infrastructure implements via Adapter pattern. |
| **Leaking Domain Entities** | REST controllers accept or return domain entities directly to clients. | Strict DTO boundary at presentation layer with bidirectional mapping. |
| **Non-Deterministic Time** | Direct calls to `LocalDate.now()` or `System.currentTimeMillis()` inside business rules. | Explicit reference date (`asOfDate` or `Clock`) injected into domain methods. |
| **Unprotected Concurrency** | Simultaneous updates overwrite each other silently (Lost Updates). | Two-moment Optimistic Concurrency Control (Fail-Fast version check + DB `@Version` check). |
| **Fat Frontend Pages** | 500-line React/Vue components mixing fetch calls, form state, and rendering. | "Thin Pages, Fat Hooks": Page only renders; custom hook handles async state; functional service handles HTTP. |

---

## 2. The 8-Step Refactoring Workflow

### Step 1: Establish Ubiquitous Language & Context Boundaries
1. Identify the core domain concepts with domain experts. Rename misleading technical terms to authentic domain language.
2. Partition the system into **Bounded Contexts** (e.g., `identity`, `ordering`, `billing`, `catalog`).
3. For cross-cutting types (IDs, monetary values, coordinates), create a **Shared Kernel** package.

### Step 2: Establish the Four Architectural Layers
Reorganize packages to enforce the Dependency Rule:
```
[domain]        <-- Pure business logic, no external dependencies
[application]   <-- Use cases orchestrating data flow
[interfaces]    <-- REST controllers, CLI, or message listeners
[infra]         <-- DB adapters, security filters, third-party clients
```

### Step 3: Evict Frameworks from Domain Entities
1. Remove all `@Entity`, `@Table`, `@Document`, `@Id`, and JSON annotations from domain classes.
2. Move those annotated models to `infra/persistence/` as **Persistence Schemas** (e.g., `OrderSchema.java` or `OrderJpaEntity.java`).
3. Create a **Persistence Mapper** in infrastructure to translate between Domain Entities and Persistence Schemas.

### Step 4: Turn Anemic Entities into Rich Domain Models
1. Delete public setters from domain entities.
2. Create private constructors enforcing non-nullity and business invariants.
3. Introduce Joshua Bloch's Static Factory Methods:
   - `Entity.create(...)` for newly initiated business processes.
   - `Entity.reconstitute(...)` for hydrating entities from the persistence mapper.
4. Replace primitive fields with strongly-typed **Value Objects** (`Money`, `Email`, `DomainId`).

### Step 5: Decouple Repositories via the Adapter Pattern
1. In the `domain` package, define a clean, technology-agnostic interface:
   ```java
   public interface OrderRepositoryInterface {
       Optional<Order> findById(OrderId id);
       Order save(Order order);
       void delete(OrderId id);
   }
   ```
2. In the `infra/persistence` package, create an adapter class implementing this domain interface:
   - Compose (inject) the Spring Data / ORM repository.
   - Inject the persistence mapper.
   - Wrap persistence exceptions into domain-friendly exceptions.

### Step 6: Break Down Monolithic Services into Command Use Cases
1. For each distinct business operation, create an independent Use Case class (e.g., `ApproveOrderUseCase`, `CancelOrderUseCase`).
2. Define pure `Input` and `Output` records for the operation.
3. Inject repository port interfaces via constructor injection.
4. Implement the Fail-Fast OCC version check inside the use case:
   ```java
   if (!entity.getVersion().equals(input.version())) {
       throw new ConcurrencyException("Resource version conflict");
   }
   ```

### Step 7: Refactor Frontend to "Thin Pages, Fat Hooks, Pure Services"
1. **API Client**: Ensure one centralized HTTP client with automatic auth token attachment and error interception.
2. **Services**: Extract API calls into pure functional modules (`service.ts`). Return normalized, typed DTOs.
3. **Hooks**: Extract all screen-level state (`useState`, `useEffect`, async handlers) into a dedicated custom hook (`useOrderDetail.ts`).
4. **Pages**: Reduce page components to clean view templates that consume the hook and render UI primitives.
5. **Route Guards**: Protect authenticated and role-restricted routes declaratively.

### Step 8: Build the Deterministic Test Suite
1. Write 100% pure unit tests for all domain entity invariants and value objects (zero Spring context, instant execution).
2. Write unit tests for use cases with mocked repository interfaces, verifying business orchestration and OCC checks.
3. Parameterize all time-sensitive methods with `currentDate` or `Clock` to eliminate temporal flakiness.
4. Add MockMvc security integration tests to verify the HTTP authorization matrix (`401`, `403`, `200/201`).
5. Measure code coverage with JaCoCo or equivalent tools, targeting >95% branch coverage on domain and application core.

