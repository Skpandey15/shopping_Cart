package com.ecommerce.order.service;

import com.ecommerce.order.domain.*;
import com.ecommerce.order.dto.CreateOrderRequest;
import com.ecommerce.order.repository.OrderItemRepository;
import com.ecommerce.order.repository.OrderRepository;
import com.ecommerce.order.repository.OutboxEventRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final OutboxEventRepository outboxRepo;
    private final ObjectMapper objectMapper;

    @Value("${kafka.topics.order-created}")    private String topicOrderCreated;
    @Value("${kafka.topics.order-confirmed}")  private String topicOrderConfirmed;
    @Value("${kafka.topics.order-cancelled}")  private String topicOrderCancelled;

    // ------------------------------------------------------------------ //
    //  Forward path                                                        //
    // ------------------------------------------------------------------ //

    @Transactional
    public Mono<Order> createOrder(CreateOrderRequest req) {
        Instant now = Instant.now();
        UUID orderId = UUID.randomUUID();

        Order order = Order.builder()
                .orderId(orderId)
                .customerId(req.getCustomerId())
                .totalAmount(req.getTotalAmount())
                .status(OrderStatus.PENDING.name())
                .createdAt(now)
                .updatedAt(now)
                .build().markNew();

        return orderRepository.save(order)
                .flatMap(savedOrder -> {
                    List<OrderItem> items = req.getItems().stream()
                            .map(i -> OrderItem.builder()
                                    .orderId(savedOrder.getOrderId())
                                    .productId(i.getProductId())
                                    .quantity(i.getQuantity())
                                    .unitPrice(i.getUnitPrice())
                                    .build())
                            .toList();
                    return Flux.fromIterable(items)
                            .flatMap(orderItemRepository::save)
                            .collectList()
                            .thenReturn(savedOrder);
                })
                .flatMap(savedOrder -> {
                    List<Map<String, Object>> itemList = req.getItems().stream().map(i -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("productId", i.getProductId());
                        m.put("quantity",  i.getQuantity());
                        m.put("unitPrice", i.getUnitPrice());
                        return m;
                    }).toList();

                    Map<String, Object> payload = new LinkedHashMap<>();
                    payload.put("orderId",     savedOrder.getOrderId().toString());
                    payload.put("customerId",  savedOrder.getCustomerId());
                    payload.put("totalAmount", savedOrder.getTotalAmount());
                    payload.put("items",       itemList);
                    payload.put("createdAt",   savedOrder.getCreatedAt().toString());

                    return saveOutbox(savedOrder.getOrderId().toString(), "ORDER_CREATED", payload, topicOrderCreated)
                            .thenReturn(savedOrder);
                })
                .doOnSuccess(o -> log.info("[OrderService] Order {} created (PENDING)", o.getOrderId()));
    }

    // ------------------------------------------------------------------ //
    //  Compensation / terminal transitions                                 //
    // ------------------------------------------------------------------ //

    @Transactional
    public Mono<Void> confirmOrder(UUID orderId, String transactionId) {
        return orderRepository.findById(orderId)
                .flatMap(order -> {
                    if (!OrderStatus.PENDING.name().equals(order.getStatus())) {
                        log.warn("[OrderService] confirmOrder no-op: order {} status={}", orderId, order.getStatus());
                        return Mono.empty();
                    }
                    order.setStatus(OrderStatus.CONFIRMED.name());
                    order.setTransactionId(transactionId);
                    order.setUpdatedAt(Instant.now());
                    return orderRepository.save(order);
                })
                .flatMap(order -> {
                    Map<String, Object> payload = new LinkedHashMap<>();
                    payload.put("orderId",       orderId.toString());
                    payload.put("transactionId", transactionId);
                    payload.put("confirmedAt",   Instant.now().toString());
                    return saveOutbox(orderId.toString(), "ORDER_CONFIRMED", payload, topicOrderConfirmed);
                })
                .doOnSuccess(v -> log.info("[OrderService] Order {} CONFIRMED (txn={})", orderId, transactionId))
                .then();
    }

    @Transactional
    public Mono<Void> cancelOrder(UUID orderId, String reason) {
        return orderRepository.findById(orderId)
                .flatMap(order -> {
                    if (OrderStatus.CANCELLED.name().equals(order.getStatus())) {
                        log.warn("[OrderService] cancelOrder no-op: order {} already cancelled", orderId);
                        return Mono.empty();
                    }
                    order.setStatus(OrderStatus.CANCELLED.name());
                    order.setCancelReason(reason);
                    order.setUpdatedAt(Instant.now());
                    return orderRepository.save(order);
                })
                .flatMap(order -> {
                    Map<String, Object> payload = new LinkedHashMap<>();
                    payload.put("orderId",     orderId.toString());
                    payload.put("reason",      reason);
                    payload.put("cancelledAt", Instant.now().toString());
                    return saveOutbox(orderId.toString(), "ORDER_CANCELLED", payload, topicOrderCancelled);
                })
                .doOnSuccess(v -> log.info("[OrderService] Order {} CANCELLED: {}", orderId, reason))
                .then();
    }

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    private Mono<OutboxEvent> saveOutbox(String aggregateId, String eventType,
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
                    .aggregateType("ORDER")
                    .eventType(eventType)
                    .payload(objectMapper.writeValueAsString(envelope))
                    .status(OutboxStatus.PENDING.name())
                    .createdAt(Instant.now())
                    .build().markNew();
            return outboxRepo.save(event);
        } catch (Exception e) {
            return Mono.error(new RuntimeException("Failed to serialize outbox event: " + eventType, e));
        }
    }
}
