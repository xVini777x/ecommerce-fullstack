import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowLeft, lucideCompass, lucideSearch } from '@ng-icons/lucide';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, NgIcon],
  providers: [provideIcons({ lucideArrowLeft, lucideCompass, lucideSearch })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="relative overflow-hidden">
      <div
        class="pointer-events-none absolute left-1/2 top-0 h-96 w-[42rem] -translate-x-1/2 rounded-full bg-indigo-200/40 blur-3xl"
      ></div>
      <div
        class="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-fuchsia-200/40 blur-3xl"
      ></div>

      <div
        class="container-page relative flex min-h-[65vh] flex-col items-center justify-center py-20 text-center"
      >
        <span
          class="flex h-16 w-16 items-center justify-center rounded-3xl bg-linear-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white shadow-xl shadow-indigo-600/30"
        >
          <ng-icon name="lucideCompass" size="30" />
        </span>
        <p class="eyebrow mt-6">Erro 404</p>
        <h1 class="mt-2 text-7xl font-extrabold leading-none tracking-tighter sm:text-8xl">
          <span class="text-gradient">404</span>
        </h1>
        <h2 class="mt-4 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Página não encontrada
        </h2>
        <p class="mt-3 max-w-lg text-sm leading-relaxed text-slate-500 sm:text-base">
          O endereço que você tentou acessar não existe, foi movido ou está temporariamente
          indisponível. Que tal continuar explorando a loja?
        </p>
        <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
          <a routerLink="/" class="btn btn-primary btn-lg">
            <ng-icon name="lucideArrowLeft" size="18" />
            Voltar para o início
          </a>
          <a routerLink="/produtos" class="btn btn-outline btn-lg">
            <ng-icon name="lucideSearch" size="18" />
            Explorar produtos
          </a>
        </div>
      </div>
    </section>
  `,
})
export class NotFoundPage {}
