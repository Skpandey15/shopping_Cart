package com.ecommerce.payment.kafka;

import com.ecommerce.payment.service.PaymentService;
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
import java.util.Set;
import java.util.UUID;

@Component
@RequiredArgsConstructor
@Slf4j
public class PaymentSagaConsumer {

    private final PaymentService paymentService;
    private final ObjectMapper objectMapper;
    private final ReceiverOptions<String, String> receiverOptions;

    @Value("${kafka.topics.inventory-reserved}")
    private String topicInventoryReserved;

    @PostConstruct
    public void startListening() {
        KafkaReceiver.create(receiverOptions.subscription(Set.of(topicInventoryReserved)))
                .receive()
                .flatMap(record -> handleRecord(record.value())
                        .doOnSuccess(v -> record.receiverOffset().acknowledge())
                        .onErrorResume(e -> {
                            log.error("[PaymentSagaConsumer] Error handling INVENTORY_RESERVED: {}",
                                    e.getMessage(), e);
                            record.receiverOffset().acknowledge();
                            return Mono.empty();
                        }))
                .subscribe();
    }

    private Mono<Void> handleRecord(String message) {
        try {
            JsonNode root    = objectMapper.readTree(message);
            JsonNode payload = root.get("payload");

            UUID       orderId       = UUID.fromString(payload.get("orderId").asText());
            UUID       reservationId = UUID.fromString(payload.get("reservationId").asText());
            String     customerId    = payload.get("customerId").asText();
            BigDecimal totalAmount   = new BigDecimal(payload.get("totalAmount").asText());

            log.info("[PaymentSagaConsumer] INVENTORY_RESERVED received for order {}", orderId);
            return paymentService.processPayment(orderId, reservationId, customerId, totalAmount);
        } catch (Exception e) {
            return Mono.error(e);
        }
    }
}
