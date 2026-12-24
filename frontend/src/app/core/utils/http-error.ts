import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../models/api-error.model';

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendente',
  PAID: 'Pago',
  SHIPPED: 'Enviado',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado',
};

const STATUS_TRANSITION_MESSAGE = /^Invalid status transition from ([A-Z_]+) to ([A-Z_]+)$/i;

function statusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status.toUpperCase()] ?? status;
}

const MESSAGE_RULES: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [
    /^Email already registered/i,
    () => 'Este e-mail já está cadastrado. Tente entrar com sua conta.',
  ],
  [/^Product SKU already exists/i, () => 'Já existe um produto com este SKU.'],
  [/^Category already exists/i, () => 'Já existe uma categoria com este nome.'],
  [
    /^Insufficient stock for '([^']+)'\.\s*Available:\s*(\d+)/i,
    (match) =>
      `Estoque insuficiente para "${match[1]}". Disponível no momento: ${match[2]} ${
        match[2] === '1' ? 'unidade' : 'unidades'
      }.`,
  ],
  [
    /^Cannot checkout an empty cart/i,
    () => 'Seu carrinho está vazio. Adicione produtos antes de finalizar o pedido.',
  ],
  [
    /^Cannot delete a category that has associated products/i,
    () => 'Não é possível excluir uma categoria que possui produtos associados.',
  ],
  [
    STATUS_TRANSITION_MESSAGE,
    (match) =>
      `Não é possível alterar o status do pedido de ${statusLabel(match[1])} para ${statusLabel(
        match[2],
      )}.`,
  ],
  [
    /^You do not have access to this order/i,
    () => 'Você não tem permissão para acessar este pedido.',
  ],
  [
    /^You do not have permission to perform this action/i,
    () => 'Você não tem permissão para realizar esta ação.',
  ],
  [/^Invalid email or password/i, () => 'Credenciais inválidas ou sessão expirada.'],
  [
    /^The resource was modified concurrently/i,
    () => 'O item foi alterado por outro usuário. Recarregue a página e tente novamente.',
  ],
  [
    /^The operation violates a data integrity constraint/i,
    () => 'Não foi possível concluir a operação por conflito com dados existentes.',
  ],
  [
    /^Too many authentication requests/i,
    () => 'Muitas tentativas de autenticação. Aguarde um instante e tente novamente.',
  ],
  [
    /^(Missing|Invalid|Expired) refresh token|^Refresh token/i,
    () => 'Sua sessão expirou. Entre novamente.',
  ],
  [/^Invalid sort property/i, () => 'Ordenação inválida.'],
  [/^Validation failed/i, () => 'Verifique os campos informados e tente novamente.'],
  [/^Malformed request payload/i, () => 'Não foi possível processar a solicitação.'],
  [/^An unexpected error occurred/i, () => 'Ocorreu um erro inesperado. Tente novamente.'],
];

const FIELD_MESSAGE_RULES: Array<[RegExp, string]> = [
  [/^Name is required$/i, 'Informe seu nome.'],
  [/^Name must be at most 150 characters$/i, 'O nome deve ter no máximo 150 caracteres.'],
  [/^Name must be at most 200 characters$/i, 'O nome deve ter no máximo 200 caracteres.'],
  [/^Email is required$/i, 'Informe seu e-mail.'],
  [/^Email must be valid$/i, 'Informe um e-mail válido.'],
  [/^Email must be at most 180 characters$/i, 'O e-mail deve ter no máximo 180 caracteres.'],
  [/^Password is required$/i, 'Informe sua senha.'],
  [
    /^Password must be between 8 and 100 characters$/i,
    'A senha deve ter entre 8 e 100 caracteres.',
  ],
  [
    /^Password must contain at least one letter and one number$/i,
    'A senha deve conter pelo menos uma letra e um número.',
  ],
  [/^Password must be at most 100 characters$/i, 'A senha deve ter no máximo 100 caracteres.'],
  [/^SKU is required$/i, 'Informe o SKU.'],
  [/^SKU must be at most 60 characters$/i, 'O SKU deve ter no máximo 60 caracteres.'],
  [
    /^Description must be at most 2000 characters$/i,
    'A descrição deve ter no máximo 2000 caracteres.',
  ],
  [/^Price is required$/i, 'Informe o preço.'],
  [/^Price must be at least 0\.01$/i, 'O preço deve ser de pelo menos R$ 0,01.'],
  [/^Stock quantity is required$/i, 'Informe o estoque.'],
  [/^Stock quantity cannot be negative$/i, 'O estoque não pode ser negativo.'],
  [/^Category is required$/i, 'Selecione uma categoria.'],
  [/^Status is required$/i, 'Informe o status.'],
  [/^Product id is required$/i, 'Produto inválido.'],
  [/^Quantity is required$/i, 'Informe a quantidade.'],
  [/^Quantity must be at least 1$/i, 'A quantidade deve ser de pelo menos 1 unidade.'],
  [/^Quantity cannot be negative$/i, 'A quantidade não pode ser negativa.'],
];

function translateFieldMessage(message: string): string {
  for (const [pattern, translation] of FIELD_MESSAGE_RULES) {
    if (pattern.test(message)) {
      return translation;
    }
  }
  return translateApiMessage(message);
}

function translateApiMessage(message: string): string {
  for (const [pattern, translate] of MESSAGE_RULES) {
    const match = message.match(pattern);
    if (match) {
      return translate(match);
    }
  }
  return message;
}

export function getErrorMessage(
  error: unknown,
  fallback = 'Algo deu errado. Tente novamente.',
): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Não foi possível conectar ao servidor. Verifique se a API está em execução.';
    }
    if (error.status === 401) {
      return 'Credenciais inválidas ou sessão expirada.';
    }

    const apiError =
      typeof error.error === 'object' && error.error !== null
        ? (error.error as Partial<ApiError>)
        : null;

    const fieldErrors = apiError?.fieldErrors;
    if (fieldErrors && typeof fieldErrors === 'object') {
      const first = Object.values(fieldErrors)[0];
      if (first) {
        return translateFieldMessage(String(first));
      }
    }

    if (error.status === 403) {
      return apiError?.message
        ? translateApiMessage(String(apiError.message))
        : 'Você não tem permissão para realizar esta ação.';
    }
    if (error.status === 404) {
      return apiError?.message
        ? translateApiMessage(String(apiError.message))
        : 'Recurso não encontrado.';
    }
    if (apiError?.message) {
      return translateApiMessage(String(apiError.message));
    }
    return error.message || fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function getErrorStatus(error: unknown): number | null {
  return error instanceof HttpErrorResponse ? error.status : null;
}
