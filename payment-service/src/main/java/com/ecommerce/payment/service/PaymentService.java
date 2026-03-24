package com.ecommerce.payment.service;

import com.ecommerce.payment.domain.*;
import com.ecommerce.payment.repository.OutboxEventRepository;
import com.ecommerce.payment.repository.PaymentRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentService {

    private final PaymentRepository paymentRepo;
    private final OutboxEventRepository outboxRepo;
    private final ObjectMapper objectMapper;

    @Value("${kafka.topics.payment-completed}") private String topicCompleted;
    @Value("${kafka.topics.payment-failed}")     private String topicFailed;

    /**
     * Processes payment for an order.
     *
     * Failure conditions (deterministic, for testing):
     *   - customerId == "FAIL_PAYMENT"
     *   - totalAmount > 1000
     */
    @Transactional
    public Mono<Void> processPayment(UUID orderId, UUID reservationId,
                                     String customerId, BigDecimal totalAmount) {

        // Idempotency guard
        return paymentRepo.findByOrderId(orderId)
                .flatMap(existing -> {
                    log.warn("[PaymentService] processPayment idempotent no-op for order {}", orderId);
                    return Mono.<Void>empty();
                })
                .switchIfEmpty(Mono.defer(() -> doProcessPayment(orderId, reservationId, customerId, totalAmount)));
    }

    private Mono<Void> doProcessPayment(UUID orderId, UUID reservationId,
                                         String customerId, BigDecimal totalAmount) {
        boolean shouldFail = "FAIL_PAYMENT".equals(customerId)
                || totalAmount.compareTo(new BigDecimal("1000")) > 0;

        Instant now = Instant.now();

        if (shouldFail) {
            String reason = "FAIL_PAYMENT".equals(customerId)
                    ? "Payment declined by customer request (test mode)"
                    : "Amount " + totalAmount + " exceeds maximum allowed (1000)";

            PaymentTransaction txn = PaymentTransaction.builder()
                    .transactionId(UUID.randomUUID())
                    .orderId(orderId)
                    .reservationId(reservationId)
                    .customerId(customerId)
                    .amount(totalAmount)
                    .status(PaymentStatus.FAILED.name())
                    .failReason(reason)
                    .createdAt(now)
                    .updatedAt(now)
                    .build().markNew();

            return paymentRepo.save(txn)
                    .flatMap(saved -> {
                        Map<String, Object> payload = new LinkedHashMap<>();
                        payload.put("orderId",       orderId.toString());
                        payload.put("reservationId", reservationId.toString());
                        payload.put("transactionId", saved.getTransactionId().toString());
                        payload.put("reason",        reason);

                        log.info("[PaymentService] Payment FAILED for order {}: {}", orderId, reason);
                        return saveOutbox(orderId.toString(), "PAYMENT_FAILED", payload, topicFailed);
                    });
        } else {
            PaymentTransaction txn = PaymentTransaction.builder()
                    .transactionId(UUID.randomUUID())
                    .orderId(orderId)
                    .reservationId(reservationId)
                    .customerId(customerId)
                    .amount(totalAmount)
                    .status(PaymentStatus.SUCCESS.name())
                    .createdAt(now)
                    .updatedAt(now)
                    .build().markNew();

            return paymentRepo.save(txn)
                    .flatMap(saved -> {
                        Map<String, Object> payload = new LinkedHashMap<>();
                        payload.put("orderId",       orderId.toString());
                        payload.put("transactionId", saved.getTransactionId().toString());
                        payload.put("amount",        totalAmount);
                        payload.put("customerId",    customerId);

                        log.info("[PaymentService] Payment SUCCESS for order {} (txn={})",
                                orderId, saved.getTransactionId());
                        return saveOutbox(orderId.toString(), "PAYMENT_COMPLETED", payload, topicCompleted);
                    });
        }
    }

    private Mono<Void> saveOutbox(String aggregateId, String eventType,
                                   Map<String, Object> payload, String topic) {
        try {
            Map<String, Object> envelope = new LinkedHashMap<>();
            envelope.put("eventId",    UUID.randomUUID().toString());
            envelope.put("eventType",  eventType);
            envelope.put("sagaId",     aggregateId);
            envelope.put("occurredAt", Instant.now().toString());
            envelope.put("topic",      topic);
            envelope.put("payload",    payload);

            OutboxEvent event = OutboxEvent.builder()
                    .eventId(UUID.randomUUID())
                    .aggregateId(aggregateId)
                    .aggregateType("PAYMENT")
                    .eventType(eventType)
                    .payload(objectMapper.writeValueAsString(envelope))
                    .status(OutboxStatus.PENDING.name())
                    .createdAt(Instant.now())
                    .build().markNew();
            return outboxRepo.save(event).then();
        } catch (Exception e) {
            return Mono.error(new RuntimeException("Failed to serialize outbox event: " + eventType, e));
        }
    }
}
