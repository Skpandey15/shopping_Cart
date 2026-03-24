package com.ecommerce.order.controller;

import com.ecommerce.order.domain.Order;
import com.ecommerce.order.dto.CreateOrderRequest;
import com.ecommerce.order.repository.OrderRepository;
import com.ecommerce.order.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;
    private final OrderRepository orderRepository;

    @PostMapping
    public Mono<ResponseEntity<Map<String, Object>>> createOrder(@Valid @RequestBody CreateOrderRequest req) {
        return orderService.createOrder(req)
                .map(order -> ResponseEntity.status(HttpStatus.ACCEPTED)
                        .body(Map.of(
                                "message", "Order received — processing",
                                "orderId", order.getOrderId(),
                                "status",  order.getStatus()
                        )));
    }

    @GetMapping("/{orderId}")
    public Mono<ResponseEntity<Order>> getOrder(@PathVariable UUID orderId) {
        return orderRepository.findById(orderId)
                .map(ResponseEntity::ok)
                .defaultIfEmpty(ResponseEntity.notFound().build());
    }

    @GetMapping
    public Flux<Order> listOrders() {
        return orderRepository.findAll();
    }
}
