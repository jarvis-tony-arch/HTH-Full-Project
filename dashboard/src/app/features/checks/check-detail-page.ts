import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { Notifier } from '../../core/notifier';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { parseServerDate, percent, rupees, safeExternalUrl, shopName } from '../../shared/format';
import { StatePanel } from '../../shared/state-panel';
import { VerdictBadge } from '../../shared/verdict-badge';
import { AspectChart, aspectRows } from './aspect-chart';
import { titleOf } from './check-filters';
import { ChecksStore } from './checks-store';
import { PriceSection } from './price-section';
import { AskPanel } from './ask-panel';
import { OpinionsSection } from './opinions-section';
import { TrustSection } from './trust-section';

const CONFIDENCE: Readonly<Record<string, string>> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

@Component({
  selector: 'hth-check-detail-page',
  imports: [
    RouterLink,
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatExpansionModule,
    MatIconModule,
    StatePanel,
    VerdictBadge,
    AspectChart,
    TrustSection,
    PriceSection,
    AskPanel,
    OpinionsSection,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './check-detail-page.html',
  styleUrl: './check-detail-page.scss',
})
export class CheckDetailPage {
  protected readonly store = inject(ChecksStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);

  /** The :key in /checks/:key (router input binding). */
  readonly key = input.required<string>();

  protected readonly check = computed(() => this.store.find(this.key()));
  protected readonly result = computed(() => this.check()?.result);
  protected readonly title = computed(() => {
    const c = this.check();
    return c ? titleOf(c) : '';
  });
  protected readonly shop = computed(() => shopName(this.check()?.platform ?? ''));
  protected readonly shopUrl = computed(() => safeExternalUrl(this.result()?.product.url));
  protected readonly price = computed(() => {
    const p = this.result()?.product.price;
    return typeof p === 'number' ? rupees(p) : null;
  });
  protected readonly checkedAt = computed(() => {
    const c = this.check();
    return c ? parseServerDate(c.checked_at) : null;
  });
  protected readonly confidence = computed(() => {
    const c = this.result()?.confidence;
    return c ? (CONFIDENCE[c.level] ?? 'Confidence') : null;
  });
  protected readonly aspects = computed(() => {
    const r = this.result();
    return r ? aspectRows(r) : [];
  });
  protected readonly percent = percent;
  protected readonly imageFailed = signal(false);
  protected readonly deleting = signal(false);

  constructor() {
    this.store.load();
  }

  protected confirmDelete(): void {
    const key = this.key();
    const data: ConfirmDialogData = {
      title: 'Delete this check?',
      message: `"${this.title()}" will be removed from your account on every device. This can't be undone.`,
      confirm: 'Delete',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .pipe(
        filter((yes) => yes === true),
        switchMap(() => {
          this.deleting.set(true);
          return this.store.remove(key);
        }),
      )
      .subscribe({
        next: () => {
          this.notifier.show('Check deleted');
          void this.router.navigateByUrl('/checks');
        },
        error: (err: unknown) => {
          this.deleting.set(false);
          this.notifier.error(err instanceof ApiError ? err.message : "Couldn't delete the check.");
        },
      });
  }
}
