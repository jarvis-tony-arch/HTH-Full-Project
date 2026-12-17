import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ServerStatus } from './core/server-status.service';
import { TopBar } from './core/top-bar';

/** The app shell: top bar, the "server is waking up" notice, and the current page. */
@Component({
  selector: 'hth-root',
  imports: [RouterOutlet, TopBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    <hth-top-bar />
    <div class="waking" role="status" aria-live="polite">
      @if (waking()) {
        <div class="bar" aria-hidden="true"></div>
        <p>
          <strong>Waking up the HTH server…</strong>
          It sleeps when nobody is using it, so the first request can take up to a minute.
        </p>
      }
    </div>
    <main id="main" tabindex="-1">
      <router-outlet />
    </main>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }
    main {
      flex: 1;
      width: 100%;
      max-width: 1100px;
      margin: 0 auto;
      padding: 24px var(--hth-gutter) 48px;
    }
    main:focus {
      outline: none;
    }
    .bar {
      height: 3px;
      background: linear-gradient(90deg, transparent, var(--hth-coral500), transparent) no-repeat;
      background-size: 50% 100%;
      animation: slide 1.4s ease-in-out infinite;
    }
    @keyframes slide {
      from {
        background-position: -100% 0;
      }
      to {
        background-position: 200% 0;
      }
    }
    .waking p {
      margin: 0;
      padding: 10px var(--hth-gutter);
      text-align: center;
      background: rgba(245, 190, 91, 0.12);
      font-size: 14px;
    }
    .skip-link {
      position: absolute;
      left: 8px;
      top: -48px;
      z-index: 10;
      padding: 8px 16px;
      border-radius: 999px;
      background: var(--hth-coral500);
      color: var(--hth-navy950);
      font-weight: 700;
    }
    .skip-link:focus {
      top: 8px;
    }
  `,
})
export class App {
  protected readonly waking = inject(ServerStatus).waking;
}
