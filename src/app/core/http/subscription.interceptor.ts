import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

/**
 * Main API refuses spa data with 402 `SUBSCRIPTION_REQUIRED` once the trial or the paid period
 * (plus grace days) is over. Lock the panel and send the user to the subscription screen.
 */
export const subscriptionInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiBaseUrl)) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && isSubscriptionRequired(err)) {
        auth.markSubscriptionExpired();
        if (!router.url.startsWith('/abonelik')) void router.navigateByUrl('/abonelik');
      }
      return throwError(() => err);
    }),
  );
};

export function isSubscriptionRequired(err: HttpErrorResponse): boolean {
  const code = (err.error as { error?: { code?: string } } | null)?.error?.code;
  return code === 'SUBSCRIPTION_REQUIRED' || (err.status === 402 && !code);
}
