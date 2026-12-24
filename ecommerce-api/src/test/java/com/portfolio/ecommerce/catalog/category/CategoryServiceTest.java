package com.portfolio.ecommerce.catalog.category;

import com.portfolio.ecommerce.catalog.category.dto.CategoryRequest;
import com.portfolio.ecommerce.catalog.category.dto.CategoryResponse;
import com.portfolio.ecommerce.catalog.product.ProductRepository;
import com.portfolio.ecommerce.common.exception.BusinessException;
import com.portfolio.ecommerce.common.exception.DuplicateResourceException;
import com.portfolio.ecommerce.common.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CategoryServiceTest {

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private ProductRepository productRepository;

    @InjectMocks
    private CategoryService categoryService;

    @Test
    void findAllMapsEntitiesSortedByName() {
        Category a = category(1L, "Casa e Decoração", "casa-e-decoracao", "Itens para casa");
        Category b = category(2L, "Eletrônicos", "eletronicos", null);
        when(categoryRepository.findAll(Sort.by(Sort.Direction.ASC, "name"))).thenReturn(List.of(a, b));

        List<CategoryResponse> responses = categoryService.findAll();

        assertEquals(2, responses.size());
        assertEquals("Casa e Decoração", responses.get(0).name());
        assertEquals("eletronicos", responses.get(1).slug());
    }

    @Test
    void findByIdReturnsMappedCategoryOrThrowsWhenMissing() {
        Category category = category(1L, "Livros", "livros", "Descrição");
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(category));

        CategoryResponse response = categoryService.findById(1L);

        assertEquals(1L, response.id());
        assertEquals("livros", response.slug());

        when(categoryRepository.findById(99L)).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> categoryService.findById(99L));
    }

    @Test
    void createNormalizesSlugAndRejectsDuplicates() {
        when(categoryRepository.existsByNameIgnoreCase("Casa & Decoração")).thenReturn(false);
        when(categoryRepository.existsBySlug("casa-decoracao")).thenReturn(false);
        when(categoryRepository.save(any(Category.class))).thenAnswer(invocation -> {
            Category saved = invocation.getArgument(0);
            saved.setId(10L);
            return saved;
        });

        CategoryResponse response = categoryService.create(
                new CategoryRequest("  Casa & Decoração  ", "Itens para casa"));

        assertEquals(10L, response.id());
        assertEquals("Casa & Decoração", response.name());
        assertEquals("casa-decoracao", response.slug());
        assertEquals("Itens para casa", response.description());

        when(categoryRepository.existsByNameIgnoreCase("Livros")).thenReturn(true);
        assertThrows(DuplicateResourceException.class,
                () -> categoryService.create(new CategoryRequest("Livros", null)));
    }

    @Test
    void createAppendsNumericSuffixWhenSlugIsTaken() {
        when(categoryRepository.existsByNameIgnoreCase("Livros")).thenReturn(false);
        when(categoryRepository.existsBySlug("livros")).thenReturn(true);
        when(categoryRepository.existsBySlug("livros-2")).thenReturn(false);
        when(categoryRepository.save(any(Category.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CategoryResponse response = categoryService.create(new CategoryRequest("Livros", null));

        assertEquals("livros-2", response.slug());
    }

    @Test
    void updateChangesFieldsAndRejectsNameConflicts() {
        Category existing = category(5L, "Roupas", "roupas", "Antigo");
        when(categoryRepository.findById(5L)).thenReturn(Optional.of(existing));
        when(categoryRepository.existsBySlugAndIdNot("moda-verao", 5L)).thenReturn(false);

        CategoryResponse response = categoryService.update(
                5L, new CategoryRequest("Moda Verão", "Novo"));

        assertEquals("Moda Verão", response.name());
        assertEquals("moda-verao", response.slug());
        assertEquals("Novo", response.description());

        when(categoryRepository.existsByNameIgnoreCase("Livros")).thenReturn(true);
        assertThrows(DuplicateResourceException.class,
                () -> categoryService.update(5L, new CategoryRequest("Livros", null)));
    }

    @Test
    void updateKeepsUniqueSlugWhenNameIsUnchanged() {
        Category existing = category(5L, "Livros", "livros", null);
        when(categoryRepository.findById(5L)).thenReturn(Optional.of(existing));
        when(categoryRepository.existsBySlugAndIdNot("livros", 5L)).thenReturn(false);

        CategoryResponse response = categoryService.update(5L, new CategoryRequest("livros", "Atualizado"));

        assertEquals("livros", response.slug());
        assertEquals("Atualizado", response.description());
    }

    @Test
    void deleteRemovesUnusedCategoryAndBlocksCategoriesWithProducts() {
        Category category = category(7L, "Esportes", "esportes", null);
        when(categoryRepository.findById(7L)).thenReturn(Optional.of(category));
        when(productRepository.existsByCategoryId(7L)).thenReturn(false);

        categoryService.delete(7L);

        verify(categoryRepository).delete(category);

        when(productRepository.existsByCategoryId(7L)).thenReturn(true);
        assertThrows(BusinessException.class, () -> categoryService.delete(7L));
        verify(categoryRepository, times(1)).delete(category);
    }

    @Test
    void deleteThrowsWhenCategoryDoesNotExist() {
        when(categoryRepository.findById(anyLong())).thenReturn(Optional.empty());
        assertThrows(ResourceNotFoundException.class, () -> categoryService.delete(404L));
    }

    private Category category(Long id, String name, String slug, String description) {
        Category category = new Category();
        category.setId(id);
        category.setName(name);
        category.setSlug(slug);
        category.setDescription(description);
        return category;
    }
}
