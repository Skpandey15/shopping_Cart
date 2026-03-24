package com.ecommerce.order.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import com.fasterxml.jackson.annotation.JsonIgnore;
import org.springframework.data.domain.Persistable;

import org.springframework.data.annotation.Version;
import org.springframework.data.relational.core.mapping.Table;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Table("orders")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Order implements Persistable<UUID> {

    @Id
    private UUID orderId;
    @Transient
    @JsonIgnore
    private boolean newEntity;

    /** Call before first save() to force INSERT instead of UPDATE. */
    public Order markNew() {
        this.newEntity = true;
        return this;
    }

    @Override
    @JsonIgnore
    public boolean isNew() { return newEntity; }
    @Override
    @JsonIgnore
    public UUID getId() { return orderId; }


    private String customerId;

    private String status;

    private BigDecimal totalAmount;

    private String transactionId;

    private String cancelReason;

    private Instant createdAt;

    private Instant updatedAt;

    @Version
    private Long version;
}
