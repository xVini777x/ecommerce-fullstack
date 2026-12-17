package com.portfolio.ecommerce.order;

import com.portfolio.ecommerce.cart.Cart;
import com.portfolio.ecommerce.cart.CartItem;
import com.portfolio.ecommerce.cart.CartRepository;
import com.portfolio.ecommerce.catalog.product.Product;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import com.portfolio.ecommerce.order.dto.UpdateOrderStatusRequest;
import com.portfolio.ecommerce.order.event.OrderCreatedEvent;
import com.portfolio.ecommerce.security.user.Role;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private CartRepository cartRepository;

    @Mock
    private OrderMapper orderMapper;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    @InjectMocks
    private OrderService orderService;

    @Test
    void checkoutShouldCreateOrderAndDecreaseStock() {
        User user = new User();
        user.setId(1L);
        user.setName("John");
        user.setEmail("john@example.com");
        user.setPassword("hash");
        user.setRole(Role.CUSTOMER);

        Product product = new Product();
        product.setId(10L);
        product.setName("Notebook");
        product.setPrice(new BigDecimal("2500.00"));
        product.setStockQuantity(10);

        Cart cart = new Cart();
        cart.setId(5L);
        cart.setUser(user);
        CartItem cartItem = new CartItem();
        cartItem.setId(50L);
        cartItem.setProduct(product);
        cartItem.setQuantity(2);
        cart.addItem(cartItem);

        when(userRepository.findByEmail("john@example.com")).thenReturn(Optional.of(user));
        when(cartRepository.findByUserId(1L)).thenReturn(Optional.of(cart));
        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> {
            Order order = invocation.getArgument(0);
            order.setId(100L);
            return order;
        });
        when(orderMapper.toResponse(any(Order.class)))
                .thenReturn(new OrderResponse(100L, "john@example.com", OrderStatus.PENDING,
                        new BigDecimal("5000.00"), null, null, null));

        OrderResponse response = orderService.checkout("john@example.com");

        assertEquals(100L, response.id());
        assertEquals(8, product.getStockQuantity(), "Stock should be decreased by the ordered quantity");
        assertTrue(cart.getItems().isEmpty(), "Cart should be cleared after checkout");

        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        Order savedOrder = orderCaptor.getValue();
        assertEquals(OrderStatus.PENDING, savedOrder.getStatus());
        assertEquals(new BigDecimal("5000.00"), savedOrder.getTotal());
        assertEquals(1, savedOrder.getItems().size());

        verify(eventPublisher).publishEvent(any(OrderCreatedEvent.class));
        verify(cartRepository).save(cart);
    }

    @Test
    void checkoutShouldFailWhenCartIsEmpty() {
        User user = new User();
        user.setId(1L);
        user.setEmail("john@example.com");
        Cart cart = new Cart();
        cart.setId(5L);
        cart.setUser(user);

        when(userRepository.findByEmail("john@example.com")).thenReturn(Optional.of(user));
        when(cartRepository.findByUserId(1L)).thenReturn(Optional.of(cart));

        assertThrows(BusinessException.class, () -> orderService.checkout("john@example.com"));
    }

    @Test
    void updateStatusShouldRejectInvalidTransition() {
        Order order = new Order();
        order.setId(100L);
        order.setStatus(OrderStatus.DELIVERED);

        when(orderRepository.findById(100L)).thenReturn(Optional.of(order));

        UpdateOrderStatusRequest request = new UpdateOrderStatusRequest(OrderStatus.PENDING);
        assertThrows(BusinessException.class, () -> orderService.updateStatus(100L, request));
    }
}
