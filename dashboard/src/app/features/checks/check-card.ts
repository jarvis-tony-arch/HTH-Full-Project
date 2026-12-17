import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { SavedCheck } from '../../models/analysis';
import { parseServerDate, shopName } from '../../shared/format';
import { VerdictBadge } from '../../shared/verdict-badge';
import { titleOf } from './check-filters';

/** One row of the saved checks list; the whole row is one link. */
@Component({
  selector: 'hth-check-card',
  imports: [RouterLink, DatePipe, MatIconModule, VerdictBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="card" [routerLink]="['/checks', check().key]">
      <div class="thumb">
        @if (image() && !imageFailed()) {
          <img
            [src]="image()"
            alt=""
            width="64"
            height="64"
            loading="lazy"
            referrerpolicy="no-referrer"
            (error)="imageFailed.set(true)"
          />
        } @else {
          <mat-icon aria-hidden="true">shopping_bag</mat-icon>
        }
      </div>
      <div class="body">
        <h2 class="title">{{ title() }}</h2>
        <p class="meta">
          {{ shop() }} · checked {{ checkedAt() | date: 'd MMM y' }}
          @if (check().result.reviews_analysed) {
            · {{ check().result.reviews_analysed }} reviews
          }
          @if (check().demo) {
            · demo
          }
        </p>
      </div>
      <div class="verdict">
        <hth-verdict-badge [label]="check().verdict_label" [color]="check().verdict_color" />
        @if (score() !== null) {
          <span class="score">{{ score() }}/100</span>
        }
      </div>
    </a>
  `,
  styles: `
    .card {
      display: grid;
      grid-template-columns: 64px 1fr auto;
      gap: 16px;
      align-items: center;
      padding: 14px 16px;
      border-radius: var(--hth-r-small);
      background: var(--hth-glass);
      border: 1px solid var(--hth-glass-border);
      color: inherit;
      text-decoration: none;
      transition: background 180ms;
    }
    .card:hover {
      background: rgba(255, 255, 255, 0.12);
    }
    .thumb {
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      border-radius: 12px;
      overflow: hidden;
      background: #fff;
      color: var(--hth-navy700);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .title {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--hth-cream50);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .meta {
      margin: 4px 0 0;
      font-size: 13px;
      color: var(--hth-label);
    }
    .verdict {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }
    .score {
      font-size: 13px;
      color: var(--hth-label);
    }
    @media (max-width: 560px) {
      .card {
        grid-template-columns: 1fr;
        gap: 8px;
      }
      .thumb {
        display: none;
      }
      .verdict {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
      }
    }
  `,
})
export class CheckCard {
  readonly check = input.required<SavedCheck>();

  protected readonly imageFailed = signal(false);
  protected readonly title = computed(() => titleOf(this.check()));
  protected readonly shop = computed(() => shopName(this.check().platform));
  protected readonly image = computed(() => this.check().result.product?.image ?? '');
  protected readonly checkedAt = computed(() => parseServerDate(this.check().checked_at));
  protected readonly score = computed(() => this.check().result.verdict?.score ?? null);
}
