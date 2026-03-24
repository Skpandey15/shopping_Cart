package com.ecommerce.inventory.service;

import com.ecommerce.inventory.domain.*;
import com.ecommerce.inventory.repository.OutboxEventRepository;
import com.ecommerce.inventory.repository.ProductRepository;
import com.ecommerce.inventory.repository.ReservationItemRepository;
import com.ecommerce.inventory.repository.ReservationRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class InventoryService {

    private final ProductRepository productRepo;
    private final ReservationRepository reservationRepo;
    private final ReservationItemRepository reservationItemRepo;
    private final OutboxEventRepository outboxRepo;
    private final ObjectMapper objectMapper;

    @Value("${kafka.topics.inventory-reserved}")            private String topicReserved;
    @Value("${kafka.topics.inventory-reservation-failed}")  private String topicReservationFailed;
    @Value("${kafka.topics.inventory-released}")            private String topicReleased;

    // ------------------------------------------------------------------ //
    //  Forward path: reserve stock for all items atomically               //
    // ------------------------------------------------------------------ //

    @Transactional
    public Mono<Void> reserveStock(UUID orderId, String customerId, BigDecimal totalAmount,
                                   List<Map<String, Object>> items) {

        // Idempotency guard
        return reservationRepo.findByOrderId(orderId)
                .flatMap(existing -> {
                    log.warn("[InventoryService] reserveStock idempotent no-op for order {}", orderId);
                    return Mono.<Void>empty();
                })
                .switchIfEmpty(Mono.defer(() -> doReserveStock(orderId, customerId, totalAmount, items)));
    }

    private Mono<Void> doReserveStock(UUID orderId, String customerId, BigDecimal totalAmount,
                                      List<Map<String, Object>> items) {
        List<String> productIds = items.stream()
                .map(i -> (String) i.get("productId"))
                .collect(Collectors.toList());

        return productRepo.findAllByProductIdIn(productIds)
                .collectMap(Product::getProductId)
                .flatMap(productMap -> {
                    // --- Validation pass ---
                    for (Map<String, Object> item : items) {
                        String productId = (String) item.get("productId");
                        int requested    = ((Number) item.get("quantity")).intValue();
                        Product product  = productMap.get(productId);

                        if (product == null) {
                            String reason = "Product " + productId + " does not exist";
                            return saveOutboxFailure(orderId, reason);
                        }
                        if (product.getAvailableQty() < requested) {
                            String reason = String.format(
                                    "Insufficient stock for %s (requested: %d, available: %d)",
                                    productId, requested, product.getAvailableQty());
                            return saveOutboxFailure(orderId, reason);
                        }
                    }

                    // --- Commit pass: decrement stock ---
                    for (Map<String, Object> item : items) {
                        String productId = (String) item.get("productId");
                        int qty = ((Number) item.get("quantity")).intValue();
                        Product product = productMap.get(productId);
                        product.setAvailableQty(product.getAvailableQty() - qty);
                        product.setReservedQty(product.getReservedQty() + qty);
                        product.setUpdatedAt(Instant.now());
                    }

                    return Flux.fromIterable(productMap.values())
                            .flatMap(productRepo::save)
                            .collectList()
                            .flatMap(savedProducts -> {
                                Instant now = Instant.now();
                                Reservation reservation = Reservation.builder()
                                        .reservationId(UUID.randomUUID())
                                        .orderId(orderId)
                                        .status(ReservationStatus.HELD.name())
                                        .createdAt(now)
                                        .updatedAt(now)
                                        .build().markNew();

                                return reservationRepo.save(reservation)
                                        .flatMap(savedReservation -> {
                                            List<ReservationItem> riList = items.stream()
                                                    .map(item -> ReservationItem.builder()
                                                            .reservationId(savedReservation.getReservationId())
                                                            .productId((String) item.get("productId"))
                                                            .quantity(((Number) item.get("quantity")).intValue())
                                                            .build())
                                                    .collect(Collectors.toList());

                                            return Flux.fromIterable(riList)
                                                    .flatMap(reservationItemRepo::save)
                                                    .collectList()
                                                    .flatMap(savedItems -> {
                                                        List<Map<String, Object>> reservedItems = items.stream()
                                                                .map(i -> {
                                                                    Map<String, Object> m = new LinkedHashMap<>();
                                                                    m.put("productId", i.get("productId"));
                                                                    m.put("quantity",  i.get("quantity"));
                                                                    return m;
                                                                }).collect(Collectors.toList());

                                                        Map<String, Object> payload = new LinkedHashMap<>();
                                                        payload.put("orderId",       orderId.toString());
                                                        payload.put("reservationId", savedReservation.getReservationId().toString());
                                                        payload.put("customerId",    customerId);
                                                        payload.put("totalAmount",   totalAmount);
                                                        payload.put("reservedItems", reservedItems);

                                                        log.info("[InventoryService] Stock reserved for order {} (reservationId={})",
                                                                orderId, savedReservation.getReservationId());
                                                        return saveOutbox(orderId.toString(), "INVENTORY_RESERVED",
                                                                payload, topicReserved);
                                                    });
                                        });
                            });
                });
    }

    // ------------------------------------------------------------------ //
    //  Compensation path: release held stock when payment fails           //
    // ------------------------------------------------------------------ //

    @Transactional
    public Mono<Void> releaseStock(UUID orderId) {
        return reservationRepo.findByOrderId(orderId)
                .switchIfEmpty(Mono.fromRunnable(() ->
                        log.warn("[InventoryService] releaseStock: no reservation for order {}", orderId)))
                .flatMap(reservation -> {
                    if (ReservationStatus.RELEASED.name().equals(reservation.getStatus())) {
                        log.warn("[InventoryService] releaseStock idempotent no-op for order {} (already released)", orderId);
                        return Mono.<Void>empty();
                    }

                    return reservationItemRepo.findByReservationId(reservation.getReservationId())
                            .flatMap(item -> productRepo.findById(item.getProductId())
                                    .flatMap(product -> {
                                        product.setAvailableQty(product.getAvailableQty() + item.getQuantity());
                                        product.setReservedQty(product.getReservedQty() - item.getQuantity());
                                        product.setUpdatedAt(Instant.now());
                                        return productRepo.save(product);
                                    }))
                            .collectList()
                            .flatMap(savedProducts -> {
                                reservation.setStatus(ReservationStatus.RELEASED.name());
                                reservation.setUpdatedAt(Instant.now());
                                return reservationRepo.save(reservation);
                            })
                            .flatMap(savedReservation -> {
                                Map<String, Object> payload = new LinkedHashMap<>();
                                payload.put("orderId",       orderId.toString());
                                payload.put("reservationId", savedReservation.getReservationId().toString());

                                log.info("[InventoryService] Stock released for order {} (reservationId={})",
                                        orderId, savedReservation.getReservationId());
                                return saveOutbox(orderId.toString(), "INVENTORY_RELEASED", payload, topicReleased);
                            });
                });
    }

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    private Mono<Void> saveOutboxFailure(UUID orderId, String reason) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("orderId", orderId.toString());
        payload.put("reason",  reason);
        log.info("[InventoryService] Reservation failed for order {}: {}", orderId, reason);
        return saveOutbox(orderId.toString(), "INVENTORY_RESERVATION_FAILED", payload, topicReservationFailed);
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
                    .aggregateType("RESERVATION")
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
