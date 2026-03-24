package com.ecommerce.payment.repository;

import com.ecommerce.payment.domain.PaymentTransaction;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

import java.util.UUID;

public interface PaymentRepository extends ReactiveCrudRepository<PaymentTransaction, UUID> {
    Mono<PaymentTransaction> findByOrderId(UUID orderId);
}
