package com.ecommerce.order.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

import java.math.BigDecimal;
import java.util.UUID;

@Table("order_items")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderItem {

    @Id
    private Long id;

    /** FK to orders.order_id — R2DBC does not support @ManyToOne; store FK directly */
    private UUID orderId;

    private String productId;

    private int quantity;

    private BigDecimal unitPrice;
}
