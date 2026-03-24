package com.ecommerce.inventory.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import com.fasterxml.jackson.annotation.JsonIgnore;
import org.springframework.data.domain.Persistable;

import org.springframework.data.annotation.Version;
import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;
import java.util.UUID;

@Table("reservations")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Reservation implements Persistable<UUID> {

    @Id
    private UUID reservationId;
    @Transient
    @JsonIgnore
    private boolean newEntity;

    /** Call before first save() to force INSERT instead of UPDATE. */
    public Reservation markNew() {
        this.newEntity = true;
        return this;
    }

    @Override
    @JsonIgnore
    public boolean isNew() { return newEntity; }
    @Override
    @JsonIgnore
    public UUID getId() { return reservationId; }


    private UUID orderId;

    private String status;

    private Instant createdAt;

    private Instant updatedAt;

    @Version
    private Long version;
}
