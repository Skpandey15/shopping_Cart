package com.ecommerce.gateway.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.cloud.gateway.filter.ratelimit.RedisRateLimiter;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;

/**
 * All routing rules are defined here in the Java DSL.
 *
 * Each route applies:
 *   1. StripPrefix(0)             — keep original path (/orders/*, etc.)
 *   2. CircuitBreaker             — Resilience4j; falls back to /fallback/{service}
 *   3. RequestRateLimiter         — Redis token-bucket, keyed by caller IP
 *   4. Retry                      — retries on 503 (not on 4xx)
 *   5. AddRequestHeader           — stamps X-Gateway-Source for downstream logging
 *   6. AddResponseHeader          — echoes which service handled the response
 */
@Configuration
public class GatewayRoutesConfig {

    @Value("${gateway.services.auth-service-url}")
    private String authServiceUrl;

    @Value("${gateway.services.order-service-url}")
    private String orderServiceUrl;

    @Value("${gateway.services.inventory-service-url}")
    private String inventoryServiceUrl;

    @Value("${gateway.services.payment-service-url}")
    private String paymentServiceUrl;

    @Bean
    public RouteLocator routeLocator(RouteLocatorBuilder builder,
                                     RedisRateLimiter rateLimiter,
                                     KeyResolver ipKeyResolver) {
        return builder.routes()

            // ── Auth Service — no JWT required, rate-limited only ────────
            .route("auth-service-route", r -> r
                .path("/auth/**")
                .filters(f -> f
                    .circuitBreaker(c -> c
                        .setName("authServiceCB")
                        .setFallbackUri("forward:/fallback/auth-service"))
                    .requestRateLimiter(rl -> rl
                        .setRateLimiter(rateLimiter)
                        .setKeyResolver(ipKeyResolver)
                        .setDenyEmptyKey(false))
                    .addRequestHeader("X-Gateway-Source", "api-gateway")
                    .addResponseHeader("X-Served-By",     "auth-service"))
                .uri(authServiceUrl))

            // ── Order Service ────────────────────────────────────────────
            .route("order-service-route", r -> r
                .path("/orders/**")
                .filters(f -> f
                    .circuitBreaker(c -> c
                        .setName("orderServiceCB")
                        .setFallbackUri("forward:/fallback/order-service"))
                    .requestRateLimiter(rl -> rl
                        .setRateLimiter(rateLimiter)
                        .setKeyResolver(ipKeyResolver)
                        .setDenyEmptyKey(false))
                    .retry(rc -> rc
                        .setRetries(2)
                        .setStatuses(HttpStatus.SERVICE_UNAVAILABLE)
                        .setBackoff(
                            java.time.Duration.ofMillis(100),
                            java.time.Duration.ofMillis(1000),
                            2, true))
                    .addRequestHeader("X-Gateway-Source",   "api-gateway")
                    .addRequestHeader("X-Forwarded-Prefix", "/orders")
                    .addResponseHeader("X-Served-By",       "order-service"))
                .uri(orderServiceUrl))

            // ── Inventory Service ────────────────────────────────────────
            .route("inventory-service-route", r -> r
                .path("/inventory/**")
                .filters(f -> f
                    .circuitBreaker(c -> c
                        .setName("inventoryServiceCB")
                        .setFallbackUri("forward:/fallback/inventory-service"))
                    .requestRateLimiter(rl -> rl
                        .setRateLimiter(rateLimiter)
                        .setKeyResolver(ipKeyResolver)
                        .setDenyEmptyKey(false))
                    .retry(rc -> rc
                        .setRetries(2)
                        .setStatuses(HttpStatus.SERVICE_UNAVAILABLE)
                        .setBackoff(
                            java.time.Duration.ofMillis(100),
                            java.time.Duration.ofMillis(1000),
                            2, true))
                    .addRequestHeader("X-Gateway-Source", "api-gateway")
                    .addResponseHeader("X-Served-By",     "inventory-service"))
                .uri(inventoryServiceUrl))

            // ── Payment Service ──────────────────────────────────────────
            .route("payment-service-route", r -> r
                .path("/payments/**")
                .filters(f -> f
                    .circuitBreaker(c -> c
                        .setName("paymentServiceCB")
                        .setFallbackUri("forward:/fallback/payment-service"))
                    .requestRateLimiter(rl -> rl
                        .setRateLimiter(rateLimiter)
                        .setKeyResolver(ipKeyResolver)
                        .setDenyEmptyKey(false))
                    .retry(rc -> rc
                        .setRetries(2)
                        .setStatuses(HttpStatus.SERVICE_UNAVAILABLE)
                        .setBackoff(
                            java.time.Duration.ofMillis(100),
                            java.time.Duration.ofMillis(1000),
                            2, true))
                    .addRequestHeader("X-Gateway-Source", "api-gateway")
                    .addResponseHeader("X-Served-By",     "payment-service"))
                .uri(paymentServiceUrl))

            .build();
    }
}
