package com.portfolio.ecommerce.cart;

import com.portfolio.ecommerce.cart.dto.AddCartItemRequest;
import com.portfolio.ecommerce.cart.dto.CartItemResponse;
import com.portfolio.ecommerce.cart.dto.CartResponse;
import com.portfolio.ecommerce.cart.dto.UpdateCartItemRequest;
import com.portfolio.ecommerce.catalog.product.Product;
import com.portfolio.ecommerce.catalog.product.ProductRepository;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import com.portfolio.ecommerce.security.user.User;
import com.portfolio.ecommerce.security.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CartService {

    private final CartRepository cartRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;

    @Transactional
    public CartResponse getCart(String email) {
        return toResponse(getOrCreateCart(email));
    }

    @Transactional
    public CartResponse addItem(String email, AddCartItemRequest request) {
        Cart cart = getOrCreateCart(email);
        Product product = productRepository.findById(request.productId())
                .orElseThrow(() -> new ResourceNotFoundException("Product", request.productId()));

        CartItem existingItem = cart.getItems().stream()
                .filter(item -> item.getProduct().getId().equals(product.getId()))
                .findFirst()
                .orElse(null);

        int newQuantity = request.quantity() + (existingItem != null ? existingItem.getQuantity() : 0);
        if (newQuantity > product.getStockQuantity()) {
            throw new BusinessException("Insufficient stock for '%s'. Available: %d"
                    .formatted(product.getName(), product.getStockQuantity()));
        }

        if (existingItem != null) {
            existingItem.setQuantity(newQuantity);
        } else {
            CartItem item = new CartItem();
            item.setProduct(product);
            item.setQuantity(request.quantity());
            cart.addItem(item);
        }

        cartRepository.save(cart);
        return toResponse(cart);
    }

    @Transactional
    public CartResponse updateItem(String email, Long itemId, UpdateCartItemRequest request) {
        Cart cart = getOrCreateCart(email);
        CartItem item = findItem(cart, itemId);

        if (request.quantity() <= 0) {
            cart.removeItem(item);
        } else {
            Product product = item.getProduct();
            if (request.quantity() > product.getStockQuantity()) {
                throw new BusinessException("Insufficient stock for '%s'. Available: %d"
                        .formatted(product.getName(), product.getStockQuantity()));
            }
            item.setQuantity(request.quantity());
        }

        cartRepository.save(cart);
        return toResponse(cart);
    }

    @Transactional
    public CartResponse removeItem(String email, Long itemId) {
        Cart cart = getOrCreateCart(email);
        CartItem item = findItem(cart, itemId);
        cart.removeItem(item);
        cartRepository.save(cart);
        return toResponse(cart);
    }

    @Transactional
    public void clearCart(String email) {
        Cart cart = getOrCreateCart(email);
        cart.getItems().clear();
        cartRepository.save(cart);
    }

    private Cart getOrCreateCart(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found: " + email));
        return cartRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    Cart cart = new Cart();
                    cart.setUser(user);
                    return cartRepository.save(cart);
                });
    }

    private CartItem findItem(Cart cart, Long itemId) {
        return cart.getItems().stream()
                .filter(item -> item.getId().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Cart item", itemId));
    }

    private CartResponse toResponse(Cart cart) {
        List<CartItemResponse> itemResponses = new ArrayList<>(cart.getItems().size());
        BigDecimal total = BigDecimal.ZERO;
        int totalItems = 0;
        for (CartItem item : cart.getItems()) {
            CartItemResponse itemResponse = toItemResponse(item);
            itemResponses.add(itemResponse);
            total = total.add(itemResponse.subtotal());
            totalItems += itemResponse.quantity();
        }
        return new CartResponse(cart.getId(), itemResponses, total, totalItems);
    }

    private CartItemResponse toItemResponse(CartItem item) {
        Product product = item.getProduct();
        BigDecimal unitPrice = product.getPrice();
        BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(item.getQuantity()));
        return new CartItemResponse(
                item.getId(),
                product.getId(),
                product.getName(),
                unitPrice,
                item.getQuantity(),
                subtotal
        );
    }
}
