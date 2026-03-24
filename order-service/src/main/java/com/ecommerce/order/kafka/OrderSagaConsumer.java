package com.ecommerce.order.kafka;

import com.ecommerce.order.service.OrderService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import reactor.kafka.receiver.KafkaReceiver;
import reactor.kafka.receiver.ReceiverOptions;
import reactor.core.publisher.Mono;

import java.util.Set;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class OrderSagaConsumer {

    private final OrderService orderService;
    private final ObjectMapper objectMapper;
    private final ReceiverOptions<String, String> receiverOptions;

    @Value("${kafka.topics.payment-completed}")
    private String topicPaymentCompleted;

    @Value("${kafka.topics.inventory-reservation-failed}")
    private String topicInventoryReservationFailed;

    @Value("${kafka.topics.inventory-released}")
    private String topicInventoryReleased;

    @PostConstruct
    public void startListening() {
        KafkaReceiver.create(receiverOptions.subscription(
                        Set.of(topicPaymentCompleted, topicInventoryReservationFailed, topicInventoryReleased)))
                .receive()
                .flatMap(record -> handleRecord(record.topic(), record.value())
                        .doOnSuccess(v -> record.receiverOffset().acknowledge())
                        .onErrorResume(e -> {
                            log.error("[OrderSagaConsumer] Error handling message from {}: {}",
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

            if (topicPaymentCompleted.equals(topic)) {
                UUID   orderId       = UUID.fromString(payload.get("orderId").asText());
                String transactionId = payload.get("transactionId").asText();
                log.info("[OrderSagaConsumer] PAYMENT_COMPLETED received for order {}", orderId);
                return orderService.confirmOrder(orderId, transactionId);

            } else if (topicInventoryReservationFailed.equals(topic)) {
                UUID   orderId = UUID.fromString(payload.get("orderId").asText());
                String reason  = payload.get("reason").asText();
                log.info("[OrderSagaConsumer] INVENTORY_RESERVATION_FAILED for order {}: {}", orderId, reason);
                return orderService.cancelOrder(orderId, reason);

            } else if (topicInventoryReleased.equals(topic)) {
                UUID orderId = UUID.fromString(payload.get("orderId").asText());
                log.info("[OrderSagaConsumer] INVENTORY_RELEASED received for order {} — cancelling", orderId);
                return orderService.cancelOrder(orderId, "Payment failed — inventory has been released");
            }

            return Mono.empty();
        } catch (Exception e) {
            return Mono.error(e);
        }
    }
}
