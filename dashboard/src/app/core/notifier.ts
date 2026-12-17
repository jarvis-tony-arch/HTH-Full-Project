import { inject, Injectable, Injector } from '@angular/core';

/**
 * Short messages at the bottom of the screen ("Check deleted", errors).
 * The Material snack bar is loaded the first time a message is shown, so it
 * isn't part of the first page load.
 */
@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly injector = inject(Injector);

  show(message: string): void {
    void this.open(message, 6000, 'polite');
  }

  error(message: string): void {
    void this.open(message, 8000, 'assertive');
  }

  private async open(message: string, duration: number, politeness: 'polite' | 'assertive') {
    const { MatSnackBar } = await import('@angular/material/snack-bar');
    this.injector.get(MatSnackBar).open(message, 'OK', { duration, politeness });
  }
}
