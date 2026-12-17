import { Injectable, inject } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

type NotificationKind = 'success' | 'error' | 'info';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly snackBar = inject(MatSnackBar);

  private open(message: string, kind: NotificationKind, duration: number): void {
    this.snackBar.open(message, undefined, {
      duration,
      horizontalPosition: 'right',
      verticalPosition: 'bottom',
      panelClass: ['vnm-snack', `vnm-snack-${kind}`],
    });
  }

  success(message: string): void {
    this.open(message, 'success', 3500);
  }

  error(message: string): void {
    this.open(message, 'error', 5500);
  }

  info(message: string): void {
    this.open(message, 'info', 4000);
  }
}
