import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  patchState,
  signalStore,
  withComputed,
  withMethods,
  withState,
} from '@ngrx/signals';
import { Cart } from '../models/cart.models';
import { CartApiService } from '../services/cart-api.service';
import { NotificationService } from '../services/notification.service';
import { getErrorMessage } from '../utils/http-error';
import { AuthStore } from './auth.store';

interface CartState {
  cart: Cart | null;
  loading: boolean;
  mutating: boolean;
  pendingProductId: number | null;
  pendingItemId: number | null;
  error: string | null;
}

export interface AddItemOptions {
  silent?: boolean;
  onSuccess?: () => void;
}

const initialState: CartState = {
  cart: null,
  loading: false,
  mutating: false,
  pendingProductId: null,
  pendingItemId: null,
  error: null,
};

export const CartStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    items: computed(() => store.cart()?.items ?? []),
    totalItems: computed(() => store.cart()?.totalItems ?? 0),
    total: computed(() => store.cart()?.total ?? 0),
    isEmpty: computed(() => (store.cart()?.items.length ?? 0) === 0),
  })),
  withMethods(
    (
      store,
      api = inject(CartApiService),
      auth = inject(AuthStore),
      notify = inject(NotificationService),
      router = inject(Router),
    ) => {
      const applyCart = (cart: Cart): void => {
        patchState(store, {
          cart,
          loading: false,
          mutating: false,
          pendingProductId: null,
          pendingItemId: null,
          error: null,
        });
      };

      const handleFailure = (prefix: string) => {
        return (error: unknown): void => {
          const message = getErrorMessage(error);
          patchState(store, {
            loading: false,
            mutating: false,
            pendingProductId: null,
            pendingItemId: null,
            error: message,
          });
          notify.error(`${prefix}: ${message}`);
        };
      };

      const removeItem = (itemId: number, productName?: string): void => {
        patchState(store, { mutating: true, pendingItemId: itemId, error: null });
        api.removeItem(itemId).subscribe({
          next: (cart) => {
            applyCart(cart);
            notify.success(
              productName
                ? `${productName} foi removido do carrinho.`
                : 'Item removido do carrinho.',
            );
          },
          error: handleFailure('Não foi possível remover o item'),
        });
      };

      return {
        load(): void {
          if (!auth.isAuthenticated()) {
            return;
          }
          patchState(store, { loading: true, error: null });
          api.getCart().subscribe({
            next: (cart) => applyCart(cart),
            error: (error: unknown) => {
              const message = getErrorMessage(error);
              patchState(store, { loading: false, error: message });
            },
          });
        },

        reset(): void {
          patchState(store, initialState);
        },

        addItem(
          product: { id: number; name: string },
          quantity = 1,
          options?: AddItemOptions,
        ): void {
          if (!auth.isAuthenticated()) {
            notify.info('Entre na sua conta para adicionar produtos ao carrinho.');
            void router.navigate(['/entrar'], {
              queryParams: { redirect: router.url },
            });
            return;
          }
          patchState(store, {
            mutating: true,
            pendingProductId: product.id,
            error: null,
          });
          api.addItem({ productId: product.id, quantity }).subscribe({
            next: (cart) => {
              applyCart(cart);
              if (!options?.silent) {
                notify.success(`${product.name} foi adicionado ao carrinho.`);
              }
              options?.onSuccess?.();
            },
            error: handleFailure('Não foi possível adicionar ao carrinho'),
          });
        },

        updateItem(itemId: number, quantity: number, productName?: string): void {
          if (quantity <= 0) {
            removeItem(itemId, productName);
            return;
          }
          patchState(store, { mutating: true, pendingItemId: itemId, error: null });
          api.updateItem(itemId, { quantity }).subscribe({
            next: (cart) => applyCart(cart),
            error: handleFailure('Não foi possível atualizar a quantidade'),
          });
        },

        removeItem(itemId: number, productName?: string): void {
          removeItem(itemId, productName);
        },

        clear(): void {
          patchState(store, { mutating: true, error: null });
          api.clear().subscribe({
            next: () => {
              const current = store.cart();
              patchState(store, {
                cart: {
                  id: current?.id ?? 0,
                  items: [],
                  total: 0,
                  totalItems: 0,
                },
                mutating: false,
                error: null,
              });
              notify.success('Carrinho esvaziado.');
            },
            error: handleFailure('Não foi possível limpar o carrinho'),
          });
        },

        /** Clears the local cart state after a successful checkout (backend already clears it). */
        clearLocal(): void {
          const current = store.cart();
          patchState(store, {
            cart: {
              id: current?.id ?? 0,
              items: [],
              total: 0,
              totalItems: 0,
            },
            loading: false,
            mutating: false,
            pendingProductId: null,
            pendingItemId: null,
            error: null,
          });
        },
      };
    },
  ),
);
