package com.ecommerce.inventory.repository;

import com.ecommerce.inventory.domain.Reservation;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

import java.util.UUID;

public interface ReservationRepository extends ReactiveCrudRepository<Reservation, UUID> {
    Mono<Reservation> findByOrderId(UUID orderId);
}
