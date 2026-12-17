import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { debounceTime, distinctUntilChanged, map } from 'rxjs';

import { shopName } from '../../shared/format';
import { StatePanel } from '../../shared/state-panel';
import { CheckCard } from './check-card';
import { applyFilters, optionsOf, SortOrder } from './check-filters';
import { ChecksStore } from './checks-store';

/** How long to wait after the last keystroke before searching. */
export const SEARCH_DEBOUNCE_MS = 200;

@Component({
  selector: 'hth-checks-page',
  imports: [
    CheckCard,
    StatePanel,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './checks-page.html',
  styleUrl: './checks-page.scss',
})
export class ChecksPage {
  protected readonly store = inject(ChecksStore);

  // What the person typed or picked.
  protected readonly search = signal('');
  protected readonly platform = signal('');
  protected readonly verdict = signal('');
  protected readonly sort = signal<SortOrder>('newest');

  /**
   * The search box is a stream of keystrokes, which is where RxJS fits:
   * wait until typing pauses, then search once.
   */
  private readonly query = toSignal(
    toObservable(this.search).pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      map((q) => q.trim().toLowerCase()),
      distinctUntilChanged(),
    ),
    { initialValue: '' },
  );

  protected readonly platforms = computed(() => optionsOf(this.store.checks(), (c) => c.platform));
  protected readonly verdicts = computed(() =>
    optionsOf(this.store.checks(), (c) => c.verdict_label),
  );
  protected readonly shown = computed(() =>
    applyFilters(this.store.checks(), {
      query: this.query(),
      platform: this.platform(),
      verdict: this.verdict(),
      sort: this.sort(),
    }),
  );
  protected readonly filtering = computed(
    () => !!(this.search().trim() || this.platform() || this.verdict()),
  );
  protected readonly shopName = shopName;

  constructor() {
    this.store.load();
  }

  protected clearFilters(): void {
    this.search.set('');
    this.platform.set('');
    this.verdict.set('');
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
