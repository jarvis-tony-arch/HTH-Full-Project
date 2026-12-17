import { ErrorHandler, inject, Injectable, Injector } from '@angular/core';

import { ApiError } from './api-error';
import { Notifier } from './notifier';

/**
 * The last line of defence: any error no page handled. It's logged for
 * developers, and the person sees a short message instead of a page that
 * silently stops working. Pages still handle their own expected errors
 * (wrong password, server asleep) where they happen.
 */
@Injectable()
export class AppErrorHandler implements ErrorHandler {
  // Injector instead of Notifier directly: ErrorHandler is created very early,
  // before the snack bar's own dependencies are ready.
  private readonly injector = inject(Injector);

  handleError(error: unknown): void {
    console.error(error);
    const message =
      error instanceof ApiError
        ? error.message
        : 'Something went wrong on this page. Reloading it usually helps.';
    try {
      this.injector.get(Notifier).error(message);
    } catch {
      /* the UI isn't ready yet; the console has it */
    }
  }
}
