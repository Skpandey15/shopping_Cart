package com.ecommerce.payment.domain;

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

@Table("payment_transactions")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentTransaction implements Persistable<UUID> {

    @Id
    private UUID transactionId;
    @Transient
    @JsonIgnore
    private boolean newEntity;

    /** Call before first save() to force INSERT instead of UPDATE. */
    public PaymentTransaction markNew() {
        this.newEntity = true;
        return this;
    }

    @Override
    @JsonIgnore
    public boolean isNew() { return newEntity; }
    @Override
    @JsonIgnore
    public UUID getId() { return transactionId; }


    private UUID orderId;

    private UUID reservationId;

    private String customerId;

    private BigDecimal amount;

    private String status;

    private String failReason;

    private Instant createdAt;

    private Instant updatedAt;

    @Version
    private Long version;
}
