package com.portfolio.ecommerce.order.event;

import java.math.BigDecimal;

public record PaymentProcessedEvent(Long orderId, BigDecimal amount) {
}
