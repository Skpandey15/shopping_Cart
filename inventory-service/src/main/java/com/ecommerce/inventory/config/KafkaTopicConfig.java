package com.ecommerce.inventory.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaTopicConfig {

    @Value("${kafka.topics.inventory-reserved}")            private String inventoryReserved;
    @Value("${kafka.topics.inventory-reservation-failed}")  private String inventoryReservationFailed;
    @Value("${kafka.topics.inventory-released}")            private String inventoryReleased;

    @Bean public NewTopic topicInventoryReserved()           { return TopicBuilder.name(inventoryReserved).partitions(3).replicas(1).build(); }
    @Bean public NewTopic topicInventoryReservationFailed()  { return TopicBuilder.name(inventoryReservationFailed).partitions(3).replicas(1).build(); }
    @Bean public NewTopic topicInventoryReleased()           { return TopicBuilder.name(inventoryReleased).partitions(3).replicas(1).build(); }
}
