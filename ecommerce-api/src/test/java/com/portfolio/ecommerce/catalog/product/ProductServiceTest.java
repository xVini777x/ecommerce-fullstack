package com.portfolio.ecommerce.catalog.product;

import com.portfolio.ecommerce.catalog.category.Category;
import com.portfolio.ecommerce.catalog.category.CategoryRepository;
import com.portfolio.ecommerce.catalog.product.dto.ProductRequest;
import com.portfolio.ecommerce.catalog.product.dto.ProductResponse;
import com.portfolio.ecommerce.common.exception.DuplicateResourceException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private ProductMapper productMapper;

    @InjectMocks
    private ProductService productService;

    @Test
    void shouldThrowWhenSkuAlreadyExists() {
        ProductRequest request = new ProductRequest(
                "Notebook", "desc", "sku-1", new BigDecimal("100.00"), 5, 1L);
        when(productRepository.existsBySku("SKU-1")).thenReturn(true);

        assertThrows(DuplicateResourceException.class, () -> productService.create(request));
        verify(productRepository, never()).save(any());
    }

    @Test
    void shouldThrowWhenProductNotFound() {
        when(productRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> productService.findById(99L));
    }

    @Test
    void shouldCreateProductSuccessfully() {
        ProductRequest request = new ProductRequest(
                "Notebook", "desc", "sku-2", new BigDecimal("2500.00"), 10, 1L);
        Category category = new Category();
        category.setId(1L);
        category.setName("Eletrônicos");

        ProductResponse expected = new ProductResponse(
                10L, "Notebook", "desc", "SKU-2", new BigDecimal("2500.00"), 10,
                1L, "Eletrônicos", null, null);

        when(productRepository.existsBySku("SKU-2")).thenReturn(false);
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));
        when(productRepository.save(any(Product.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(productMapper.toResponse(any(Product.class))).thenReturn(expected);

        ProductResponse result = productService.create(request);

        assertEquals("SKU-2", result.sku());
        assertEquals(10, result.stockQuantity());
        verify(productRepository).save(any(Product.class));
    }
}
