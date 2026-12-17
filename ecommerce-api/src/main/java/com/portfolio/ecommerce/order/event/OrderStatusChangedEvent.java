package com.portfolio.ecommerce.order.event;

import com.portfolio.ecommerce.order.OrderStatus;

public record OrderStatusChangedEvent(Long orderId, OrderStatus oldStatus, OrderStatus newStatus) {
}
