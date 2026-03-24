package com.ecommerce.inventory.kafka;

import com.ecommerce.inventory.domain.OutboxEvent;
import com.ecommerce.inventory.domain.OutboxStatus;
import com.ecommerce.inventory.repository.OutboxEventRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.kafka.sender.KafkaSender;
import reactor.kafka.sender.SenderRecord;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Transactional Outbox poller (reactive).
 * Reads PENDING events from the outbox table and publishes them to Kafka
 * using KafkaSender. The topic is embedded in the outbox payload envelope.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class OutboxPublisher {

    private final OutboxEventRepository outboxEventRepository;
    private final KafkaSender<String, String> kafkaSender;
    private final ObjectMapper objectMapper;

    @PostConstruct
    public void startPolling() {
        Flux.interval(Duration.ofMillis(500))
                .flatMap(tick -> publishPendingEvents())
                .subscribe(
                        v -> {},
                        err -> log.error("[OutboxPublisher] Polling error", err)
                );
    }

    public Flux<Void> publishPendingEvents() {
        return outboxEventRepository.findByStatusOrderByCreatedAtAsc(OutboxStatus.PENDING.name())
                .take(50)
                .flatMap(event -> {
                    try {
                        JsonNode envelope = objectMapper.readTree(event.getPayload());
                        String topic = envelope.get("topic").asText();
                        SenderRecord<String, String, UUID> record = SenderRecord.create(
                                new ProducerRecord<>(topic, event.getAggregateId(), event.getPayload()),
                                event.getEventId());

                        return kafkaSender.send(Mono.just(record))
                                .flatMap(result -> {
                                    event.setStatus(OutboxStatus.PUBLISHED.name());
                                    event.setPublishedAt(Instant.now());
                                    log.debug("[OutboxPublisher] Published {} → {}", event.getEventType(), topic);
                                    return outboxEventRepository.save(event);
                                })
                                .onErrorResume(e -> {
                                    log.error("[OutboxPublisher] Failed to publish event {}: {}",
                                            event.getEventId(), e.getMessage());
                                    event.setStatus(OutboxStatus.FAILED.name());
                                    return outboxEventRepository.save(event);
                                })
                                .then();
                    } catch (Exception e) {
                        log.error("[OutboxPublisher] Failed to parse event {}: {}", event.getEventId(), e.getMessage());
                        event.setStatus(OutboxStatus.FAILED.name());
                        return outboxEventRepository.save(event).then();
                    }
                });
    }
}
