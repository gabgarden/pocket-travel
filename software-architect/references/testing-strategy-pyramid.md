# Testing Strategy: Deterministic Test Pyramid & Near-100% Core Coverage

This guide defines the testing philosophy, pyramid distribution, temporal determinism, and verification standards required for mission-critical software systems.

---

## 1. The Architectural Test Pyramid

```
                / \
               /   \
              / E2E \       <-- Minimal, high-level user smoke journeys
             /-------\
            /  Integ  \     <-- Security authorization matrices, HTTP status codes,
           /  & Security\       persistence mapping validation (~5-10% of tests)
          /---------------\
         /   Application   \  <-- Use case orchestration, input/output validation,
        /     Use Cases     \     mocked repository interfaces (~40-45% of tests)
       /---------------------\
      /     Domain Core       \ <-- Invariants, state machine transitions, algorithmic
     /  (Entities, VOs, Serv)  \    calculations, zero framework dependencies (~45-50%)
    +---------------------------+
```

### 1.1 The Golden Rules of the Test Pyramid
1. **The Base is Fast & Isolated**: Domain and application unit tests must execute in seconds without spinning up application contexts, web servers, or external databases.
2. **Deterministic & Repeatable**: Zero reliance on mutable system clocks, external network APIs, or pre-existing database records.
3. **No Anemic Assertions**: Tests must verify business invariants and actual state transitions, not simple getter/setter plumbing.

---

## 2. Temporal Determinism: Elimination of Time-Dependent Flakiness

A major source of flaky tests in production systems is ambient time (`LocalDate.now()`, `System.currentTimeMillis()`, `Date.now()`).

### 2.1 The Architectural Rule of Ambient Time
> Business entities and use case orchestration must NEVER query system time directly. All time-sensitive operations must receive the reference date or an injectable `Clock` abstraction explicitly.

```java
// Anti-pattern (untestable, non-deterministic)
public boolean isExpired() {
    return LocalDate.now().isAfter(this.expirationDate);
}

// Architectural Standard (100% deterministic)
public boolean isExpired(LocalDate referenceDate) {
    if (referenceDate == null) throw new IllegalArgumentException("Reference date cannot be null");
    return referenceDate.isAfter(this.expirationDate);
}
```

### 2.2 Testing Time Windows
By parameterizing reference time:
- You can effortlessly simulate edge conditions (leap years, midnight transitions, exact expiration thresholds, retroactive dates).
- Tests can run at any time of day, on any CI server, in any time zone, yielding identical results every run.

---

## 3. Test Structure & Naming Conventions

### 3.1 BDD-Style Descriptive Naming
Test method names should clearly articulate the scenario and expected outcome:

```
should[ExpectedOutcome]_When[ConditionOrScenario]
```

Examples:
- `shouldTransitionToFulfilled_WhenAllocatedQuantityEqualsGoal()`
- `shouldThrowConcurrencyException_WhenSubmittedVersionDoesNotMatchCurrent()`
- `shouldRejectCreation_WhenDeadlineIsPriorToReferenceDate()`

### 3.2 The Arrange-Act-Assert (AAA) Pattern
Structure each test method into three distinct, readable blocks:

```java
@Test
void shouldCalculateProportionalCeiling_WhenWindowIsHalfwayElapsed() {
    // Arrange: set up deterministic domain fixtures
    LocalDate start = LocalDate.of(2026, 1, 1);
    LocalDate end = LocalDate.of(2026, 1, 31);
    LocalDate asOfDate = LocalDate.of(2026, 1, 16);
    Goal goal = Goal.of(100);

    // Act: execute domain calculation
    BigDecimal ceiling = goal.calculateProportionalCeiling(start, end, asOfDate);

    // Assert: verify exact algorithmic result
    assertThat(ceiling).isEqualByComparingTo(new BigDecimal("50.00"));
}
```

---

## 4. Testing Across the Layers

### 4.1 Domain Layer Tests
- **Purity**: Zero Spring `@SpringBootTest`, zero database fixtures, zero Mockito needed for entity tests.
- **Scope**:
  - Entity constructors: Assert that invalid arguments throw immediate exceptions.
  - Value Object equality: Assert that identical attributes yield equal objects and equal hash codes.
  - State machine transitions: Assert valid transitions succeed and illegal transitions fail with domain exceptions.
  - Domain algorithms: Matrix checks, calculation precision (e.g., `BigDecimal` operations).

### 4.2 Application Use Case Tests
- **Isolation via Mocking**: The use case is tested in isolation by injecting Mockito mocks of repository port interfaces (`OrderRepositoryInterface`).
- **Verifications**:
  - Verify that the entity is loaded from the repository using the provided ID.
  - Verify the Fail-Fast version check: ensure `ConcurrencyException` is thrown when versions mismatch.
  - Verify that mutated domain state is passed to `repository.save(...)`.
  - Verify that use case returns the expected `Output` record.

### 4.3 Security & HTTP Contract Integration Tests
- **Scope**: Validate HTTP status codes, security filters, role-based authorization, and serialization.
- **Matrix Verification**:
  - `401 Unauthorized` when no token or an invalid token is provided.
  - `403 Forbidden` when the authenticated user lacks the required security role.
  - `403 Forbidden` when a participant attempts to modify a resource owned by another participant (`requireSamePartyOrAdmin`).
  - `200 OK` or `201 Created` when credentials and payload are valid.
  - `409 Conflict` when an optimistic lock failure occurs.

---

## 5. Coverage Goals and Jacoco Configuration

- **Core Coverage Benchmark**: Aim for **>95% branch coverage** and **>98% line coverage** within the `domain` and `application` packages.
- **Coverage Exclusions**: Exclude technical configuration files, generated code, and DTO boilerplate from coverage metrics to keep attention focused on domain logic.
- **Quality over Quantity**: High coverage must come from asserting real business rules and edge cases, not trivial execution of getters.

