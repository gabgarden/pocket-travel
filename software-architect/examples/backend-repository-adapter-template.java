package com.example.infra.persistence.order;

import com.example.domain.order.Order;
import com.example.domain.order.OrderRepositoryInterface;
import com.example.domain.shared.DomainId;
import com.example.application.common.exception.ConcurrencyException;

import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * Architectural Template: Repository Adapter Pattern (Composition over Inheritance)
 *
 * Characteristics:
 * 1. Implements pure Domain repository interface (Port).
 * 2. Composes (injects) framework-specific repository (e.g., Spring Data Mongo or JPA).
 * 3. Uses dedicated persistence mapper to translate between Domain Entity and Schema.
 * 4. Catches framework optimistic lock exceptions and translates to application ConcurrencyException.
 */
@Repository
public class OrderRepositoryImpl implements OrderRepositoryInterface {

    private final OrderSpringDataRepository springDataRepository;
    private final OrderPersistenceMapper mapper;

    public OrderRepositoryImpl(
            OrderSpringDataRepository springDataRepository,
            OrderPersistenceMapper mapper
    ) {
        this.springDataRepository = springDataRepository;
        this.mapper = mapper;
    }

    @Override
    public Optional<Order> findById(DomainId id) {
        return springDataRepository.findById(id.value())
                .map(mapper::toDomain);
    }

    @Override
    public Order save(Order domainOrder) {
        OrderSchema schema = mapper.toSchema(domainOrder);
        try {
            OrderSchema savedSchema = springDataRepository.save(schema);
            return mapper.toDomain(savedSchema);
        } catch (OptimisticLockingFailureException e) {
            // Moment 2: Persistence-level concurrency conflict trapped and normalized
            throw new ConcurrencyException("Optimistic concurrency conflict while saving order: " + domainOrder.getId().value(), e);
        }
    }

    @Override
    public void delete(DomainId id) {
        springDataRepository.deleteById(id.value());
    }
}

