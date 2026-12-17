import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Watched products. Placeholder until Phase 5. */
@Component({
  selector: 'hth-watchlist-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Watchlist</h1>
    <p>Products you watch for price drops and new problems will appear here.</p>
  `,
})
export class WatchlistPage {}
