import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideRefreshCw, lucideShieldCheck, lucideSparkles, lucideTruck } from '@ng-icons/lucide';

@Component({
  selector: 'app-auth-aside',
  imports: [NgIcon],
  providers: [provideIcons({ lucideRefreshCw, lucideShieldCheck, lucideSparkles, lucideTruck })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative hidden overflow-hidden rounded-[2.5rem] bg-slate-950 p-10 text-white shadow-2xl shadow-slate-900/25 lg:flex lg:flex-col lg:justify-between"
    >
      <div
        class="pointer-events-none absolute -left-24 -top-20 h-72 w-72 rounded-full bg-indigo-600/40 blur-3xl"
      ></div>
      <div
        class="pointer-events-none absolute -bottom-24 -right-16 h-80 w-80 rounded-full bg-fuchsia-600/30 blur-3xl"
      ></div>
      <div
        class="pointer-events-none absolute inset-0 bg-grid-light [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      ></div>

      <!-- Brand -->
      <div class="relative flex items-center gap-2.5">
        <span
          class="flex h-11 w-11 items-center justify-center rounded-2xl bg-linear-to-br from-indigo-500 via-violet-600 to-fuchsia-600 text-white shadow-lg shadow-indigo-950/50"
        >
          <ng-icon name="lucideSparkles" size="22" />
        </span>
        <span class="flex flex-col leading-none">
          <span class="text-xl font-extrabold tracking-tight text-white">VNM</span>
          <span class="mt-0.5 text-[9px] font-bold uppercase tracking-[0.32em] text-indigo-300">
            store
          </span>
        </span>
      </div>

      <!-- Copy -->
      <div class="relative py-10">
        <span class="chip border border-white/10 bg-white/10 text-indigo-200">
          ✨ Bem-vindo à VNM
        </span>
        <h2 class="mt-5 text-4xl font-extrabold leading-tight tracking-tight">
          {{ heading() }}
        </h2>
        <p class="mt-4 max-w-sm text-base leading-relaxed text-slate-300">
          {{ subtitle() }}
        </p>

        <ul class="mt-8 space-y-4 text-sm">
          <li class="flex items-center gap-3">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-indigo-200"
            >
              <ng-icon name="lucideTruck" size="18" />
            </span>
            <div>
              <p class="font-bold text-white">Entrega rápida</p>
              <p class="text-xs text-slate-400">Frete grátis em compras acima de R$ 299</p>
            </div>
          </li>
          <li class="flex items-center gap-3">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-emerald-200"
            >
              <ng-icon name="lucideShieldCheck" size="18" />
            </span>
            <div>
              <p class="font-bold text-white">Compra protegida</p>
              <p class="text-xs text-slate-400">Seus dados sempre seguros</p>
            </div>
          </li>
          <li class="flex items-center gap-3">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-fuchsia-200"
            >
              <ng-icon name="lucideRefreshCw" size="18" />
            </span>
            <div>
              <p class="font-bold text-white">Troca facilitada</p>
              <p class="text-xs text-slate-400">Até 30 dias para trocar seu produto</p>
            </div>
          </li>
        </ul>
      </div>

      <!-- Footer card -->
      <div
        class="relative flex items-center gap-3 rounded-3xl border border-white/10 bg-white/5 p-4 backdrop-blur"
      >
        <div
          class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-indigo-500 via-violet-600 to-fuchsia-600 text-2xl shadow-lg"
        >
          🛍️
        </div>
        <div>
          <p class="text-sm font-bold text-white">Uma vitrine completa para você</p>
          <p class="mt-0.5 text-xs text-slate-400">
            Eletrônicos, livros, roupas, decoração e muito mais.
          </p>
        </div>
      </div>
    </div>
  `,
})
export class AuthAside {
  readonly variant = input<'login' | 'register'>('login');

  protected readonly heading = computed(() =>
    this.variant() === 'register' ? 'Faça parte da VNM Store.' : 'Sua próxima compra começa aqui.',
  );

  protected readonly subtitle = computed(() =>
    this.variant() === 'register'
      ? 'Crie sua conta em poucos segundos para salvar seus produtos no carrinho, finalizar pedidos e acompanhar suas entregas.'
      : 'Entre para acompanhar seus pedidos, adicionar produtos ao carrinho e finalizar suas compras em poucos cliques.',
  );
}
