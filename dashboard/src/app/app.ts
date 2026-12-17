import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { TopBar } from './core/top-bar';

/** The app shell: a top bar above whichever page the router shows. */
@Component({
  selector: 'hth-root',
  imports: [RouterOutlet, TopBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="skip-link" href="#main">Skip to content</a>
    <hth-top-bar />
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
export class App {}
