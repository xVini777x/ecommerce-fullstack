package com.portfolio.ecommerce;

import com.portfolio.ecommerce.cart.CartService;
import com.portfolio.ecommerce.cart.dto.AddCartItemRequest;
import com.portfolio.ecommerce.cart.dto.CartResponse;
import com.portfolio.ecommerce.catalog.product.ProductService;
import com.portfolio.ecommerce.catalog.product.dto.ProductResponse;
import com.portfolio.ecommerce.common.dto.PageResponse;
import com.portfolio.ecommerce.order.OrderService;
import com.portfolio.ecommerce.order.OrderStatus;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import com.portfolio.ecommerce.payment.PaymentService;
import com.portfolio.ecommerce.security.auth.AuthResult;
import com.portfolio.ecommerce.security.auth.AuthService;
import com.portfolio.ecommerce.security.auth.LoginResult;
import com.portfolio.ecommerce.security.auth.dto.LoginRequest;
import com.portfolio.ecommerce.security.auth.dto.RegisterRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("test")
class EcommerceApiApplicationTests {

    @Autowired
    private AuthService authService;

    @Autowired
    private ProductService productService;

    @Autowired
    private CartService cartService;

    @Autowired
    private OrderService orderService;

    @Autowired
    private PaymentService paymentService;

    @Test
    void shouldCompletePurchaseFlow() {
        AuthResult registered = authService.register(
                new RegisterRequest("John Doe", "john.doe@example.com", "secret123"));
        assertNotNull(registered.response().token());
        assertNotNull(registered.refreshToken());
        assertEquals("CUSTOMER", registered.response().role());

        LoginResult loginResult = authService.login(
                new LoginRequest("john.doe@example.com", "secret123"));
        assertFalse(loginResult.mfaRequired());
        AuthResult loggedIn = loginResult.auth();
        assertNotNull(loggedIn.response().token());
        assertNotNull(loggedIn.refreshToken());

        PageResponse<ProductResponse> products = productService.search(
                null, null, PageRequest.of(0, 5, Sort.by("name")));
        assertTrue(products.totalElements() >= 7);
        ProductResponse product = products.content().get(0);

        CartResponse cart = cartService.addItem(
                "john.doe@example.com", new AddCartItemRequest(product.id(), 2));
        assertEquals(2, cart.totalItems());
        assertEquals(0, cart.total().compareTo(
                product.price().multiply(BigDecimal.valueOf(2))));

        OrderResponse order = orderService.checkout("john.doe@example.com");
        assertEquals(OrderStatus.PENDING, order.status());
        assertEquals(1, order.items().size());

        OrderResponse paid = paymentService.pay("john.doe@example.com", order.id());
        assertEquals(OrderStatus.PAID, paid.status());
    }
}
