import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Saved checks list. Placeholder until Phase 3. */
@Component({
  selector: 'hth-checks-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Saved checks</h1>
    <p>Your checks from the HTH app and Chrome extension will appear here.</p>
  `,
})
export class ChecksPage {}
