export type OrderStatus = 'PENDING' | 'PAID' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export interface OrderItem {
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: number;
  userEmail: string;
  status: OrderStatus;
  total: number;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface UpdateOrderStatusRequest {
  status: OrderStatus;
}

export interface OrderStatusMeta {
  label: string;
  description: string;
  badgeClass: string;
}

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  PENDING: {
    label: 'Aguardando pagamento',
    description: 'Pedido recebido. Finalize o pagamento para liberar o envio.',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
  PAID: {
    label: 'Pago',
    description: 'Pagamento confirmado. Em breve seu pedido será enviado.',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  },
  SHIPPED: {
    label: 'Em transporte',
    description: 'Seu pedido já saiu do centro de distribuição.',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  DELIVERED: {
    label: 'Entregue',
    description: 'Pedido entregue com sucesso. Aproveite sua compra!',
    badgeClass: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  },
  CANCELLED: {
    label: 'Cancelado',
    description: 'Este pedido foi cancelado.',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20',
  },
};

/** Main flow of an order, used by the timeline on the order detail page. */
export const ORDER_STATUS_FLOW: OrderStatus[] = ['PENDING', 'PAID', 'SHIPPED', 'DELIVERED'];
