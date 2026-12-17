package com.portfolio.ecommerce.catalog.product;

import com.portfolio.ecommerce.catalog.category.Category;
import com.portfolio.ecommerce.catalog.category.CategoryRepository;
import com.portfolio.ecommerce.catalog.product.dto.ProductRequest;
import com.portfolio.ecommerce.catalog.product.dto.ProductResponse;
import com.portfolio.ecommerce.catalog.product.dto.ProductStatsResponse;
import com.portfolio.ecommerce.common.dto.PageResponse;
import com.portfolio.ecommerce.common.exception.DuplicateResourceException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProductService {

    private static final int LOW_STOCK_THRESHOLD = 5;

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductMapper productMapper;

    @Transactional(readOnly = true)
    @Cacheable(
            cacheNames = "products",
            key = "'search:' + (#categoryId != null ? #categoryId : 'all') + ':'"
                    + " + (#name != null ? #name : '') + ':'"
                    + " + #pageable.pageNumber + ':' + #pageable.pageSize + ':' + #pageable.sort"
    )
    public PageResponse<ProductResponse> search(Long categoryId, String name, Pageable pageable) {
        Specification<Product> spec = (root, query, cb) -> cb.conjunction();
        if (categoryId != null) {
            spec = spec.and((root, query, cb) ->
                    cb.equal(root.get("category").get("id"), categoryId));
        }
        if (name != null && !name.isBlank()) {
            String pattern = "%" + name.trim().toLowerCase() + "%";
            spec = spec.and((root, query, cb) ->
                    cb.like(cb.lower(root.get("name")), pattern));
        }

        Page<ProductResponse> page = productRepository.findAll(spec, pageable)
                .map(productMapper::toResponse);
        return PageResponse.from(page);
    }

    @Transactional(readOnly = true)
    @Cacheable(cacheNames = "product", key = "#id")
    public ProductResponse findById(Long id) {
        return productMapper.toResponse(getEntity(id));
    }

    @Transactional(readOnly = true)
    public ProductStatsResponse getStats() {
        return new ProductStatsResponse(
                productRepository.count(),
                productRepository.countByStockQuantityBetween(1, LOW_STOCK_THRESHOLD),
                productRepository.countByStockQuantity(0)
        );
    }

    @Transactional
    @CacheEvict(cacheNames = {"products", "product"}, allEntries = true)
    public ProductResponse create(ProductRequest request) {
        String sku = request.sku().trim().toUpperCase();
        if (productRepository.existsBySku(sku)) {
            throw new DuplicateResourceException("Product SKU already exists: " + sku);
        }
        Product product = new Product();
        applyRequest(product, request, sku);
        return productMapper.toResponse(productRepository.save(product));
    }

    @Transactional
    @CacheEvict(cacheNames = {"products", "product"}, allEntries = true)
    public ProductResponse update(Long id, ProductRequest request) {
        Product product = getEntity(id);
        String sku = request.sku().trim().toUpperCase();
        if (productRepository.existsBySkuAndIdNot(sku, id)) {
            throw new DuplicateResourceException("Product SKU already exists: " + sku);
        }
        applyRequest(product, request, sku);
        return productMapper.toResponse(product);
    }

    @Transactional
    @CacheEvict(cacheNames = {"products", "product"}, allEntries = true)
    public void delete(Long id) {
        productRepository.delete(getEntity(id));
    }

    private void applyRequest(Product product, ProductRequest request, String sku) {
        Category category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("Category", request.categoryId()));
        product.setName(request.name().trim());
        product.setDescription(request.description());
        product.setSku(sku);
        product.setPrice(request.price());
        product.setStockQuantity(request.stockQuantity());
        product.setCategory(category);
    }

    private Product getEntity(Long id) {
        return productRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product", id));
    }
}
