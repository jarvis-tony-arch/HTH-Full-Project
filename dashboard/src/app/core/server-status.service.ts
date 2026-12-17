import { computed, Injectable, signal } from '@angular/core';

/**
 * Render's free tier puts the backend to sleep when nobody uses it, and the
 * first request then takes 30-60 seconds. When any API call is slow, the app
 * shell shows "Waking up the HTH server" instead of a silent spinner.
 */
@Injectable({ providedIn: 'root' })
export class ServerStatus {
  private readonly slowRequests = signal(0);

  readonly waking = computed(() => this.slowRequests() > 0);

  slowStarted(): void {
    this.slowRequests.update((n) => n + 1);
  }

  slowEnded(): void {
    this.slowRequests.update((n) => Math.max(0, n - 1));
  }
}
