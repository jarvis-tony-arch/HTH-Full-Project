import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { AuthService } from '../../core/auth.service';
import { ChecksApi } from '../../core/checks-api';
import { SavedCheck } from '../../models/analysis';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The account's saved checks, loaded once and shared by the list and the
 * detail page (the backend has no "get one check" endpoint, and the list
 * already holds every full result). Forgotten as soon as the user changes,
 * so one person's checks are never shown to the next person on this browser.
 */
@Injectable({ providedIn: 'root' })
export class ChecksStore {
  private readonly api = inject(ChecksApi);
  private readonly auth = inject(AuthService);

  private readonly items = signal<readonly SavedCheck[]>([]);
  private readonly loadStatus = signal<LoadStatus>('idle');
  private readonly loadError = signal<string | null>(null);

  readonly checks = this.items.asReadonly();
  readonly status = this.loadStatus.asReadonly();
  readonly error = this.loadError.asReadonly();

  /** Whose checks are held now (user id), so a change of user clears them. */
  private owner: number | null = this.currentUserId();

  constructor() {
    effect(() => {
      const id = this.auth.user()?.id ?? null;
      untracked(() => {
        if (id !== this.owner) {
          this.owner = id;
          this.reset();
        }
      });
    });
  }

  /** Loads the checks unless they're already loaded (or loading). */
  load(force = false): void {
    const status = this.loadStatus();
    if (status === 'loading' || (status === 'ready' && !force)) return;
    this.loadStatus.set('loading');
    this.loadError.set(null);
    const forOwner = this.currentUserId();
    this.api.list().subscribe({
      next: (checks) => {
        if (forOwner !== this.currentUserId()) return; // signed out or switched user meanwhile
        this.items.set(checks);
        this.loadStatus.set('ready');
      },
      error: (err: unknown) => {
        if (forOwner !== this.currentUserId()) return;
        this.loadError.set(err instanceof ApiError ? err.message : "Couldn't load your checks.");
        this.loadStatus.set('error');
      },
    });
  }

  find(key: string): SavedCheck | undefined {
    return this.items().find((c) => c.key === key);
  }

  /** Deletes on the server first; the list changes only once that worked. */
  remove(key: string): Observable<void> {
    return this.api
      .remove(key)
      .pipe(tap(() => this.items.update((list) => list.filter((c) => c.key !== key))));
  }

  private currentUserId(): number | null {
    return untracked(() => this.auth.user()?.id ?? null);
  }

  private reset(): void {
    this.items.set([]);
    this.loadStatus.set('idle');
    this.loadError.set(null);
  }
}
