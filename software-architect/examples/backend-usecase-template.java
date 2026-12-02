package com.example.application.order;

import com.example.domain.order.Order;
import com.example.domain.order.OrderRepositoryInterface;
import com.example.domain.shared.DomainId;
import com.example.application.common.exception.ConcurrencyException;
import com.example.application.common.exception.NotFoundException;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Architectural Template: Single-Responsibility Use Case (Command Pattern)
 *
 * Characteristics:
 * 1. Single Responsibility: Exactly one business operation per class.
 * 2. Immutable Input and Output Java Records.
 * 3. Constructor injection of pure domain repository interfaces (Dependency Inversion).
 * 4. Two-Moment Concurrency Defense: Application-level Fail-Fast version check.
 * 5. Temporal determinism: Injects or receives reference date, no hidden system clock calls.
 */
@Service
@Transactional
public class ConfirmOrderUseCase {

    private final OrderRepositoryInterface orderRepository;

    public ConfirmOrderUseCase(OrderRepositoryInterface orderRepository) {
        this.orderRepository = orderRepository;
    }

    public ConfirmOrderOutput execute(ConfirmOrderInput input) {
        // 1. Load domain aggregate through the domain repository port
        DomainId orderId = new DomainId(input.orderId());
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new NotFoundException("Order not found with id: " + input.orderId()));

        // 2. Application-Level Fail-Fast OCC Concurrency Check
        if (!order.getVersion().equals(input.expectedVersion())) {
            throw new ConcurrencyException(
                    String.format("Concurrency conflict for order %s. Client version: %d, Server version: %d",
                            input.orderId(), input.expectedVersion(), order.getVersion())
            );
        }

        // 3. Delegate to Domain Aggregate for business rule execution
        order.confirm(input.currentDate());

        // 4. Persist updated aggregate
        Order savedOrder = orderRepository.save(order);

        // 5. Transform domain model to decoupled Output Record
        return ConfirmOrderOutput.from(savedOrder);
    }

    // Input Command Record
    public record ConfirmOrderInput(
            String orderId,
            Long expectedVersion,
            LocalDate currentDate
    ) {}

    // Output Result Record
    public record ConfirmOrderOutput(
            String orderId,
            String customerId,
            String status,
            Long version
    ) {
        public static ConfirmOrderOutput from(Order order) {
            return new ConfirmOrderOutput(
                    order.getId().value(),
                    order.getCustomerId().value(),
                    order.getStatus().name(),
                    order.getVersion()
            );
        }
    }
}

