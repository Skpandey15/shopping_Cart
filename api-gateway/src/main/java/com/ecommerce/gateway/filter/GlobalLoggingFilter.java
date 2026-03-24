package com.ecommerce.gateway.filter;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Logs every inbound request and its final response status + latency.
 *
 * Log format:
 *   [requestId] METHOD /path → HTTP status  (Xms)
 */
@Component
@Slf4j
public class GlobalLoggingFilter implements GlobalFilter, Ordered {

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 1;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest  req       = exchange.getRequest();
        String             requestId = req.getHeaders().getFirst(RequestIdFilter.REQUEST_ID_HEADER);
        long               start     = System.currentTimeMillis();

        log.info("[{}] --> {} {}", requestId, req.getMethod(), req.getPath());

        return chain.filter(exchange).then(Mono.fromRunnable(() -> {
            ServerHttpResponse res     = exchange.getResponse();
            long               elapsed = System.currentTimeMillis() - start;
            int                status  = res.getStatusCode() != null
                    ? res.getStatusCode().value() : 0;

            if (status >= 400) {
                log.warn("[{}] <-- {} {} | HTTP {} | {}ms",
                        requestId, req.getMethod(), req.getPath(), status, elapsed);
            } else {
                log.info("[{}] <-- {} {} | HTTP {} | {}ms",
                        requestId, req.getMethod(), req.getPath(), status, elapsed);
            }
        }));
    }
}
