import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { subscriptionGuard } from './subscription.guard';

describe('subscriptionGuard', () => {
  const expired = signal(false);
  const run = (url: string) =>
    TestBed.runInInjectionContext(() =>
      subscriptionGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );

  beforeEach(() => {
    expired.set(false);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { subscriptionExpired: expired } }],
    });
  });

  it('lets an active or trial spa open every page', () => {
    expect(run('/musteriler')).toBe(true);
  });

  it('sends an expired spa to the subscription screen but keeps it and the payment result open', () => {
    expired.set(true);
    expect(TestBed.inject(Router).serializeUrl(run('/musteriler') as UrlTree)).toBe('/abonelik');
    expect(run('/abonelik')).toBe(true);
    expect(run('/subscription-result?paymentSession=x&status=pending')).toBe(true);
  });
});
