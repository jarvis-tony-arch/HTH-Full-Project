import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface NavLink {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

/** Logo and main navigation. The account menu is added with sign-in (Phase 2). */
@Component({
  selector: 'hth-top-bar',
  imports: [MatToolbarModule, MatButtonModule, MatIconModule, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-toolbar class="bar">
      <a class="brand" routerLink="/" aria-label="HTH Insights, home">
        <img src="logo.svg" alt="" width="28" height="28" />
        <span>HTH <span class="muted">Insights</span></span>
      </a>
      <nav aria-label="Main">
        @for (link of links; track link.path) {
          <a
            mat-button
            [routerLink]="link.path"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
          >
            <mat-icon aria-hidden="true">{{ link.icon }}</mat-icon>
            {{ link.label }}
          </a>
        }
      </nav>
    </mat-toolbar>
  `,
  styles: `
    .bar {
      position: sticky;
      top: 0;
      z-index: 5;
      gap: 16px;
      background: rgba(11, 18, 48, 0.86);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--hth-glass-border);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      color: var(--hth-cream50);
      font-weight: 800;
      font-size: 18px;
      text-decoration: none;
      margin-right: auto;
    }
    .muted {
      color: var(--hth-label);
      font-weight: 600;
    }
    nav {
      display: flex;
      gap: 4px;
    }
    nav a {
      color: var(--hth-cream200);
    }
    nav a.active {
      background: rgba(255, 107, 87, 0.16);
      color: var(--hth-coral400);
    }
    @media (max-width: 520px) {
      .brand .muted {
        display: none;
      }
    }
  `,
})
export class TopBar {
  protected readonly links: readonly NavLink[] = [
    { path: '/checks', label: 'Checks', icon: 'inventory_2' },
    { path: '/watchlist', label: 'Watchlist', icon: 'notifications' },
  ];
}
