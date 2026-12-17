package com.portfolio.ecommerce.observability;

import com.portfolio.ecommerce.order.event.OrderCreatedEvent;
import com.portfolio.ecommerce.order.event.OrderStatusChangedEvent;
import com.portfolio.ecommerce.order.event.PaymentProcessedEvent;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.security.authentication.event.AbstractAuthenticationFailureEvent;
import org.springframework.security.authentication.event.AuthenticationSuccessEvent;
import org.springframework.stereotype.Component;

/**
 * Translates domain and security events into Micrometer counters, exposed via
 * the authenticated Prometheus actuator endpoint.
 */
@Component
@RequiredArgsConstructor
public class MetricsEventListener {

    private final MeterRegistry meterRegistry;

    @EventListener
    public void onOrderCreated(OrderCreatedEvent event) {
        meterRegistry.counter("ecommerce.orders.created").increment();
    }

    @EventListener
    public void onPaymentProcessed(PaymentProcessedEvent event) {
        meterRegistry.counter("ecommerce.payments.processed").increment();
    }

    @EventListener
    public void onOrderStatusChanged(OrderStatusChangedEvent event) {
        meterRegistry.counter("ecommerce.orders.status_changes",
                "from", event.oldStatus().name(),
                "to", event.newStatus().name()).increment();
    }

    @EventListener
    public void onAuthenticationSuccess(AuthenticationSuccessEvent event) {
        meterRegistry.counter("ecommerce.auth.attempts", "result", "success").increment();
    }

    @EventListener
    public void onAuthenticationFailure(AbstractAuthenticationFailureEvent event) {
        meterRegistry.counter("ecommerce.auth.attempts", "result", "failure").increment();
    }
}
