package com.portfolio.ecommerce.order.event;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * In-process domain event listeners. In a microservice architecture these
 * would be replaced by a message broker (RabbitMQ/Kafka) publisher.
 */
@Slf4j
@Component
public class OrderEventListener {

    @EventListener
    public void onOrderCreated(OrderCreatedEvent event) {
        log.info("Order created: id={}, user={}, total={}",
                event.orderId(), event.userEmail(), event.total());
    }

    @EventListener
    public void onPaymentProcessed(PaymentProcessedEvent event) {
        log.info("Payment processed: orderId={}, amount={}", event.orderId(), event.amount());
    }

    @EventListener
    public void onOrderStatusChanged(OrderStatusChangedEvent event) {
        log.info("Order status changed: orderId={}, {} -> {}",
                event.orderId(), event.oldStatus(), event.newStatus());
    }
}
