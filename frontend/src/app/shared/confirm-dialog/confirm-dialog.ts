import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

export interface ConfirmDialogData {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  emoji?: string;
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="p-6 sm:p-7">
      <div
        class="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-2xl ring-1 ring-rose-100"
      >
        {{ data.emoji ?? '🗑️' }}
      </div>
      <h2 class="mt-4 text-xl font-extrabold tracking-tight text-slate-900">{{ data.title }}</h2>
      <p class="mt-2 text-sm leading-relaxed text-slate-500">{{ data.message }}</p>
    </div>
    <div class="flex justify-end gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
      <button type="button" class="btn btn-ghost" (click)="dialogRef.close(false)">
        {{ data.cancelLabel ?? 'Cancelar' }}
      </button>
      <button [class]="confirmClass()" type="button" (click)="dialogRef.close(true)">
        {{ data.confirmLabel ?? 'Confirmar' }}
      </button>
    </div>
  `,
})
export class ConfirmDialog {
  protected readonly dialogRef = inject<MatDialogRef<ConfirmDialog, boolean>>(MatDialogRef);
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);

  protected confirmClass(): string {
    return this.data.danger === false ? 'btn btn-primary' : 'btn btn-danger';
  }
}
