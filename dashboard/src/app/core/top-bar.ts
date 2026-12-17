import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from './auth.service';

interface NavLink {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
}

/** Logo, main navigation and the account menu. */
@Component({
  selector: 'hth-top-bar',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    RouterLink,
    RouterLinkActive,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mat-toolbar class="bar">
      <a class="brand" routerLink="/" aria-label="HTH Insights, home">
        <img src="logo.svg" alt="" width="28" height="28" />
        <span>HTH <span class="muted">Insights</span></span>
      </a>

      @if (user(); as user) {
        <nav aria-label="Main">
          @for (link of links; track link.path) {
            <a
              mat-button
              [routerLink]="link.path"
              routerLinkActive="active"
              ariaCurrentWhenActive="page"
            >
              <mat-icon aria-hidden="true">{{ link.icon }}</mat-icon>
              <span class="label">{{ link.label }}</span>
            </a>
          }
        </nav>
        <button
          mat-icon-button
          class="avatar"
          [matMenuTriggerFor]="account"
          [attr.aria-label]="'Account: ' + user.name"
        >
          {{ initial() }}
        </button>
        <mat-menu #account="matMenu" xPosition="before">
          <div class="who" aria-hidden="true">
            <strong>{{ user.name }}</strong>
            <span>{{ user.email }}</span>
          </div>
          <button mat-menu-item (click)="signOut()">
            <mat-icon aria-hidden="true">logout</mat-icon>
            Sign out
          </button>
        </mat-menu>
      } @else {
        <a mat-stroked-button routerLink="/signin">Sign in</a>
      }
    </mat-toolbar>
  `,
  styles: `
    .bar {
      position: sticky;
      top: 0;
      z-index: 5;
      gap: 12px;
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
    .avatar {
      display: inline-grid;
      place-items: center;
      padding: 0;
      line-height: 1;
      font-size: 17px;
      background: var(--hth-coral500);
      color: var(--hth-navy950);
      font-weight: 800;
    }
    .who {
      display: flex;
      flex-direction: column;
      padding: 12px 16px 8px;
      font-size: 14px;
    }
    .who span {
      color: var(--hth-label);
    }
    @media (max-width: 560px) {
      .brand .muted,
      nav .label {
        display: none;
      }
    }
  `,
})
export class TopBar {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;
  protected readonly initial = computed(() => (this.user()?.name.trim()[0] ?? '?').toUpperCase());
  protected readonly links: readonly NavLink[] = [
    { path: '/checks', label: 'Checks', icon: 'inventory_2' },
    { path: '/watchlist', label: 'Watchlist', icon: 'notifications' },
  ];

  protected signOut(): void {
    this.auth.signOut();
    void this.router.navigateByUrl('/signin');
  }
}
