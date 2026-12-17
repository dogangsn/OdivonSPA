import { LOCALE_ID, ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeTr from '@angular/common/locales/tr';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { firebaseProviders } from './core/firebase/firebase.providers';
import { provideOdivonIcons } from './core/icons/icon.providers';
import { authTokenInterceptor } from './core/http/auth-token.interceptor';
import { subscriptionInterceptor } from './core/http/subscription.interceptor';

registerLocaleData(localeTr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authTokenInterceptor, subscriptionInterceptor])),
    { provide: LOCALE_ID, useValue: 'tr' },
    ...firebaseProviders,
    provideOdivonIcons(),
  ],
};
