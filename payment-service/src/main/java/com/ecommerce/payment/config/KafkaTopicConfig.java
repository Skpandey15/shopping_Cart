package com.ecommerce.payment.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaTopicConfig {

    @Value("${kafka.topics.payment-completed}") private String paymentCompleted;
    @Value("${kafka.topics.payment-failed}")     private String paymentFailed;

    @Bean public NewTopic topicPaymentCompleted() { return TopicBuilder.name(paymentCompleted).partitions(3).replicas(1).build(); }
    @Bean public NewTopic topicPaymentFailed()    { return TopicBuilder.name(paymentFailed).partitions(3).replicas(1).build(); }
}
