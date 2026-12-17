import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth.service';
import { AnalysisResult, SavedCheck } from '../../models/analysis';
import { StatePanel } from '../../shared/state-panel';
import { CheckView } from '../checks/check-view';

/** A real HTH result, saved by backend/eval/build_demo.py from reviews collected on a phone. */
export const DEMO_RESULT_URL = 'assets/demo-result.json';

export function demoCheck(result: AnalysisResult): SavedCheck {
  return {
    key: 'demo',
    title: result.product.title,
    platform: result.product.platform,
    verdict_label: result.verdict.label,
    verdict_color: result.verdict.color,
    demo: true,
    checked_at: '',
    result,
  };
}

/**
 * /demo: one real check, shown with the same components as a signed-in
 * user's checks, for anyone without an account. Clearly labelled as a demo.
 */
@Component({
  selector: 'hth-demo-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, StatePanel, CheckView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="banner" aria-labelledby="demo-label">
      <span class="tag" id="demo-label">Demo</span>
      <p>
        This is a real HTH check of one product, made from {{ reviews() }} reviews collected on a
        phone. It isn't from your account, and nothing here is saved.
      </p>
      @if (signedIn()) {
        <a mat-stroked-button routerLink="/checks">Your checks</a>
      } @else {
        <a mat-flat-button routerLink="/signup">Create a free account</a>
        <a mat-button routerLink="/signin">Sign in</a>
      }
    </aside>

    @if (demo.error()) {
      <hth-state-panel
        kind="error"
        icon="cloud_off"
        title="Couldn't load the demo"
        message="Check your connection and try again."
      >
        <button mat-flat-button (click)="demo.reload()">Try again</button>
      </hth-state-panel>
    } @else if (check(); as c) {
      <hth-check-view [check]="c" [demo]="true" />
    } @else {
      <div class="loading" aria-busy="true" aria-label="Loading the demo"></div>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 14px;
      padding: 14px 16px;
      border-radius: var(--hth-r-card);
      border: 1px solid color-mix(in srgb, var(--hth-caution) 55%, transparent);
      background: color-mix(in srgb, var(--hth-caution) 10%, transparent);
    }
    .banner p {
      flex: 1 1 320px;
      margin: 0;
    }
    .tag {
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--hth-caution);
      color: var(--hth-navy950);
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .loading {
      height: 320px;
      border-radius: var(--hth-r-card);
      background: var(--hth-glass);
    }
  `,
})
export class DemoPage {
  private readonly auth = inject(AuthService);

  protected readonly demo = httpResource<AnalysisResult>(() => DEMO_RESULT_URL);
  protected readonly check = computed(() =>
    this.demo.hasValue() ? demoCheck(this.demo.value()) : null,
  );
  protected readonly reviews = computed(() => this.check()?.result.reviews_analysed ?? 'its');
  protected readonly signedIn = this.auth.isSignedIn;
}
