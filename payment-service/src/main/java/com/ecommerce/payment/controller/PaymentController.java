package com.ecommerce.payment.controller;

import com.ecommerce.payment.domain.PaymentTransaction;
import com.ecommerce.payment.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.UUID;

@RestController
@RequestMapping("/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentRepository paymentRepository;

    @GetMapping
    public Flux<PaymentTransaction> listTransactions() {
        return paymentRepository.findAll();
    }

    @GetMapping("/order/{orderId}")
    public Mono<ResponseEntity<PaymentTransaction>> getByOrderId(@PathVariable UUID orderId) {
        return paymentRepository.findByOrderId(orderId)
                .map(ResponseEntity::ok)
                .defaultIfEmpty(ResponseEntity.notFound().build());
    }
}
