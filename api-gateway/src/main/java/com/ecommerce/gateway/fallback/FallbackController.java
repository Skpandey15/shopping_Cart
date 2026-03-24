package com.ecommerce.gateway.fallback;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.Map;

/**
 * Circuit-breaker fallback endpoints.
 * Each route's fallbackUri points here when the downstream service is open-circuited.
 * Returns a 503 with a structured JSON body so clients can distinguish
 * "service temporarily unavailable" from a genuine 4xx.
 */
@RestController
@RequestMapping("/fallback")
@Slf4j
public class FallbackController {

    @RequestMapping("/auth-service")
    public Mono<ResponseEntity<Map<String, Object>>> authServiceFallback(ServerWebExchange exchange) {
        return fallback(exchange, "auth-service", "Auth Service is temporarily unavailable");
    }

    @RequestMapping("/order-service")
    public Mono<ResponseEntity<Map<String, Object>>> orderServiceFallback(ServerWebExchange exchange) {
        return fallback(exchange, "order-service", "Order Service is temporarily unavailable");
    }

    @RequestMapping("/inventory-service")
    public Mono<ResponseEntity<Map<String, Object>>> inventoryServiceFallback(ServerWebExchange exchange) {
        return fallback(exchange, "inventory-service", "Inventory Service is temporarily unavailable");
    }

    @RequestMapping("/payment-service")
    public Mono<ResponseEntity<Map<String, Object>>> paymentServiceFallback(ServerWebExchange exchange) {
        return fallback(exchange, "payment-service", "Payment Service is temporarily unavailable");
    }

    // ── helper ───────────────────────────────────────────────────────────

    private Mono<ResponseEntity<Map<String, Object>>> fallback(
            ServerWebExchange exchange, String service, String message) {

        String requestId = exchange.getRequest().getHeaders().getFirst("X-Request-Id");
        log.warn("[CB-Fallback] requestId={} service={} path={}",
                requestId, service, exchange.getRequest().getPath());

        Map<String, Object> body = Map.of(
                "error",      message,
                "service",    service,
                "status",     503,
                "requestId",  requestId != null ? requestId : "unknown",
                "occurredAt", Instant.now().toString(),
                "hint",       "The circuit breaker is open. Please retry after a few seconds."
        );
        return Mono.just(ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(body));
    }
}
