import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { filter, switchMap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { APP_ENVIRONMENT } from '../../core/environment';
import { Notifier } from '../../core/notifier';
import { WatchedProduct } from '../../models/watch';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { parseServerDate, rupees, safeExternalUrl, shopName } from '../../shared/format';
import { StatePanel } from '../../shared/state-panel';

export interface WatchRow {
  readonly item: WatchedProduct;
  readonly shop: string;
  readonly since: Date;
  readonly startPrice: string | null;
  readonly url: string | null;
}

export function toRow(item: WatchedProduct): WatchRow {
  return {
    item,
    shop: shopName(item.platform),
    since: parseServerDate(item.created_at),
    startPrice: typeof item.start_price === 'number' ? rupees(item.start_price) : null,
    url: safeExternalUrl(item.url),
  };
}

/** Products the account watches; the HTH app re-checks them for price drops and new problems. */
@Component({
  selector: 'hth-watchlist-page',
  imports: [DatePipe, MatButtonModule, MatIconModule, StatePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './watchlist-page.html',
  styleUrl: './watchlist-page.scss',
})
export class WatchlistPage {
  private readonly http = inject(HttpClient);
  private readonly api = inject(APP_ENVIRONMENT).apiBaseUrl;
  private readonly dialog = inject(MatDialog);
  private readonly notifier = inject(Notifier);

  /** GET /me/watch, newest first. A resource's value can also be changed locally (after a delete). */
  protected readonly watches = httpResource<WatchedProduct[]>(() => `${this.api}/me/watch`, {
    defaultValue: [],
  });
  protected readonly rows = computed(() => this.watches.value().map(toRow));
  protected readonly errorMessage = computed(() => {
    const err = this.watches.error();
    if (!err) return null;
    return err instanceof ApiError ? err.message : "Couldn't load your watchlist.";
  });
  /** Which item is being removed, so only its button is disabled. */
  protected readonly removing = signal<string | null>(null);
  protected readonly failedImages = signal<ReadonlySet<string>>(new Set());

  protected imageFailed(key: string): void {
    this.failedImages.update((s) => new Set(s).add(key));
  }

  protected confirmRemove(item: WatchedProduct): void {
    const data: ConfirmDialogData = {
      title: 'Stop watching?',
      message: `HTH will stop checking "${item.title || 'this product'}" for price drops and new problems.`,
      confirm: 'Stop watching',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .pipe(
        filter((yes) => yes === true),
        switchMap(() => {
          this.removing.set(item.key);
          return this.http.delete(`${this.api}/me/watch/${encodeURIComponent(item.key)}`);
        }),
      )
      .subscribe({
        next: () => {
          this.removing.set(null);
          this.watches.update((list) => list.filter((w) => w.key !== item.key));
          this.notifier.show('Stopped watching');
        },
        error: (err: unknown) => {
          this.removing.set(null);
          this.notifier.error(err instanceof ApiError ? err.message : "Couldn't remove it.");
        },
      });
  }
}
