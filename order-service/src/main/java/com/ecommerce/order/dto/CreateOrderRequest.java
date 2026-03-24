package com.ecommerce.order.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

@Data
public class CreateOrderRequest {

    @NotBlank
    private String customerId;

    @NotNull @DecimalMin("0.01")
    private BigDecimal totalAmount;

    @NotEmpty @Valid
    private List<OrderItemDto> items;

    @Data
    public static class OrderItemDto {
        @NotBlank  private String productId;
        @Min(1)    private int quantity;
        @DecimalMin("0.00") private BigDecimal unitPrice;
    }
}
