package com.example.domain.order;

import com.example.domain.shared.DomainId;
import com.example.domain.shared.Money;

import java.time.LocalDate;
import java.util.Objects;

/**
 * Architectural Template: Rich Domain Aggregate Root
 *
 * Characteristics:
 * 1. Zero framework dependencies (no JPA/Mongo/Spring annotations).
 * 2. Immutable identity (DomainId) and private state.
 * 3. Enforced business invariants in constructor (integrity chokepoint).
 * 4. Joshua Bloch's Static Factory Methods: create() vs reconstitute().
 * 5. Temporal determinism: reference date passed as parameter, never calls LocalDate.now().
 * 6. Explicit state machine transitions via expressive domain methods.
 */
public class Order {

    private final DomainId id;
    private final DomainId customerId;
    private final Money totalAmount;
    private OrderStatus status;
    private final LocalDate createdAt;
    private final Long version;

    // Private constructor: The Integrity Chokepoint
    private Order(
            DomainId id,
            DomainId customerId,
            Money totalAmount,
            OrderStatus status,
            LocalDate createdAt,
            Long version
    ) {
        if (id == null) throw new IllegalArgumentException("Order ID cannot be null");
        if (customerId == null) throw new IllegalArgumentException("Customer ID cannot be null");
        if (totalAmount == null || totalAmount.isNegative()) {
            throw new IllegalArgumentException("Total amount must be non-null and non-negative");
        }
        if (status == null) throw new IllegalArgumentException("Order status cannot be null");
        if (createdAt == null) throw new IllegalArgumentException("Creation date cannot be null");

        this.id = id;
        this.customerId = customerId;
        this.totalAmount = totalAmount;
        this.status = status;
        this.createdAt = createdAt;
        this.version = version;
    }

    // Factory method for creating a brand new business entity
    public static Order create(DomainId customerId, Money totalAmount, LocalDate currentDate) {
        if (currentDate == null) throw new IllegalArgumentException("Current date must be provided");
        return new Order(
                DomainId.generate(),
                customerId,
                totalAmount,
                OrderStatus.PENDING,
                currentDate,
                0L // Initial version for Optimistic Concurrency Control
        );
    }

    // Factory method for reconstituting an existing entity from persistence (bypasses creation validation)
    public static Order reconstitute(
            DomainId id,
            DomainId customerId,
            Money totalAmount,
            OrderStatus status,
            LocalDate createdAt,
            Long version
    ) {
        return new Order(id, customerId, totalAmount, status, createdAt, version);
    }

    // Business Method: Expressive State Machine Transition
    public void confirm(LocalDate confirmationDate) {
        if (confirmationDate == null) throw new IllegalArgumentException("Confirmation date cannot be null");
        if (this.status != OrderStatus.PENDING) {
            throw new IllegalStateException("Only pending orders can be confirmed. Current status: " + this.status);
        }
        if (confirmationDate.isBefore(this.createdAt)) {
            throw new IllegalArgumentException("Confirmation date cannot be prior to creation date");
        }
        this.status = OrderStatus.CONFIRMED;
    }

    public void cancel(String reason) {
        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("Cancellation reason must be specified");
        }
        if (this.status == OrderStatus.DELIVERED) {
            throw new IllegalStateException("Delivered orders cannot be cancelled");
        }
        this.status = OrderStatus.CANCELLED;
    }

    // Getters: Expose read-only state, no public setters
    public DomainId getId() { return id; }
    public DomainId getCustomerId() { return customerId; }
    public Money getTotalAmount() { return totalAmount; }
    public OrderStatus getStatus() { return status; }
    public LocalDate getCreatedAt() { return createdAt; }
    public Long getVersion() { return version; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Order other)) return false;
        return Objects.equals(this.id, other.id);
    }

    @Override
    public int hashCode() {
        return Objects.hash(id);
    }
}

