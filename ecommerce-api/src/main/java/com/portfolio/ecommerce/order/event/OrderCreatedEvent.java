package com.portfolio.ecommerce.order.event;

import java.math.BigDecimal;

public record OrderCreatedEvent(Long orderId, String userEmail, BigDecimal total) {
}
