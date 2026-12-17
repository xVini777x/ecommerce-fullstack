package com.portfolio.ecommerce.payment;

import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import com.portfolio.ecommerce.order.Order;
import com.portfolio.ecommerce.order.OrderMapper;
import com.portfolio.ecommerce.order.OrderRepository;
import com.portfolio.ecommerce.order.OrderStatus;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import com.portfolio.ecommerce.order.event.OrderStatusChangedEvent;
import com.portfolio.ecommerce.order.event.PaymentProcessedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Simulated payment gateway. In a real system this would delegate to an
 * external provider (Stripe, PagSeguro, etc.) and handle callbacks/idempotency.
 */
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final OrderRepository orderRepository;
    private final OrderMapper orderMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public OrderResponse pay(String email, Long orderId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));

        if (!order.getUser().getEmail().equalsIgnoreCase(email)) {
            throw new AccessDeniedException("You do not have access to this order");
        }
        if (order.getStatus() != OrderStatus.PENDING) {
            throw new BusinessException(
                    "Only PENDING orders can be paid. Current status: " + order.getStatus());
        }

        order.setStatus(OrderStatus.PAID);
        eventPublisher.publishEvent(new PaymentProcessedEvent(order.getId(), order.getTotal()));
        eventPublisher.publishEvent(
                new OrderStatusChangedEvent(order.getId(), OrderStatus.PENDING, OrderStatus.PAID));

        return orderMapper.toResponse(order);
    }
}
