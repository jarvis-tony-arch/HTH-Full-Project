import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import { verdictTone } from './format';

const ICONS = { good: 'thumb_up', caution: 'error', bad: 'thumb_down', neutral: 'help' } as const;

/**
 * The verdict as a coloured pill: "Good buy", "Buy with caution", "Avoid" or
 * "Not enough reviews". The icon and the words carry the meaning too, so it
 * never relies on colour alone.
 */
@Component({
  selector: 'hth-verdict-badge',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'tone()' },
  template: `
    <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
    <span>{{ label() || 'No verdict' }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px 4px 8px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
      color: var(--tone);
      background: color-mix(in srgb, var(--tone) 16%, transparent);
    }
    mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
    :host(.good) {
      --tone: var(--hth-good);
    }
    :host(.caution) {
      --tone: var(--hth-caution);
    }
    :host(.bad) {
      --tone: var(--hth-bad);
    }
    :host(.neutral) {
      --tone: var(--hth-neutral);
    }
  `,
})
export class VerdictBadge {
  readonly label = input.required<string>();
  /** The backend's colour name: green, amber, red or grey. */
  readonly color = input.required<string>();

  protected readonly tone = computed(() => verdictTone(this.color()));
  protected readonly icon = computed(() => ICONS[this.tone()]);
}
