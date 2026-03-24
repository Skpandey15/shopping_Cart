package com.ecommerce.auth.repository;

import com.ecommerce.auth.domain.RefreshToken;
import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.UUID;

public interface RefreshTokenRepository extends ReactiveCrudRepository<RefreshToken, UUID> {

    Mono<RefreshToken> findByToken(String token);

    /** Revoke all active refresh tokens for a user on logout */
    @Modifying
    @Query("UPDATE refresh_tokens SET revoked_at = :now WHERE user_id = :userId AND revoked_at IS NULL")
    Mono<Integer> revokeAllByUserId(UUID userId, Instant now);

    /** Housekeeping: delete expired + revoked tokens older than a threshold */
    @Modifying
    @Query("DELETE FROM refresh_tokens WHERE expires_at < :cutoff OR revoked_at IS NOT NULL")
    Mono<Integer> deleteExpiredAndRevoked(Instant cutoff);
}
