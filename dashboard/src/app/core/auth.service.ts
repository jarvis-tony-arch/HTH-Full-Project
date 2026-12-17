import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

import { AuthResponse, SignInRequest, SignUpRequest, User } from '../models/account';
import { APP_ENVIRONMENT } from './environment';
import { Session, SessionStorage } from './session-storage';

/**
 * Who is signed in. The session is a signal, so anything that reads
 * `user()` or `isSignedIn()` (the top bar, the guards) updates by itself
 * when someone signs in or out.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storage = inject(SessionStorage);
  private readonly api = inject(APP_ENVIRONMENT).apiBaseUrl;

  private readonly session = signal<Session | null>(this.storage.load());

  readonly user = computed<User | null>(() => this.session()?.user ?? null);
  readonly isSignedIn = computed(() => this.session() !== null);

  /** The Bearer token for API calls, or null when signed out. */
  token(): string | null {
    return this.session()?.token ?? null;
  }

  signIn(request: SignInRequest): Observable<User> {
    const body: SignInRequest = { email: request.email.trim(), password: request.password };
    return this.http.post<AuthResponse>(`${this.api}/auth/login`, body).pipe(
      tap((res) => this.start(res)),
      map((res) => res.user),
    );
  }

  signUp(request: SignUpRequest): Observable<User> {
    const body: SignUpRequest = {
      name: request.name.trim(),
      email: request.email.trim(),
      password: request.password,
    };
    return this.http.post<AuthResponse>(`${this.api}/auth/signup`, body).pipe(
      tap((res) => this.start(res)),
      map((res) => res.user),
    );
  }

  /**
   * Asks the backend who the token belongs to. Used at start-up: a token that
   * expired or was revoked gets a 401, and the interceptor signs out.
   */
  refreshUser(): Observable<User> {
    return this.http.get<User>(`${this.api}/auth/me`).pipe(
      tap((user) => {
        const current = this.session();
        if (current) this.setSession({ ...current, user });
      }),
    );
  }

  signOut(): void {
    this.storage.clear();
    this.session.set(null);
  }

  private start(res: AuthResponse): void {
    this.setSession({ token: res.token, user: res.user });
  }

  private setSession(session: Session): void {
    this.storage.save(session);
    this.session.set(session);
  }
}
