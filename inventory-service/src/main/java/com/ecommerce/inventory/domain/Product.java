package com.ecommerce.inventory.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;

@Table("products")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {

    @Id
    private String productId;

    private String name;

    private int availableQty;

    private int reservedQty;

    private Instant updatedAt;

    @Version
    private Long version;
}
