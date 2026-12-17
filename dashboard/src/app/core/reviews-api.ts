import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { ProductInfo } from '../models/analysis';
import { AskRequest, AskResponse, OpinionsResponse } from '../models/ask';
import { APP_ENVIRONMENT } from './environment';

/** Ask and independent opinions (backend/app/routes/reviews.py). No sign-in needed. */
@Injectable({ providedIn: 'root' })
export class ReviewsApi {
  private readonly http = inject(HttpClient);
  private readonly api = inject(APP_ENVIRONMENT).apiBaseUrl;

  /** Counts and quotes from the reviews in `corpus`; never a guess. */
  ask(req: AskRequest): Observable<AskResponse> {
    return this.http.post<AskResponse>(`${this.api}/ask-reviews`, req);
  }

  /** The short search query HTH uses for a product (brand + model words), built on the server. */
  searchQuery(product: ProductInfo): Observable<string> {
    const body = { title: product.title, brand: product.brand ?? '', platform: product.platform };
    return this.http
      .post<{ query: string }>(`${this.api}/search-query`, body)
      .pipe(map((r) => r.query ?? ''));
  }

  /** YouTube videos about the product (official API; cached on the server for 6 hours). */
  opinions(query: string): Observable<OpinionsResponse> {
    return this.http.post<OpinionsResponse>(`${this.api}/independent-opinions`, { query });
  }
}
