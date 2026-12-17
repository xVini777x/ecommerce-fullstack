import { HttpErrorResponse } from '@angular/common/http';
import { getErrorMessage, getErrorStatus } from './http-error';

function apiError(status: number, body: unknown): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

describe('getErrorMessage', () => {
  it('maps connection and authentication failures', () => {
    expect(getErrorMessage(apiError(0, null))).toContain('conectar ao servidor');
    expect(getErrorMessage(apiError(401, null))).toBe(
      'Credenciais inválidas ou sessão expirada.',
    );
  });

  it('prefers translated field validation errors', () => {
    expect(
      getErrorMessage(apiError(400, { fieldErrors: { email: 'Email must be valid' } })),
    ).toBe('Informe um e-mail válido.');
    expect(
      getErrorMessage(apiError(400, { fieldErrors: { price: 'Price must be at least 0.01' } })),
    ).toBe('O preço deve ser de pelo menos R$ 0,01.');
    expect(
      getErrorMessage(
        apiError(400, { fieldErrors: { quantity: 'Quantity must be at least 1' } }),
      ),
    ).toBe('A quantidade deve ser de pelo menos 1 unidade.');
    expect(
      getErrorMessage(apiError(400, { fieldErrors: { name: 'Unknown field rule' } })),
    ).toBe('Unknown field rule');
  });

  it('translates business rules from API messages', () => {
    expect(getErrorMessage(apiError(409, { message: 'Email already registered' }))).toContain(
      'Este e-mail já está cadastrado.',
    );
    expect(getErrorMessage(apiError(409, { message: 'Product SKU already exists' }))).toBe(
      'Já existe um produto com este SKU.',
    );
    expect(
      getErrorMessage(apiError(400, { message: "Insufficient stock for 'Fone'. Available: 2" })),
    ).toBe('Estoque insuficiente para "Fone". Disponível no momento: 2 unidades.');
    expect(
      getErrorMessage(apiError(400, { message: 'Invalid status transition from PENDING to PAID' })),
    ).toBe('Não é possível alterar o status do pedido de Pendente para Pago.');
    expect(
      getErrorMessage(
        apiError(400, { message: 'Invalid status transition from UNKNOWN to OTHER' }),
      ),
    ).toBe('Não é possível alterar o status do pedido de UNKNOWN para OTHER.');
    expect(getErrorMessage(apiError(403, { message: 'You do not have access to this order' }))).toBe(
      'Você não tem permissão para acessar este pedido.',
    );
    expect(getErrorMessage(apiError(403, { message: 'Too many authentication requests' }))).toBe(
      'Muitas tentativas de autenticação. Aguarde um instante e tente novamente.',
    );
    expect(getErrorMessage(apiError(401, { message: 'Expired refresh token' }))).toBe(
      'Credenciais inválidas ou sessão expirada.',
    );
    expect(getErrorMessage(apiError(400, { message: 'The operation violates a data integrity constraint' }))).toContain(
      'conflito com dados existentes',
    );
    expect(getErrorMessage(apiError(400, { message: 'Validation failed for request' }))).toBe(
      'Verifique os campos informados e tente novamente.',
    );
  });

  it('falls back for forbidden, not found and generic HTTP errors', () => {
    expect(getErrorMessage(apiError(403, {}))).toBe(
      'Você não tem permissão para realizar esta ação.',
    );
    expect(getErrorMessage(apiError(403, { message: 'Raw forbidden message' }))).toBe(
      'Raw forbidden message',
    );
    expect(getErrorMessage(apiError(404, {}))).toBe('Recurso não encontrado.');
    expect(getErrorMessage(apiError(404, { message: 'Raw not found' }))).toBe('Raw not found');
    expect(getErrorMessage(apiError(500, { message: 'Raw server message' }))).toBe(
      'Raw server message',
    );
    expect(getErrorMessage(apiError(500, null), 'Fallback custom')).toBe(
      'Http failure response for (unknown url): 500 undefined',
    );
  });

  it('handles plain errors and unknown values', () => {
    expect(getErrorMessage(new Error('Falha local'))).toBe('Falha local');
    expect(getErrorMessage('string error')).toBe('Algo deu errado. Tente novamente.');
    expect(getErrorMessage('string error', 'Fallback')).toBe('Fallback');
  });

  it('extracts HTTP status when available', () => {
    expect(getErrorStatus(apiError(404, null))).toBe(404);
    expect(getErrorStatus(new Error('x'))).toBeNull();
    expect(getErrorStatus(undefined)).toBeNull();
  });
});
