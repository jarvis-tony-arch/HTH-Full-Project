import { Routes } from '@angular/router';

/**
 * Every page is lazy-loaded: its code is downloaded the first time someone
 * opens it, which keeps the first load small. Sign-in pages, the auth guard
 * and the demo route arrive in later phases.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'checks' },
  {
    path: 'checks',
    title: 'Saved checks · HTH Insights',
    loadComponent: () => import('./features/checks/checks-page').then((m) => m.ChecksPage),
  },
  {
    path: 'watchlist',
    title: 'Watchlist · HTH Insights',
    loadComponent: () => import('./features/watchlist/watchlist-page').then((m) => m.WatchlistPage),
  },
  {
    path: '**',
    title: 'Page not found · HTH Insights',
    loadComponent: () => import('./shared/not-found-page').then((m) => m.NotFoundPage),
  },
];
