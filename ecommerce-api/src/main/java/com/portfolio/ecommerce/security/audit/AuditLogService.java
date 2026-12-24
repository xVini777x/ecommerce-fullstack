package com.portfolio.ecommerce.security.audit;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Registra eventos de segurança de forma persistente, fora do log de stdout.
 * Cada registro usa uma transação própria ({@code REQUIRES_NEW}) para sobreviver
 * a um eventual rollback da transação de negócio (ex.: falha de login).
 */
@Service
@RequiredArgsConstructor
public class AuditLogService {

    public static final String LOGIN_SUCCESS = "LOGIN_SUCCESS";
    public static final String LOGIN_FAILURE = "LOGIN_FAILURE";
    public static final String TOKEN_REFRESH = "TOKEN_REFRESH";
    public static final String MFA_ENROLL_REQUESTED = "MFA_ENROLL_REQUESTED";
    public static final String MFA_ENABLED = "MFA_ENABLED";
    public static final String MFA_VERIFY_SUCCESS = "MFA_VERIFY_SUCCESS";
    public static final String MFA_VERIFY_FAILURE = "MFA_VERIFY_FAILURE";
    public static final String MFA_DISABLED = "MFA_DISABLED";
    public static final String MFA_DISABLE_FAILURE = "MFA_DISABLE_FAILURE";

    private final AuditLogRepository repository;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String action, String actorEmail, String details) {
        AuditLog entry = new AuditLog();
        entry.setAction(action);
        entry.setActorEmail(actorEmail);
        entry.setDetails(details);
        repository.save(entry);
    }
}
