-- Seed data: categories and products

INSERT INTO categories (name, slug, description, created_at, updated_at) VALUES
('Eletrônicos', 'eletronicos', 'Smartphones, notebooks e acessórios', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Livros', 'livros', 'Livros técnicos e de ficção', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Roupas', 'roupas', 'Vestuário em geral', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Casa e Decoração', 'casa-e-decoracao', 'Itens para a sua casa', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO products (name, description, sku, price, stock_quantity, version, category_id, created_at, updated_at) VALUES
('Smartphone X 128GB', 'Smartphone top de linha com câmera tripla', 'SKU-0001', 3499.90, 25, 0, (SELECT id FROM categories WHERE slug = 'eletronicos'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Notebook Dev 16GB', 'Notebook leve ideal para desenvolvimento', 'SKU-0002', 5999.00, 10, 0, (SELECT id FROM categories WHERE slug = 'eletronicos'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Fone Bluetooth', 'Fone sem fio com cancelamento de ruído', 'SKU-0003', 399.90, 50, 0, (SELECT id FROM categories WHERE slug = 'eletronicos'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Clean Code', 'Boas práticas de programação', 'SKU-0004', 89.90, 40, 0, (SELECT id FROM categories WHERE slug = 'livros'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Design Patterns', 'Padrões de projeto orientados a objetos', 'SKU-0005', 129.90, 30, 0, (SELECT id FROM categories WHERE slug = 'livros'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Camiseta Básica', 'Camiseta 100% algodão', 'SKU-0006', 49.90, 100, 0, (SELECT id FROM categories WHERE slug = 'roupas'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
('Luminária de Mesa', 'Luminária LED com ajuste de intensidade', 'SKU-0007', 119.90, 20, 0, (SELECT id FROM categories WHERE slug = 'casa-e-decoracao'), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
