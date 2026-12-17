package com.portfolio.ecommerce.catalog.category;

import com.portfolio.ecommerce.catalog.category.dto.CategoryRequest;
import com.portfolio.ecommerce.catalog.category.dto.CategoryResponse;
import com.portfolio.ecommerce.catalog.product.ProductRepository;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.DuplicateResourceException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;

    @Transactional(readOnly = true)
    @Cacheable(cacheNames = "categories", key = "'all'")
    public List<CategoryResponse> findAll() {
        List<Category> categories = categoryRepository.findAll(Sort.by(Sort.Direction.ASC, "name"));
        List<CategoryResponse> responses = new ArrayList<>(categories.size());
        for (Category category : categories) {
            responses.add(toResponse(category));
        }
        return responses;
    }

    @Transactional(readOnly = true)
    @Cacheable(cacheNames = "categories", key = "#id")
    public CategoryResponse findById(Long id) {
        return toResponse(getEntity(id));
    }

    @Transactional
    @CacheEvict(cacheNames = "categories", allEntries = true)
    public CategoryResponse create(CategoryRequest request) {
        String name = request.name().trim();
        if (categoryRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Category already exists: " + name);
        }
        Category category = new Category();
        category.setName(name);
        category.setSlug(generateUniqueSlug(name, null));
        category.setDescription(request.description());
        return toResponse(categoryRepository.save(category));
    }

    @Transactional
    @CacheEvict(cacheNames = "categories", allEntries = true)
    public CategoryResponse update(Long id, CategoryRequest request) {
        Category category = getEntity(id);
        String name = request.name().trim();
        if (!category.getName().equalsIgnoreCase(name) && categoryRepository.existsByNameIgnoreCase(name)) {
            throw new DuplicateResourceException("Category already exists: " + name);
        }
        category.setName(name);
        category.setSlug(generateUniqueSlug(name, category.getId()));
        category.setDescription(request.description());
        return toResponse(category);
    }

    @Transactional
    @CacheEvict(cacheNames = "categories", allEntries = true)
    public void delete(Long id) {
        Category category = getEntity(id);
        if (productRepository.existsByCategoryId(id)) {
            throw new BusinessException("Cannot delete a category that has associated products");
        }
        categoryRepository.delete(category);
    }

    private Category getEntity(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category", id));
    }

    private String generateUniqueSlug(String name, Long excludeId) {
        String base = slugify(name);
        String slug = base;
        int suffix = 1;
        while (excludeId == null
                ? categoryRepository.existsBySlug(slug)
                : categoryRepository.existsBySlugAndIdNot(slug, excludeId)) {
            slug = base + "-" + (++suffix);
        }
        return slug;
    }

    private String slugify(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");
        return normalized.toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
    }

    private CategoryResponse toResponse(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getSlug(),
                category.getDescription()
        );
    }
}
