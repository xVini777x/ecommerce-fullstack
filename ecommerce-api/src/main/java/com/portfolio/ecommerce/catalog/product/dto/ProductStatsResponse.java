package com.portfolio.ecommerce.catalog.product.dto;

public record ProductStatsResponse(
        long total,
        long lowStock,
        long outOfStock
) {
}
