package com.portfolio.ecommerce.order;

import com.portfolio.ecommerce.cart.Cart;
import com.portfolio.ecommerce.cart.CartItem;
import com.portfolio.ecommerce.cart.CartRepository;
import com.portfolio.ecommerce.catalog.product.Product;
import com.portfolio.ecommerce.common.dto.PageResponse;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import com.portfolio.ecommerce.order.dto.UpdateOrderStatusRequest;
import com.portfolio.ecommerce.order.event.OrderCreatedEvent;
import com.portfolio.ecommerce.order.event.OrderStatusChangedEvent;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final CartRepository cartRepository;
    private final OrderMapper orderMapper;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    @CacheEvict(cacheNames = {"products", "product"}, allEntries = true)
    public OrderResponse checkout(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + email));

        Cart cart = cartRepository.findByUserId(user.getId())
                .orElseThrow(() -> new BusinessException("Cannot checkout an empty cart"));
        if (cart.getItems().isEmpty()) {
            throw new BusinessException("Cannot checkout an empty cart");
        }

        Order order = new Order();
        order.setUser(user);
        order.setStatus(OrderStatus.PENDING);
        order.setTotal(BigDecimal.ZERO);

        BigDecimal total = BigDecimal.ZERO;
        for (CartItem cartItem : cart.getItems()) {
            Product product = cartItem.getProduct();
            int quantity = cartItem.getQuantity();
            if (quantity > product.getStockQuantity()) {
                throw new BusinessException("Insufficient stock for '%s'. Available: %d"
                        .formatted(product.getName(), product.getStockQuantity()));
            }

            product.setStockQuantity(product.getStockQuantity() - quantity);

            OrderItem orderItem = new OrderItem();
            orderItem.setProduct(product);
            orderItem.setProductName(product.getName());
            orderItem.setUnitPrice(product.getPrice());
            orderItem.setQuantity(quantity);
            BigDecimal subtotal = product.getPrice().multiply(BigDecimal.valueOf(quantity));
            orderItem.setSubtotal(subtotal);
            order.addItem(orderItem);

            total = total.add(subtotal);
        }
        order.setTotal(total);

        Order savedOrder = orderRepository.save(order);

        cart.getItems().clear();
        cartRepository.save(cart);

        eventPublisher.publishEvent(new OrderCreatedEvent(savedOrder.getId(), user.getEmail(), total));
        return orderMapper.toResponse(savedOrder);
    }

    @Transactional(readOnly = true)
    public PageResponse<OrderResponse> getOrders(String email, Pageable pageable) {
        Page<OrderResponse> page = orderRepository.findByUserEmail(email, pageable)
                .map(orderMapper::toResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrder(String email, Long orderId) {
        Order order = findOrder(orderId);
        if (!order.getUser().getEmail().equalsIgnoreCase(email)) {
            throw new AccessDeniedException("You do not have access to this order");
        }
        return orderMapper.toResponse(order);
    }

    @Transactional
    @CacheEvict(cacheNames = {"products", "product"}, allEntries = true)
    public OrderResponse updateStatus(Long orderId, UpdateOrderStatusRequest request) {
        Order order = findOrder(orderId);
        OrderStatus currentStatus = order.getStatus();
        OrderStatus newStatus = request.status();

        if (!currentStatus.canTransitionTo(newStatus)) {
            throw new BusinessException(
                    "Invalid status transition from %s to %s".formatted(currentStatus, newStatus));
        }

        if (newStatus == OrderStatus.CANCELLED) {
            restockItems(order);
        }

        order.setStatus(newStatus);
        eventPublisher.publishEvent(
                new OrderStatusChangedEvent(order.getId(), currentStatus, newStatus));
        return orderMapper.toResponse(order);
    }

    private void restockItems(Order order) {
        for (OrderItem item : order.getItems()) {
            Product product = item.getProduct();
            product.setStockQuantity(product.getStockQuantity() + item.getQuantity());
        }
    }

    private Order findOrder(Long orderId) {
        return orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order", orderId));
    }
}
