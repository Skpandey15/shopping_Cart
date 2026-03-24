package com.ecommerce.auth.controller;

import com.ecommerce.auth.dto.AuthResponse;
import com.ecommerce.auth.dto.LoginRequest;
import com.ecommerce.auth.dto.RegisterRequest;
import com.ecommerce.auth.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Mono;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    /**
     * Register a new user account.
     * Returns an access + refresh token pair immediately (no separate login step needed).
     */
    @PostMapping("/register")
    public Mono<ResponseEntity<AuthResponse>> register(@Valid @RequestBody RegisterRequest req) {
        return authService.register(req)
                .map(resp -> ResponseEntity.status(HttpStatus.CREATED).body(resp));
    }

    /**
     * Login with email + password.
     * Returns an access token (short-lived JWT) + refresh token (opaque UUID, stored in DB).
     */
    @PostMapping("/login")
    public Mono<ResponseEntity<AuthResponse>> login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req)
                .map(ResponseEntity::ok);
    }

    /**
     * Exchange a valid refresh token for a new access + refresh token pair.
     * The old refresh token is immediately revoked (rotation strategy).
     */
    @PostMapping("/refresh")
    public Mono<ResponseEntity<AuthResponse>> refresh(@RequestBody Map<String, String> body) {
        String refreshToken = body.get("refreshToken");
        if (refreshToken == null || refreshToken.isBlank()) {
            return Mono.just(ResponseEntity.badRequest().build());
        }
        return authService.refresh(refreshToken)
                .map(ResponseEntity::ok);
    }

    /**
     * Revoke the supplied refresh token (logout).
     * The access token remains valid until it expires — clients must discard it locally.
     */
    @PostMapping("/logout")
    public Mono<ResponseEntity<Void>> logout(@RequestBody Map<String, String> body) {
        String refreshToken = body.get("refreshToken");
        if (refreshToken == null || refreshToken.isBlank()) {
            return Mono.just(ResponseEntity.noContent().build());
        }
        return authService.logout(refreshToken)
                .thenReturn(ResponseEntity.<Void>noContent().build());
    }

    /**
     * Get the authenticated user's profile.
     * The gateway injects X-User-Id after validating the JWT —
     * this service trusts that header (internal network only).
     */
    @GetMapping("/me")
    public Mono<ResponseEntity<Map<String, Object>>> me(
            @RequestHeader(value = "X-User-Id", required = false) String userId) {
        if (userId == null || userId.isBlank()) {
            return Mono.just(ResponseEntity.status(HttpStatus.UNAUTHORIZED).build());
        }
        return authService.getUser(UUID.fromString(userId))
                .map(user -> ResponseEntity.ok(Map.of(
                        "id",        user.getId(),
                        "email",     user.getEmail(),
                        "fullName",  user.getFullName(),
                        "role",      user.getRole(),
                        "createdAt", user.getCreatedAt()
                )));
    }
}
