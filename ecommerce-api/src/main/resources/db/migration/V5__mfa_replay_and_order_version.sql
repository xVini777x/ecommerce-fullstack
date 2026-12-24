-- Hardening de MFA e concorrência de pedidos:
-- * totp_last_used_step impede replay do mesmo código TOTP na janela de 90s.
-- * version aplica optimistic locking também ao pedido (além do Product).
ALTER TABLE users ADD COLUMN totp_last_used_step BIGINT;
ALTER TABLE orders ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
