package com.ecommerce.auth.service;

import com.ecommerce.auth.domain.RefreshToken;
import com.ecommerce.auth.domain.Role;
import com.ecommerce.auth.domain.User;
import com.ecommerce.auth.dto.AuthResponse;
import com.ecommerce.auth.dto.LoginRequest;
import com.ecommerce.auth.dto.RegisterRequest;
import com.ecommerce.auth.repository.RefreshTokenRepository;
import com.ecommerce.auth.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class AuthService {

    private final UserRepository        userRepo;
    private final RefreshTokenRepository refreshTokenRepo;
    private final PasswordEncoder        passwordEncoder;
    private final JwtService             jwtService;

    @Value("${auth.jwt.refresh-token-ttl-ms:604800000}") // 7 days
    private long refreshTokenTtlMs;

    // ── Register ─────────────────────────────────────────────────────────

    @Transactional
    public Mono<AuthResponse> register(RegisterRequest req) {
        return userRepo.existsByEmail(req.getEmail())
                .flatMap(exists -> {
                    if (Boolean.TRUE.equals(exists)) {
                        return Mono.error(new ResponseStatusException(HttpStatus.CONFLICT,
                                "Email already registered: " + req.getEmail()));
                    }
                    Instant now = Instant.now();
                    User user = User.builder()
                            .id(UUID.randomUUID())
                            .email(req.getEmail())
                            .passwordHash(passwordEncoder.encode(req.getPassword()))
                            .fullName(req.getFullName())
                            .role(Role.CUSTOMER.name())
                            .enabled(true)
                            .createdAt(now)
                            .updatedAt(now)
                            .build()
                            .markNew();
                    return userRepo.save(user);
                })
                .flatMap(user -> {
                    log.info("[AuthService] Registered new user: {} ({})", user.getEmail(), user.getId());
                    return buildTokenPair(user);
                });
    }

    // ── Login ─────────────────────────────────────────────────────────────

    @Transactional
    public Mono<AuthResponse> login(LoginRequest req) {
        return userRepo.findByEmail(req.getEmail())
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Invalid email or password")))
                .flatMap(user -> {
                    if (!user.isEnabled()) {
                        return Mono.error(new ResponseStatusException(HttpStatus.FORBIDDEN,
                                "Account is disabled"));
                    }
                    if (!passwordEncoder.matches(req.getPassword(), user.getPasswordHash())) {
                        return Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                                "Invalid email or password"));
                    }
                    log.info("[AuthService] Login: {} ({})", user.getEmail(), user.getId());
                    return buildTokenPair(user);
                });
    }

    // ── Refresh ───────────────────────────────────────────────────────────

    @Transactional
    public Mono<AuthResponse> refresh(String rawRefreshToken) {
        return refreshTokenRepo.findByToken(rawRefreshToken)
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Refresh token not found")))
                .flatMap(stored -> {
                    if (!stored.isValid()) {
                        String msg = stored.isExpired() ? "Refresh token expired" : "Refresh token revoked";
                        return Mono.error(new ResponseStatusException(HttpStatus.UNAUTHORIZED, msg));
                    }
                    // Rotate: revoke old token
                    stored.setRevokedAt(Instant.now());
                    return refreshTokenRepo.save(stored);
                })
                .flatMap(stored -> {
                    log.info("[AuthService] Token refreshed for user {}", stored.getUserId());
                    return userRepo.findById(stored.getUserId());
                })
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found")))
                .flatMap(this::buildTokenPair);
    }

    // ── Logout ────────────────────────────────────────────────────────────

    @Transactional
    public Mono<Void> logout(String rawRefreshToken) {
        return refreshTokenRepo.findByToken(rawRefreshToken)
                .flatMap(token -> {
                    token.setRevokedAt(Instant.now());
                    return refreshTokenRepo.save(token)
                            .doOnSuccess(t -> log.info("[AuthService] Logout: revoked refresh token for user {}",
                                    t.getUserId()));
                })
                .then();
    }

    // ── Me ────────────────────────────────────────────────────────────────

    public Mono<User> getUser(UUID userId) {
        return userRepo.findById(userId)
                .switchIfEmpty(Mono.error(new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found")));
    }

    // ── Housekeeping ──────────────────────────────────────────────────────

    /** Purge expired / revoked refresh tokens nightly to keep the table lean */
    public Mono<Integer> purgeExpiredTokens() {
        return refreshTokenRepo.deleteExpiredAndRevoked(Instant.now())
                .doOnNext(count -> {
                    if (count > 0) {
                        log.info("[AuthService] Purged {} expired/revoked refresh tokens", count);
                    }
                });
    }

    // ── Helpers ───────────────────────────────────────────────────────────

    private Mono<AuthResponse> buildTokenPair(User user) {
        String accessToken  = jwtService.generateAccessToken(user);
        String refreshTokenValue = UUID.randomUUID().toString();

        RefreshToken stored = RefreshToken.builder()
                .id(UUID.randomUUID())
                .token(refreshTokenValue)
                .userId(user.getId())
                .expiresAt(Instant.now().plusMillis(refreshTokenTtlMs))
                .createdAt(Instant.now())
                .build()
                .markNew();

        return refreshTokenRepo.save(stored)
                .map(saved -> AuthResponse.builder()
                        .accessToken(accessToken)
                        .refreshToken(refreshTokenValue)
                        .tokenType("Bearer")
                        .expiresIn(jwtService.getAccessTokenTtlSeconds())
                        .userId(user.getId().toString())
                        .email(user.getEmail())
                        .role(user.getRole())
                        .build());
    }
}
