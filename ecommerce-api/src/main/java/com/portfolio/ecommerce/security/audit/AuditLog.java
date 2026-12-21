package com.portfolio.ecommerce.security.audit;

import com.portfolio.ecommerce.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Evento de segurança persistido (trilha de auditoria). Registra ações
 * sensíveis de autenticação/MFA com o ator e um detalhe opcional, permitindo
 * auditoria e detecção de uso indevido mesmo após o log de stdout ser rotacionado.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "audit_log")
public class AuditLog extends BaseEntity {

    @Column(nullable = false, length = 50)
    private String action;

    @Column(name = "actor_email", nullable = false, length = 180)
    private String actorEmail;

    @Column(length = 1000)
    private String details;
}
