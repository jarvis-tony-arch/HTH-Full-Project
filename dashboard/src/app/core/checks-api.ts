import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { SavedCheck } from '../models/analysis';
import { APP_ENVIRONMENT } from './environment';

/** The signed-in user's saved checks (backend/app/routes/auth.py). */
@Injectable({ providedIn: 'root' })
export class ChecksApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(APP_ENVIRONMENT).apiBaseUrl;

  /** Newest first, at most 200, each with its full saved result. */
  list(): Observable<SavedCheck[]> {
    return this.http.get<SavedCheck[]>(`${this.api}/me/checks`);
  }

  remove(key: string): Observable<void> {
    return this.http
      .delete<{ deleted: boolean }>(`${this.api}/me/checks/${encodeURIComponent(key)}`)
      .pipe(map(() => undefined));
  }
}
