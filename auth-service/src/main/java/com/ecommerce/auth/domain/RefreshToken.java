package com.ecommerce.auth.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Transient;
import com.fasterxml.jackson.annotation.JsonIgnore;
import org.springframework.data.domain.Persistable;

import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;
import java.util.UUID;

@Table("refresh_tokens")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefreshToken implements Persistable<UUID> {

    @Id
    private UUID id;
    @Transient
    @JsonIgnore
    private boolean newEntity;

    /** Call before first save() to force INSERT instead of UPDATE. */
    public RefreshToken markNew() {
        this.newEntity = true;
        return this;
    }

    @Override
    @JsonIgnore
    public boolean isNew() { return newEntity; }


    /**
     * Opaque random token stored in the DB.
     * The client sends this to POST /auth/refresh to obtain a new access token.
     */
    private String token;

    /** FK to users.id — R2DBC does not support @ManyToOne; store the FK directly */
    private UUID userId;

    private Instant expiresAt;

    private Instant createdAt;

    /** Set when the token is used or revoked — prevents replay */
    private Instant revokedAt;

    public boolean isExpired() {
        return Instant.now().isAfter(expiresAt);
    }

    public boolean isRevoked() {
        return revokedAt != null;
    }

    public boolean isValid() {
        return !isExpired() && !isRevoked();
    }
}
