package com.portfolio.ecommerce.order;

import com.portfolio.ecommerce.common.dto.PageResponse;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import com.portfolio.ecommerce.order.dto.UpdateOrderStatusRequest;
import com.portfolio.ecommerce.payment.PaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
@Tag(name = "Orders", description = "Checkout, order history, payments and status management")
public class OrderController {

    private final OrderService orderService;
    private final PaymentService paymentService;

    @Operation(summary = "Checkout the current user's cart, creating an order")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse checkout(@AuthenticationPrincipal UserDetails userDetails) {
        return orderService.checkout(userDetails.getUsername());
    }

    @Operation(summary = "List the current user's orders")
    @GetMapping
    public PageResponse<OrderResponse> getOrders(
            @AuthenticationPrincipal UserDetails userDetails,
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable) {
        return orderService.getOrders(userDetails.getUsername(), pageable);
    }

    @Operation(summary = "Get an order by id (owner only)")
    @GetMapping("/{id}")
    public OrderResponse getOrder(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long id) {
        return orderService.getOrder(userDetails.getUsername(), id);
    }

    @Operation(summary = "Pay for a PENDING order (simulated payment gateway)")
    @PostMapping("/{id}/pay")
    public OrderResponse pay(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable Long id) {
        return paymentService.pay(userDetails.getUsername(), id);
    }

    @Operation(summary = "Update an order status (admin only)")
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public OrderResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateOrderStatusRequest request) {
        return orderService.updateStatus(id, request);
    }
}
