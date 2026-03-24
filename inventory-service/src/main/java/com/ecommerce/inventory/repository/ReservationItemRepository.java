package com.ecommerce.inventory.repository;

import com.ecommerce.inventory.domain.ReservationItem;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;

import java.util.UUID;

public interface ReservationItemRepository extends ReactiveCrudRepository<ReservationItem, Long> {
    Flux<ReservationItem> findByReservationId(UUID reservationId);
}
