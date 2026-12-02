# Backend Architecture: Domain-Driven Design & Clean Architecture Guide

This guide establishes the backend architectural standard derived from enterprise-grade DDD, Clean Architecture, and SOLID principles. It is domain-agnostic and applicable to any business domain.

---

## 1. Architectural Philosophy: The Dependency Rule & Domain Purity

The core architectural invariant is **The Dependency Rule**:
> Source code dependencies must point solely inward, toward higher-level policies. The domain layer sits at the center and depends on nothing.

```
+-----------------------------------------------------------------+
|  Presentation / REST Layer (Controllers, HTTP DTOs, OpenAPI)    |
+-----------------------------------------------------------------+
                                |
                                v
+-----------------------------------------------------------------+
|  Application Layer (Use Cases, Command Pattern, Input/Output)   |
+-----------------------------------------------------------------+
                                |
                                v
+-----------------------------------------------------------------+
|  Domain Layer (Entities, Aggregates, Value Objects, Ports)     |
+-----------------------------------------------------------------+
                                ^
                                | (implements interfaces / DIP)
+-----------------------------------------------------------------+
|  Infrastructure Layer (Persistence Adapters, Security, External)|
+-----------------------------------------------------------------+
```

### 1.1 Strict Domain Purity
- The **Domain Layer** MUST have **zero dependencies** on external frameworks, databases, or libraries (no Spring annotations, no JPA `@Entity`, no Mongo `@Document`, no Jackson `@JsonProperty`).
- The domain layer is expressed purely in vanilla programming language primitives (POJOs/POCOs, Records, Enums, pure Java/Kotlin/C#).
- Repositories in the domain layer are **pure interfaces** (Ports) specifying domain intent, not database mechanisms.

---

## 2. Package Organization: Package-by-Feature / Aggregate

Rather than organizing the codebase horizontally by technical type (`controllers/`, `services/`, `repositories/`), organize by **Domain Feature / Aggregate Boundary**:

```
com.company.project/
├── domain/
│   ├── shared/                   # Shared Kernel (Value Objects, IDs, Enums)
│   │   ├── DomainId.java
│   │   └── Address.java
│   ├── [aggregate_a]/           # Aggregate Root boundary
│   │   ├── ModelA.java          # Aggregate Root Entity
│   │   ├── ModelARepository.java# Pure Port Interface
│   │   ├── ModelAStatus.java    # Enum / State Machine
│   │   └── ModelAId.java        # Strongly-typed Value Object
│   └── [aggregate_b]/
├── application/
│   └── [feature_a]/
│       ├── CreateModelAUseCase.java
│       ├── UpdateModelAUseCase.java
│       ├── CancelModelAUseCase.java
│       └── dto/                 # Input / Output Records
│           ├── CreateModelAInput.java
│           └── ModelAOutput.java
├── interfaces/
│   └── rest/
│       ├── [feature_a]/
│       │   ├── ModelAController.java
│       │   └── dto/             # HTTP Request / Response DTOs
│       └── advice/
│           └── RestExceptionHandler.java
└── infra/
    ├── persistence/
    │   └── [feature_a]/
    │       ├── ModelASchema.java        # ORM/ODM Document or Entity
    │       ├── ModelASpringDataRepo.java# Framework-specific repository
    │       └── ModelARepositoryImpl.java# Adapter implementing domain Port
    ├── security/
    └── external/
```

---

## 3. Tactical Domain Design Patterns

### 3.1 Entities and Aggregate Roots
- **Identity**: Every entity is identified by an immutable `DomainId` value object, not a raw primitive or database sequence.
- **Invariants Enforcement**: The entity's constructor and mutation methods act as the **chokepoint of integrity**. It is impossible to construct or mutate an entity into an invalid business state (`IllegalArgumentException` or domain exception thrown immediately).
- **Encapsulation**: No public setters. State transitions occur through expressive, domain-language methods (`model.approve()`, `model.cancel()`, `model.assignTo(...)`).
- **Low Coupling between Aggregates**:
  - Aggregates reference other aggregates exclusively by their `DomainId`, NEVER by direct object graph references.
  - An aggregate root NEVER loads or holds collections of other aggregates in memory. Operations involving sibling aggregates pass them transiently as method arguments (e.g., `aggregateA.evaluateAgainst(aggregateB)`).

### 3.2 Static Factory Methods: Creation vs Reconstitution
Adopt Joshua Bloch's pattern (Effective Java Item 1) to distinguish new business creation from persistence loading:

```java
public class Order {
    private final OrderId id;
    private final CustomerId customerId;
    private OrderStatus status;
    private final Long version;

    // Private constructor enforcing invariants
    private Order(OrderId id, CustomerId customerId, OrderStatus status, Long version) {
        if (id == null) throw new IllegalArgumentException("Order ID cannot be null");
        if (customerId == null) throw new IllegalArgumentException("Customer ID cannot be null");
        this.id = id;
        this.customerId = customerId;
        this.status = status;
        this.version = version;
    }

    // Factory method for creating a NEW domain entity (generates ID, initializes status, version 0)
    public static Order create(CustomerId customerId) {
        return new Order(OrderId.generate(), customerId, OrderStatus.DRAFT, 0L);
    }

    // Factory method for RECONSTITUTING from database (bypasses creation business rules)
    public static Order reconstitute(OrderId id, CustomerId customerId, OrderStatus status, Long version) {
        return new Order(id, customerId, status, version);
    }
}
```

### 3.3 Value Objects
- Immutable objects defined entirely by their attributes, with no identity.
- Use language-native immutable structures (such as Java `record`, Kotlin `data class`, or C# `record`).
- Validate invariants at initialization. Two value objects with identical attributes are structurally equal.

### 3.4 The Party-Role Archetype Pattern
When modeling actors in an ecosystem (people, companies, hospitals, vendors, agents):
- Separate the intrinsic entity (**Party**: `Person` or `Organization`) from the transient roles it plays in the system (**PartyRole**: `Customer`, `Vendor`, `Inspector`).
- A single `Party` can acquire multiple roles over its lifecycle without modifying the fundamental identity of the participant.
- Express role specialization with generic type constraints:
  ```java
  public abstract class PartyRole<T extends Party> {
      private final T party;
      protected PartyRole(T party) {
          if (party == null) throw new IllegalArgumentException("Party cannot be null");
          this.party = party;
      }
      public T getParty() { return party; }
  }
  ```

### 3.5 Domain Services
- Used when a business operation does not naturally belong to a single entity or involves coordinating multiple aggregates.
- Stateless and pure. Named with active domain verbs (`AllocationService`, `CompatibilityService`).
- Repositories are NOT injected into domain services unless strictly necessary as a read-only query port; prefer passing collections into domain services from the application use case.

---

## 4. Application Layer: The Command Use Case Pattern

### 4.1 Single-Operation Use Cases
Avoid giant, bloated service classes (`OrderService` with 30 methods). Instead, create **one class per business operation** adhering to the Single Responsibility Principle:

```java
@Service
@Transactional
public class CancelOrderUseCase {
    private final OrderRepositoryInterface orderRepository;
    private final EventPublisherPort eventPublisher;

    public CancelOrderUseCase(OrderRepositoryInterface orderRepository, EventPublisherPort eventPublisher) {
        this.orderRepository = orderRepository;
        this.eventPublisher = eventPublisher;
    }

    public CancelOrderOutput execute(CancelOrderInput input) {
        // 1. Fetch from repository
        Order order = orderRepository.findById(new OrderId(input.orderId()))
            .orElseThrow(() -> new NotFoundException("Order not found"));

        // 2. Application-level Fail-Fast Concurrency check
        if (!order.getVersion().equals(input.version())) {
            throw new ConcurrencyException("Resource was modified by another transaction");
        }

        // 3. Delegate to Domain Model for business rule execution
        order.cancel(input.reason());

        // 4. Persist
        Order saved = orderRepository.save(order);

        // 5. Return Output DTO
        return CancelOrderOutput.from(saved);
    }
}
```

### 4.2 Use Case Input and Output Records
- `Input` and `Output` objects are pure Records/DTOs.
- They completely decouple the application layer from HTTP request bodies or database entities.
- Domain entities MUST NEVER leak directly into presentation controllers; use cases always return `Output` records or DTOs.

### 4.3 Temporal Determinism in Use Cases
Never invoke `LocalDate.now()` or `Instant.now()` deep inside domain entities or business logic. 
- Pass `LocalDate currentDate` or `Clock` as an explicit parameter into use cases and domain methods.
- **Benefit**: Ensures 100% deterministic unit testing without mocking system clocks or suffering flaky time-zone edge cases.

---

## 5. Infrastructure Layer: The Repository Adapter Pattern

Domain repositories must be isolated from the persistence framework using the **Adapter Pattern** (Composition over Inheritance).

```
[Domain Layer]
  OrderRepositoryInterface (Pure Interface)
         ^
         | implements
[Infra Layer]
  OrderRepositoryImpl (Adapter)
         | comports (has-a)
         +---> OrderSpringDataMongoRepository (Framework Interface)
         +---> OrderPersistenceMapper (Entity <-> Schema Mapper)
```

```java
@Component
public class OrderRepositoryImpl implements OrderRepositoryInterface {
    private final OrderSpringDataRepository springDataRepository;
    private final OrderPersistenceMapper mapper;

    public OrderRepositoryImpl(OrderSpringDataRepository springDataRepository, OrderPersistenceMapper mapper) {
        this.springDataRepository = springDataRepository;
        this.mapper = mapper;
    }

    @Override
    public Optional<Order> findById(OrderId id) {
        return springDataRepository.findById(id.value())
            .map(mapper::toDomain);
    }

    @Override
    public Order save(Order domainOrder) {
        OrderSchema schema = mapper.toSchema(domainOrder);
        try {
            OrderSchema saved = springDataRepository.save(schema);
            return mapper.toDomain(saved);
        } catch (OptimisticLockingFailureException e) {
            throw new ConcurrencyException("Optimistic locking conflict on save", e);
        }
    }
}
```

### 5.1 Two-Level Mapping Architecture
Maintain two strict, unidirectional mapping layers:
1. **Presentation / Application Boundary**: HTTP Request DTO $\leftrightarrow$ Use Case Input/Output Record.
2. **Domain / Infrastructure Boundary**: Domain Entity $\leftrightarrow$ Database Persistence Schema/Document.

This shields the domain model from both API contract changes and database migrations.

---

## 6. Concurrency Control: Two-Moment Defense in Depth

For stateless RESTful systems operating under high concurrency, implement **Two-Moment Optimistic Concurrency Control (OCC)**:

1. **Moment 1: Application-Level Fail-Fast Check**:
   - The client provides the entity's `version` in the request payload or query parameter.
   - Upon loading the entity, the use case immediately verifies:
     `if (!entity.getVersion().equals(requestedVersion)) throw new ConcurrencyException();`
   - Aborts early before expensive domain operations or external calls execute.
2. **Moment 2: Persistence-Level Atomic Check**:
   - Persistence schema includes a `@Version` field or conditional update query (`WHERE id = :id AND version = :version`).
   - If another process committed a write in the interim, the database rejects the write (`OptimisticLockingFailureException`).
3. **HTTP Mapping**:
   - Centralized exception handler catches `ConcurrencyException` and responds with **HTTP 409 Conflict**, instructing the client to reload current state and retry.

---

## 7. Dynamic Snapshot Aggregation Pattern (No Contended Counters)

When multiple transactions allocate from or contribute to a shared resource or goal:
- **Anti-pattern**: Maintaining a shared mutable counter directly on the parent record (leads to severe database lock contention, race conditions, or stale counter states).
- **Architectural Solution**: Treat fulfilled amounts as an **in-memory snapshot computed dynamically on read**:
  - The aggregate stores only its invariant configuration (e.g., target goal amount, date window).
  - Related event/activity records are queried within the active window.
  - A domain service executes a deterministic allocation algorithm (e.g., FIFO with proportional time window ceiling) in memory to produce a transient `SnapshotDTO`.
  - Writing an event only appends the event. Zero contention on parent counters.

