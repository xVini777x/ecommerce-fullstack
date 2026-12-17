import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NgIcon, provideIcons } from '@ng-icons/core';
import {
  lucideCheck,
  lucideLoaderCircle,
  lucidePackagePlus,
  lucidePencil,
  lucideX,
} from '@ng-icons/lucide';
import { Category, Product, ProductRequest } from '../../core/models/catalog.models';
import { CatalogApiService } from '../../core/services/catalog-api.service';
import { getErrorMessage } from '../../core/utils/http-error';

export interface ProductFormDialogData {
  categories: Category[];
  product: Product | null;
}

@Component({
  selector: 'app-product-form-dialog',
  imports: [ReactiveFormsModule, NgIcon],
  providers: [
    provideIcons({ lucideCheck, lucideLoaderCircle, lucidePackagePlus, lucidePencil, lucideX }),
  ],
  templateUrl: './product-form-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductFormDialog {
  private readonly fb = inject(FormBuilder);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly dialogRef = inject<MatDialogRef<ProductFormDialog, Product>>(MatDialogRef);
  protected readonly data = inject<ProductFormDialogData>(MAT_DIALOG_DATA);

  private readonly product = this.data.product;
  protected readonly isEdit = this.product !== null;
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly form = this.fb.group({
    name: this.fb.nonNullable.control(this.product?.name ?? '', [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.minLength(2),
      Validators.maxLength(200),
    ]),
    sku: this.fb.nonNullable.control(this.product?.sku ?? '', [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(60),
    ]),
    categoryId: this.fb.control<number | null>(
      this.product?.categoryId ?? this.data.categories[0]?.id ?? null,
      [Validators.required],
    ),
    price: this.fb.control<number | null>(this.product?.price ?? null, [
      Validators.required,
      Validators.min(0.01),
      Validators.pattern(/^\d{1,10}(\.\d{1,2})?$/),
    ]),
    stockQuantity: this.fb.control<number | null>(this.product?.stockQuantity ?? 0, [
      Validators.required,
      Validators.min(0),
      Validators.max(999999),
      Validators.pattern(/^\d+$/),
    ]),
    description: this.fb.nonNullable.control(this.product?.description ?? '', [
      Validators.maxLength(2000),
    ]),
  });

  protected showError(name: string): boolean {
    const control = this.form.get(name);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  protected submit(): void {
    this.serverError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    if (raw.categoryId === null || raw.price === null || raw.stockQuantity === null) {
      this.form.markAllAsTouched();
      return;
    }

    const payload: ProductRequest = {
      name: raw.name.trim(),
      description: raw.description.trim(),
      sku: raw.sku.trim(),
      price: raw.price,
      stockQuantity: raw.stockQuantity,
      categoryId: raw.categoryId,
    };

    this.saving.set(true);
    const request$ = this.product
      ? this.catalogApi.updateProduct(this.product.id, payload)
      : this.catalogApi.createProduct(payload);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.dialogRef.close(saved);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.serverError.set(getErrorMessage(err));
      },
    });
  }
}
