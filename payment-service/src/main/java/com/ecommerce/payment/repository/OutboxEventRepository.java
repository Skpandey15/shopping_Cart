package com.ecommerce.payment.repository;

import com.ecommerce.payment.domain.OutboxEvent;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;

import java.util.UUID;

public interface OutboxEventRepository extends ReactiveCrudRepository<OutboxEvent, UUID> {
    Flux<OutboxEvent> findByStatusOrderByCreatedAtAsc(String status);
}
