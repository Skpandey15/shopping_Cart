package com.ecommerce.inventory.kafka;

import com.ecommerce.inventory.service.InventoryService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;
import reactor.kafka.receiver.KafkaReceiver;
import reactor.kafka.receiver.ReceiverOptions;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Component
@RequiredArgsConstructor
@Slf4j
public class InventorySagaConsumer {

    private final InventoryService inventoryService;
    private final ObjectMapper objectMapper;
    private final ReceiverOptions<String, String> receiverOptions;

    @Value("${kafka.topics.order-created}")
    private String topicOrderCreated;

    @Value("${kafka.topics.payment-failed}")
    private String topicPaymentFailed;

    @PostConstruct
    public void startListening() {
        KafkaReceiver.create(receiverOptions.subscription(Set.of(topicOrderCreated, topicPaymentFailed)))
                .receive()
                .flatMap(record -> handleRecord(record.topic(), record.value())
                        .doOnSuccess(v -> record.receiverOffset().acknowledge())
                        .onErrorResume(e -> {
                            log.error("[InventorySagaConsumer] Error handling message from {}: {}",
                                    record.topic(), e.getMessage(), e);
                            record.receiverOffset().acknowledge();
                            return Mono.empty();
                        }))
                .subscribe();
    }

    private Mono<Void> handleRecord(String topic, String message) {
        try {
            JsonNode root    = objectMapper.readTree(message);
            JsonNode payload = root.get("payload");

            if (topicOrderCreated.equals(topic)) {
                UUID       orderId     = UUID.fromString(payload.get("orderId").asText());
                String     customerId  = payload.get("customerId").asText();
                BigDecimal totalAmount = new BigDecimal(payload.get("totalAmount").asText());

                List<Map<String, Object>> items = new ArrayList<>();
                payload.get("items").forEach(itemNode -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("productId", itemNode.get("productId").asText());
                    item.put("quantity",  itemNode.get("quantity").asInt());
                    items.add(item);
                });

                log.info("[InventorySagaConsumer] ORDER_CREATED received for order {}", orderId);
                return inventoryService.reserveStock(orderId, customerId, totalAmount, items);

            } else if (topicPaymentFailed.equals(topic)) {
                UUID orderId = UUID.fromString(payload.get("orderId").asText());
                log.info("[InventorySagaConsumer] PAYMENT_FAILED received for order {} — releasing stock", orderId);
                return inventoryService.releaseStock(orderId);
            }

            return Mono.empty();
        } catch (Exception e) {
            return Mono.error(e);
        }
    }
}
