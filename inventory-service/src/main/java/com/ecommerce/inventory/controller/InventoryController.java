package com.ecommerce.inventory.controller;

import com.ecommerce.inventory.domain.Product;
import com.ecommerce.inventory.repository.ProductRepository;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/inventory")
@RequiredArgsConstructor
public class InventoryController {

    private final ProductRepository productRepository;

    @GetMapping
    public Flux<Product> listProducts() {
        return productRepository.findAll();
    }

    @GetMapping("/{productId}")
    public Mono<ResponseEntity<Product>> getProduct(@PathVariable String productId) {
        return productRepository.findById(productId)
                .map(ResponseEntity::ok)
                .defaultIfEmpty(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{productId}/restock")
    public Mono<ResponseEntity<Object>> restock(@PathVariable String productId,
                                                @RequestBody RestockRequest request) {
        if (request.getQuantity() <= 0) {
            return Mono.just(ResponseEntity.badRequest()
                    .body((Object) Map.of("error", "Quantity must be positive")));
        }
        return productRepository.findById(productId)
                .flatMap(product -> {
                    product.setAvailableQty(product.getAvailableQty() + request.getQuantity());
                    product.setUpdatedAt(Instant.now());
                    return productRepository.save(product);
                })
                .map(saved -> ResponseEntity.ok((Object) saved))
                .defaultIfEmpty(ResponseEntity.notFound().build());
    }

    @Data
    static class RestockRequest {
        private int quantity;
    }
}
