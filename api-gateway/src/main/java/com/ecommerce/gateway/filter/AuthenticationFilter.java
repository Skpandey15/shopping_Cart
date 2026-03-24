package com.ecommerce.gateway.filter;

import com.ecommerce.gateway.util.JwtUtil;
import io.jsonwebtoken.Claims;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * GlobalFilter — runs on every request before routing.
 *
 * Excluded paths (no JWT required):
 *   GET /inventory/**
 *   GET /actuator/**
 *   POST /auth/token     (hypothetical auth endpoint)
 *
 * Protected paths: all others.
 * On success, injects X-User-Id and X-User-Role headers so downstream
 * services can identify the caller without re-validating the token.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AuthenticationFilter implements GlobalFilter, Ordered {

    private final JwtUtil jwtUtil;

    @Value("${gateway.security.enabled:true}")
    private boolean securityEnabled;

    // Paths that bypass JWT validation (exact-prefix match)
    // Note: /auth/me is intentionally excluded — it requires a valid token
    // so the gateway can inject X-User-Id which auth-service trusts.
    private static final List<String> PUBLIC_PATHS = List.of(
            "/actuator",
            "/fallback",
            "/auth/login",
            "/auth/register",
            "/auth/refresh",
            "/auth/logout"
    );

    // HTTP methods that bypass JWT on inventory (read-only public catalogue)
    private static final List<String> PUBLIC_GET_PREFIXES = List.of("/inventory");

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10; // after RequestIdFilter, before routing
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        if (!securityEnabled) return chain.filter(exchange);

        ServerHttpRequest request = exchange.getRequest();
        String path   = request.getPath().value();
        String method = request.getMethod().name();

        // Allow public paths without a token
        if (isPublicPath(path, method)) {
            return chain.filter(exchange);
        }

        String authHeader = request.getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "Missing or malformed Authorization header");
        }

        String token = authHeader.substring(7);
        if (!jwtUtil.isTokenValid(token)) {
            return reject(exchange, HttpStatus.UNAUTHORIZED, "Invalid or expired JWT");
        }

        // Inject user identity headers for downstream services
        Claims claims  = jwtUtil.extractAllClaims(token);
        String userId  = claims.getSubject();
        String role    = claims.get("role", String.class);

        ServerHttpRequest mutated = request.mutate()
                .header("X-User-Id",   userId != null ? userId : "")
                .header("X-User-Role", role   != null ? role   : "")
                .build();

        log.debug("[AuthFilter] Authenticated user={} role={} → {}", userId, role, path);
        return chain.filter(exchange.mutate().request(mutated).build());
    }

    // ── helpers ─────────────────────────────────────────────────────────

    private boolean isPublicPath(String path, String method) {
        for (String prefix : PUBLIC_PATHS) {
            if (path.startsWith(prefix)) return true;
        }
        // GET /inventory is a public catalogue; POST/PUT/DELETE require auth
        if ("GET".equalsIgnoreCase(method)) {
            for (String prefix : PUBLIC_GET_PREFIXES) {
                if (path.startsWith(prefix)) return true;
            }
        }
        return false;
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status, String message) {
        log.warn("[AuthFilter] Rejected {} {}: {}", exchange.getRequest().getMethod(),
                exchange.getRequest().getPath(), message);

        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);

        String body = """
                {"error":"%s","status":%d}""".formatted(message, status.value());
        DataBuffer buffer = exchange.getResponse().bufferFactory()
                .wrap(body.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }
}
