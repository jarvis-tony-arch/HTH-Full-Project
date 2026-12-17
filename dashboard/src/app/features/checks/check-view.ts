import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';

import { SavedCheck } from '../../models/analysis';
import { parseServerDate, percent, rupees, safeExternalUrl, shopName } from '../../shared/format';
import { VerdictBadge } from '../../shared/verdict-badge';
import { AskPanel } from './ask-panel';
import { AspectChart, aspectRows } from './aspect-chart';
import { titleOf } from './check-filters';
import { OpinionsSection } from './opinions-section';
import { PriceSection } from './price-section';
import { TrustSection } from './trust-section';

const CONFIDENCE: Readonly<Record<string, string>> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

/**
 * Everything HTH found for one product: header, verdict, price, what buyers
 * say, Ask, review trust and independent opinions. Used by the account's
 * check page and by the demo, so the demo shows exactly the real components.
 */
@Component({
  selector: 'hth-check-view',
  imports: [
    DatePipe,
    DecimalPipe,
    MatButtonModule,
    MatExpansionModule,
    MatIconModule,
    VerdictBadge,
    AspectChart,
    TrustSection,
    PriceSection,
    AskPanel,
    OpinionsSection,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './check-view.html',
  styleUrl: './check-view.scss',
})
export class CheckView {
  readonly check = input.required<SavedCheck>();
  /**
   * Demo: no calls that need an account or cost quota (live price history,
   * a new YouTube search). Ask still works: it only reads the saved reviews.
   */
  readonly demo = input(false);

  protected readonly result = computed(() => this.check().result);
  protected readonly title = computed(() => titleOf(this.check()));
  protected readonly shop = computed(() => shopName(this.check().platform));
  protected readonly shopUrl = computed(() => safeExternalUrl(this.result().product.url));
  protected readonly price = computed(() => {
    const p = this.result().product.price;
    return typeof p === 'number' ? rupees(p) : null;
  });
  protected readonly checkedAt = computed(() => {
    const at = this.check().checked_at;
    return at ? parseServerDate(at) : null;
  });
  protected readonly confidence = computed(() => {
    const c = this.result().confidence;
    return c ? (CONFIDENCE[c.level] ?? 'Confidence') : null;
  });
  protected readonly aspects = computed(() => aspectRows(this.result()));
  protected readonly percent = percent;
  protected readonly imageFailed = signal(false);
}
