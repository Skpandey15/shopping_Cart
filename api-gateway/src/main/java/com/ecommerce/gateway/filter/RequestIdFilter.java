package com.ecommerce.gateway.filter;

import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.util.UUID;

/**
 * Runs first (HIGHEST_PRECEDENCE).
 * Ensures every request carries a unique X-Request-Id header so that
 * all logs across all services for the same HTTP call share one trace ID.
 *
 * If the caller already sent an X-Request-Id we honour it; otherwise we
 * generate a fresh UUID.
 *
 * The response header is set via beforeCommit() — which fires BEFORE the
 * response headers are sealed into ReadOnlyHttpHeaders.  Using .then() after
 * chain.filter() is too late: headers are already committed and calling .set()
 * throws UnsupportedOperationException, crashing the Netty flush handler and
 * closing the connection mid-stream (ERR_INCOMPLETE_CHUNKED_ENCODING).
 */
@Component
public class RequestIdFilter implements GlobalFilter, Ordered {

    public static final String REQUEST_ID_HEADER = "X-Request-Id";

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String requestId = exchange.getRequest().getHeaders().getFirst(REQUEST_ID_HEADER);
        if (requestId == null || requestId.isBlank()) {
            requestId = UUID.randomUUID().toString();
        }

        final String finalRequestId = requestId;

        // Inject into downstream request headers
        ServerHttpRequest mutatedRequest = exchange.getRequest().mutate()
                .header(REQUEST_ID_HEADER, finalRequestId)
                .build();

        ServerWebExchange mutatedExchange = exchange.mutate().request(mutatedRequest).build();

        // Echo the request-id back in the response BEFORE headers are committed.
        // beforeCommit() runs just before the first response byte is written —
        // headers are still mutable at that point.
        ServerHttpResponse response = mutatedExchange.getResponse();
        response.beforeCommit(() -> {
            response.getHeaders().set(REQUEST_ID_HEADER, finalRequestId);
            return Mono.empty();
        });

        return chain.filter(mutatedExchange);
    }
}
