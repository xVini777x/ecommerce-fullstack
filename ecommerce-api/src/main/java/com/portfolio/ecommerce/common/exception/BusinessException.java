package com.portfolio.ecommerce.common.exception;

/**
 * Thrown when a request is syntactically valid but violates a business rule
 * (e.g. insufficient stock, invalid order status transition).
 */
public class BusinessException extends RuntimeException {

    public BusinessException(String message) {
        super(message);
    }
}
