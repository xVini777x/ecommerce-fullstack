import { categoryVisual, productVisual } from './product-visual';

const FALLBACK_GRADIENT = 'from-slate-600 via-slate-800 to-slate-950';

describe('product visuals', () => {
  it('maps category names and slugs including accents', () => {
    expect(categoryVisual('Eletrônicos').emoji).toBe('🎧');
    expect(categoryVisual('eletronicos').gradient).toContain('indigo');
    expect(categoryVisual('Livros').emoji).toBe('📚');
    expect(categoryVisual('Roupas').emoji).toBe('👕');
    expect(categoryVisual('Vestuário').emoji).toBe('👕');
    expect(categoryVisual('Casa e Decoração').emoji).toBe('💡');
    expect(categoryVisual('Decoração').gradient).toContain('sky');
    expect(categoryVisual('Desconhecida').gradient).toBe(FALLBACK_GRADIENT);
    expect(categoryVisual(null).gradient).toBe(FALLBACK_GRADIENT);
  });

  it('maps product names before falling back to the category', () => {
    expect(productVisual('Notebook Dev 16GB').emoji).toBe('💻');
    expect(productVisual('Laptop Gamer').emoji).toBe('💻');
    expect(productVisual('Smartphone X').emoji).toBe('📱');
    expect(productVisual('Celular Y').emoji).toBe('📱');
    expect(productVisual('Phone Z').emoji).toBe('📱');
    expect(productVisual('Fone Bluetooth').emoji).toBe('🎧');
    expect(productVisual('Headset USB').emoji).toBe('🎧');
    expect(productVisual('Headphone Studio').emoji).toBe('📱');
    expect(productVisual('Clean Code').emoji).toBe('📗');
    expect(productVisual('Design Patterns').emoji).toBe('📐');
    expect(productVisual('Pattern Matching').emoji).toBe('📐');
    expect(productVisual('Camiseta Básica').emoji).toBe('👕');
    expect(productVisual('Camisa Polo').emoji).toBe('👕');
    expect(productVisual('Shirt Basic').emoji).toBe('👕');
    expect(productVisual('Luminária de Mesa').emoji).toBe('💡');
    expect(productVisual('Lamp Desk').emoji).toBe('💡');
    expect(productVisual('Abajur').emoji).toBe('💡');
    expect(productVisual('Livro de Receitas').emoji).toBe('📚');
    expect(productVisual('Book Cover').emoji).toBe('📚');
    expect(productVisual('Tênis Runner').emoji).toBe('👟');
    expect(productVisual('Sapato Social').emoji).toBe('👟');
    expect(productVisual('Bike MTB').emoji).toBe('👟');
    expect(productVisual('Relógio Digital').emoji).toBe('⌚');
    expect(productVisual('Smart Watch').emoji).toBe('⌚');
    expect(productVisual('Câmera Mirrorless').emoji).toBe('📷');
    expect(productVisual('TV 4K').emoji).toBe('📺');
  });

  it('uses the category visual or fallback for unknown products', () => {
    expect(productVisual('Produto Genérico', 'Eletrônicos').emoji).toBe('🎧');
    expect(productVisual('Produto Genérico').gradient).toBe(FALLBACK_GRADIENT);
    expect(productVisual(null, null).emoji).toBe('🛍️');
  });
});
