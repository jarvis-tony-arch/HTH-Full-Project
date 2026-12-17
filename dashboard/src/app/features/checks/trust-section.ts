import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIconModule } from '@angular/material/icon';

import { Trust } from '../../models/analysis';
import { shopName } from '../../shared/format';

/** Same words as the app and website (web-shared/result-view.js, trustCard). */
const LEVEL_TEXT: Readonly<Record<string, string>> = {
  high: 'Reviews look genuine',
  medium: 'Mostly genuine, with some warning signs',
  low: 'Be careful: many reviews look unreliable',
};

/** "Can you trust these reviews?": signs, not proof. */
@Component({
  selector: 'hth-trust-section',
  imports: [MatExpansionModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="top">
      @if (trust().score !== null && trust().score !== undefined) {
        <span class="score"
          ><strong>{{ trust().score }}</strong
          ><span>/100</span></span
        >
      }
      <strong class="level">{{ levelText() }}</strong>
    </div>
    @if (summary()) {
      <p>{{ summary() }}</p>
    }
    @if (trust().signs.length) {
      <mat-accordion multi>
        @for (sign of trust().signs; track sign.signal) {
          <mat-expansion-panel>
            <mat-expansion-panel-header>
              <mat-panel-title>
                <mat-icon aria-hidden="true" [class.strong]="sign.strong">{{
                  sign.strong ? 'flag' : 'info'
                }}</mat-icon>
                {{ sign.label }}
              </mat-panel-title>
              <mat-panel-description
                >{{ sign.count }}
                {{ sign.count === 1 ? 'review' : 'reviews' }}</mat-panel-description
              >
            </mat-expansion-panel-header>
            <p class="explain">{{ sign.explain }}</p>
            <ul class="quotes">
              @for (q of sign.examples; track $index) {
                <li>
                  <q>{{ q.text }}</q>
                  <span class="by">{{ q.rating }}★ · {{ shop(q.platform) }}</span>
                </li>
              }
            </ul>
          </mat-expansion-panel>
        }
      </mat-accordion>
    }
    <p class="note">
      Signs, not proof: HTH never calls a single review fake. Open a sign to read the reviews behind
      it.
    </p>
  `,
  styles: `
    .top {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .score strong {
      font-size: 28px;
      font-weight: 800;
      color: var(--hth-cream50);
    }
    .score span {
      color: var(--hth-label);
      font-weight: 700;
    }
    .level {
      color: var(--hth-cream50);
    }
    mat-accordion {
      display: block;
      margin-top: 12px;
    }
    mat-panel-title {
      gap: 8px;
      align-items: center;
    }
    mat-icon {
      flex: none;
      color: var(--hth-label);
    }
    mat-icon.strong {
      color: var(--hth-caution);
    }
    .explain {
      margin-top: 0;
      color: var(--hth-label);
    }
    .quotes {
      margin: 0;
      padding-left: 18px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .by {
      display: block;
      font-size: 12px;
      color: var(--hth-label);
    }
    .note {
      margin: 12px 0 0;
      font-size: 13px;
      color: var(--hth-label);
    }
  `,
})
export class TrustSection {
  readonly trust = input.required<Trust>();

  protected readonly shop = shopName;
  protected readonly levelText = computed(
    () => LEVEL_TEXT[this.trust().level] ?? 'Not enough reviews to judge',
  );
  protected readonly summary = computed(() => {
    const { checked, suspicious_count: suspicious, suspicious_share: share } = this.trust();
    if (!checked) return '';
    if (!suspicious) {
      return `No copy-paste, rewarded or burst reviews among the ${checked} reviews checked.`;
    }
    const p = share * 100;
    return `${p > 0 && p < 1 ? '<1' : Math.round(p)}% of reviews show warning signs (${suspicious} of ${checked}).`;
  });
}
