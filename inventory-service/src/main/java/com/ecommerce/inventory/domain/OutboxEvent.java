package com.ecommerce.inventory.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import com.fasterxml.jackson.annotation.JsonIgnore;
import org.springframework.data.domain.Persistable;

import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;
import java.util.UUID;

@Table("outbox_events")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OutboxEvent implements Persistable<UUID> {

    @Id
    private UUID eventId;
    @Transient
    @JsonIgnore
    private boolean newEntity;

    /** Call before first save() to force INSERT instead of UPDATE. */
    public OutboxEvent markNew() {
        this.newEntity = true;
        return this;
    }

    @Override
    @JsonIgnore
    public boolean isNew() { return newEntity; }
    @Override
    @JsonIgnore
    public UUID getId() { return eventId; }


    private String aggregateId;

    private String aggregateType;

    private String eventType;

    private String payload;

    @Builder.Default
    private String status = OutboxStatus.PENDING.name();

    @Builder.Default
    private Instant createdAt = Instant.now();

    private Instant publishedAt;
}
