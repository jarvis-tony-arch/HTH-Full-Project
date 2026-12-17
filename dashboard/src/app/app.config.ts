import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';

import { routes } from './app.routes';
import { AppErrorHandler } from './core/app-error-handler';
import { AuthService } from './core/auth.service';
import { apiErrorInterceptor, authInterceptor, serverStatusInterceptor } from './core/interceptors';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: AppErrorHandler },
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
    ),
    // Interceptors run in this order on the way out, and in reverse on the way back.
    provideHttpClient(
      withFetch(),
      withInterceptors([serverStatusInterceptor, apiErrorInterceptor, authInterceptor]),
    ),
    // <mat-icon> uses Material Symbols Rounded, the same icon family as the app and website.
    provideAppInitializer(() => {
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-rounded');
    }),
    // A saved session may have expired since the last visit: check it in the
    // background (a 401 signs out). Start-up doesn't wait for the server.
    provideAppInitializer(() => {
      const auth = inject(AuthService);
      if (auth.isSignedIn()) auth.refreshUser().subscribe({ error: () => undefined });
    }),
  ],
};
