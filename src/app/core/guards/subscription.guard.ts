import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';

/** Pages an expired spa can still open: the subscription screen and the payment result. */
const OPEN_WHEN_EXPIRED = ['/abonelik', '/subscription-result'];

/** Expired subscription: every panel page except the subscription screen redirects there. */
export const subscriptionGuard: CanActivateChildFn = (_route, state) => {
  const auth = inject(AuthService);
  if (!auth.subscriptionExpired()) return true;
  if (OPEN_WHEN_EXPIRED.some((path) => state.url.startsWith(path))) return true;
  return inject(Router).createUrlTree(['/abonelik']);
};
