package com.portfolio.ecommerce.catalog.category.dto;

import java.io.Serializable;

public record CategoryResponse(
        Long id,
        String name,
        String slug,
        String description
) implements Serializable {
}
