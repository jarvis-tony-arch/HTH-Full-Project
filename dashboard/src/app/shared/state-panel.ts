import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * The "nothing here" and "something went wrong" boxes. Put buttons inside it
 * (content projection) for the next step, e.g. "Try again".
 */
@Component({
  selector: 'hth-state-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.error]': "kind() === 'error'",
    '[attr.role]': "kind() === 'error' ? 'alert' : null",
  },
  template: `
    <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
    <h2>{{ title() }}</h2>
    @if (message()) {
      <p>{{ message() }}</p>
    }
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
      padding: 48px 24px;
      border-radius: var(--hth-r-card);
      background: var(--hth-glass);
      border: 1px solid var(--hth-glass-border);
    }
    mat-icon {
      width: 40px;
      height: 40px;
      font-size: 40px;
      color: var(--hth-coral400);
    }
    :host(.error) mat-icon {
      color: var(--hth-bad);
    }
    h2 {
      margin: 8px 0 0;
      font-size: 20px;
      color: var(--hth-cream50);
    }
    p {
      margin: 0;
      max-width: 46ch;
      color: var(--hth-label);
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class StatePanel {
  readonly kind = input<'empty' | 'error'>('empty');
  readonly icon = input('inventory_2');
  readonly title = input.required<string>();
  readonly message = input('');
}
