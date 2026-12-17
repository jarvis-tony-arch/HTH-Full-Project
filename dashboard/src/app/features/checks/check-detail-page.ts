import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';

import { ApiError } from '../../core/api-error';
import { Notifier } from '../../core/notifier';
import { ConfirmDialog, ConfirmDialogData } from '../../shared/confirm-dialog';
import { StatePanel } from '../../shared/state-panel';
import { titleOf } from './check-filters';
import { CheckView } from './check-view';
import { ChecksStore } from './checks-store';

/** /checks/:key: one of the account's saved checks, with delete. */
@Component({
  selector: 'hth-check-detail-page',
  imports: [RouterLink, MatButtonModule, MatIconModule, StatePanel, CheckView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './check-detail-page.html',
  styleUrl: './check-detail-page.scss',
})
export class CheckDetailPage {
  protected readonly store = inject(ChecksStore);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly notifier = inject(Notifier);

  /** The :key in /checks/:key (router input binding). */
  readonly key = input.required<string>();

  protected readonly check = computed(() => this.store.find(this.key()));
  protected readonly deleting = signal(false);

  constructor() {
    this.store.load();
  }

  protected confirmDelete(): void {
    const key = this.key();
    const check = this.check();
    const data: ConfirmDialogData = {
      title: 'Delete this check?',
      message: `"${check ? titleOf(check) : 'This check'}" will be removed from your account on every device. This can't be undone.`,
      confirm: 'Delete',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .pipe(
        filter((yes) => yes === true),
        switchMap(() => {
          this.deleting.set(true);
          return this.store.remove(key);
        }),
      )
      .subscribe({
        next: () => {
          this.notifier.show('Check deleted');
          void this.router.navigateByUrl('/checks');
        },
        error: (err: unknown) => {
          this.deleting.set(false);
          this.notifier.error(err instanceof ApiError ? err.message : "Couldn't delete the check.");
        },
      });
  }
}
