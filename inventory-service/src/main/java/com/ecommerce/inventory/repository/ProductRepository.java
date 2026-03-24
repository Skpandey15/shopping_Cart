package com.ecommerce.inventory.repository;

import com.ecommerce.inventory.domain.Product;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;

import java.util.List;

public interface ProductRepository extends ReactiveCrudRepository<Product, String> {

    @Query("SELECT * FROM products WHERE product_id IN (:ids)")
    Flux<Product> findAllByProductIdIn(List<String> ids);
}
