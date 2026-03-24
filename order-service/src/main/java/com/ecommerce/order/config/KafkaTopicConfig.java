package com.ecommerce.order.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaTopicConfig {

    @Value("${kafka.topics.order-created}")
    private String orderCreated;

    @Value("${kafka.topics.order-confirmed}")
    private String orderConfirmed;

    @Value("${kafka.topics.order-cancelled}")
    private String orderCancelled;

    @Bean public NewTopic topicOrderCreated()   { return TopicBuilder.name(orderCreated).partitions(3).replicas(1).build(); }
    @Bean public NewTopic topicOrderConfirmed() { return TopicBuilder.name(orderConfirmed).partitions(3).replicas(1).build(); }
    @Bean public NewTopic topicOrderCancelled() { return TopicBuilder.name(orderCancelled).partitions(3).replicas(1).build(); }
}
