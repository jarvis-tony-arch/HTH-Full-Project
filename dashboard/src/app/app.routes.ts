import { Routes } from '@angular/router';

import { authGuard, guestGuard } from './core/guards';

/**
 * Every page is lazy-loaded: its code is downloaded the first time someone
 * opens it, which keeps the first load small. Account pages need sign-in
 * (authGuard); the sign-in pages are for signed-out visitors (guestGuard).
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'checks' },
  {
    path: 'signin',
    title: 'Sign in · HTH Insights',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/sign-in-page').then((m) => m.SignInPage),
  },
  {
    path: 'signup',
    title: 'Create account · HTH Insights',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/sign-up-page').then((m) => m.SignUpPage),
  },
  {
    path: 'checks',
    title: 'Saved checks · HTH Insights',
    canActivate: [authGuard],
    loadComponent: () => import('./features/checks/checks-page').then((m) => m.ChecksPage),
  },
  {
    path: 'checks/:key',
    title: 'Check · HTH Insights',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/checks/check-detail-page').then((m) => m.CheckDetailPage),
  },
  {
    path: 'watchlist',
    title: 'Watchlist · HTH Insights',
    canActivate: [authGuard],
    loadComponent: () => import('./features/watchlist/watchlist-page').then((m) => m.WatchlistPage),
  },
  {
    // Open to everyone: one real result, clearly labelled as a demo.
    path: 'demo',
    title: 'Demo · HTH Insights',
    loadComponent: () => import('./features/demo/demo-page').then((m) => m.DemoPage),
  },
  {
    path: '**',
    title: 'Page not found · HTH Insights',
    loadComponent: () => import('./shared/not-found-page').then((m) => m.NotFoundPage),
  },
];
