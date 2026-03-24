package com.ecommerce.inventory.domain;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

import java.util.UUID;

@Table("reservation_items")
@Getter @Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReservationItem {

    @Id
    private Long id;

    /** FK to reservations.reservation_id — R2DBC does not support @ManyToOne */
    private UUID reservationId;

    private String productId;

    private int quantity;
}
