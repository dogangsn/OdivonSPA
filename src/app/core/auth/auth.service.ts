import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Auth,
  GoogleAuthProvider,
  User,
  authState,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from '@angular/fire/auth';
import { StaffRole, SubscriptionState, TenantClaims } from '../models';
import { ApiError } from '../http/api-error';
import { ApiService } from '../http/api.service';
import { PasswordLinks } from './password-links';

/** `GET /spa/me` — the caller's tenant and spa role, resolved by Main API from its user profile. */
interface SpaMe {
  tenantId: string;
  tenantName: string;
  role: StaffRole | null;
  isOwner: boolean;
  /** Missing on an older Main API: treated as an open subscription. */
  subscription?: SubscriptionState | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly api = inject(ApiService);
  private readonly passwordLinks = inject(PasswordLinks);

  private readonly _user = signal<User | null | undefined>(undefined);
  private readonly _claims = signal<TenantClaims | null>(null);
  private readonly _tenantName = signal<string | null>(null);
  private readonly _ready = signal(false);
  private readonly _owner = signal(false);
  private readonly _subscription = signal<SubscriptionState | null>(null);

  /** `undefined` = auth state not yet resolved, `null` = signed out. */
  readonly user = this._user.asReadonly();
  readonly claims = this._claims.asReadonly();
  readonly tenantName = this._tenantName.asReadonly();

  readonly isReady = this._ready.asReadonly();
  readonly isAuthenticated = computed(() => !!this._user());
  readonly tenantId = computed(() => this._claims()?.tenantId ?? null);
  readonly role = computed(() => this._claims()?.role ?? null);
  readonly isAdmin = computed(() => this.role() === 'admin');
  readonly isReception = computed(() => this.role() === 'reception');
  readonly isTherapist = computed(() => this.role() === 'therapist');
  /** The tenant's owner (Main API `isOwner`), e.g. for the sales partner code. */
  readonly isOwner = this._owner.asReadonly();
  /** Odivon subscription of the tenant (trial, paid period, grace), from `/spa/me`. */
  readonly subscription = this._subscription.asReadonly();
  /** Trial or paid period (plus grace days) is over: Main API refuses spa data until renewal. */
  readonly subscriptionExpired = computed(() => {
    const status = this._subscription()?.membershipStatus;
    return status === 'expired' || status === 'cancelled';
  });

  constructor() {
    authState(this.auth).subscribe(async (user) => {
      // Make the freshly restored Firebase user available to the API interceptor before
      // it asks Firebase for the ID token.
      this._user.set(user);
      try {
        await this.loadMembership(user);
      } catch (error) {
        this._claims.set(null);
        console.error('İşletme üyeliği okunamadı.', error);
      } finally {
        // Guards must wait for the membership, not just the Firebase user object.
        this._ready.set(true);
      }
    });
  }

  /** Firebase ID token for calling Odivon Main API — auto-refreshes near expiry. */
  async getIdToken(): Promise<string | null> {
    // Auth state notifications may arrive after sign-in resolves. The onboarding
    // request must still carry the freshly signed-in user's token.
    const user = this.auth.currentUser;
    return user ? user.getIdToken() : null;
  }

  /** Call after any request that changes this user's tenant or role (onboarding, role change). */
  async forceRefreshClaims(): Promise<void> {
    await this.loadMembership(this.auth.currentUser);
  }

  /** Main API answered 402 SUBSCRIPTION_REQUIRED: lock the panel until `/spa/me` says otherwise. */
  markSubscriptionExpired(): void {
    const current = this._subscription();
    this._subscription.set({
      membershipStatus: 'expired',
      subscriptionEndsAt: current?.subscriptionEndsAt ?? null,
      graceEndsAt: current?.graceEndsAt ?? null,
      inGrace: false,
      planId: current?.planId ?? null,
      billingCycle: current?.billingCycle ?? null,
      trialEndsAt: current?.trialEndsAt ?? null,
      graceDays: current?.graceDays ?? 0,
      daysLeft: current?.daysLeft ?? null,
    });
  }

  /**
   * Reads the tenant and role from Main API. A signed-in user without a profile yet (fresh
   * sign-up, first Google login) gets `false` and is sent to onboarding.
   */
  private async loadMembership(user: User | null): Promise<boolean> {
    if (!user) {
      this._claims.set(null);
      this._tenantName.set(null);
      this._owner.set(false);
      this._subscription.set(null);
      return false;
    }
    try {
      const me = await this.api.get<SpaMe>('/spa/me');
      const claims = me.role ? { tenantId: me.tenantId, role: me.role } : null;
      this._claims.set(claims);
      this._tenantName.set(me.tenantName);
      this._owner.set(!!claims && me.isOwner === true);
      this._subscription.set(me.subscription ?? null);
      return !!claims;
    } catch (error) {
      if (error instanceof ApiError && error.apiCode === 'USER_NOT_FOUND') {
        this._claims.set(null);
        return false;
      }
      throw error;
    }
  }

  /** Resolves after the membership is loaded, so callers can navigate without racing the auth guard. */
  async login(email: string, password: string): Promise<boolean> {
    const credential = await signInWithEmailAndPassword(this.auth, email, password);

    // E-posta doğrulama kontrolü: Doğrulanmamış hesaplar için oturum sonlandırılır.
    if (!credential.user.emailVerified) {
      await credential.user.reload();
      if (!this.auth.currentUser?.emailVerified) {
        await signOut(this.auth);
        this._user.set(null);
        this._claims.set(null);
        const err = new Error('auth/email-not-verified');
        (err as { code?: string; email?: string }).code = 'auth/email-not-verified';
        (err as { code?: string; email?: string }).email = email;
        throw err;
      }
    }

    this._user.set(credential.user);
    return this.loadMembership(credential.user);
  }

  /** Registers a new spa tenant and owner profile via Main API, triggering the email verification flow. */
  async register(input: {
    tenantName: string;
    displayName?: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<{ email: string; displayName: string; tenantName: string }> {
    await this.api.post('/identity/register', {
      email: input.email.trim().toLowerCase(),
      password: input.password,
      tenantName: input.tenantName.trim(),
      module: 'spa',
      displayName: input.displayName?.trim() || undefined,
      phone: input.phone?.trim() || undefined,
    });

    return {
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName?.trim() || input.tenantName.trim(),
      tenantName: input.tenantName.trim(),
    };
  }

  /** Verifies email address with the token sent to the user's inbox. */
  async verifyEmail(token: string): Promise<{ success: boolean; email?: string }> {
    return this.api.post<{ success: boolean; email?: string }>('/identity/verify-email', { token });
  }

  /** Re-sends the verification link to the given email address. */
  async resendVerification(email: string): Promise<{ success: boolean }> {
    return this.api.post<{ success: boolean }>('/identity/resend-verification', {
      email: email.trim().toLowerCase(),
    });
  }

  /** Returns `true` when the account already belongs to a tenant, `false` when it still needs onboarding. */
  async loginWithGoogle(): Promise<boolean> {
    const credential = await signInWithPopup(this.auth, new GoogleAuthProvider());
    this._user.set(credential.user);
    return this.loadMembership(credential.user);
  }

  /** Creates the Firebase Auth user only — the tenant is created by `POST /spa/onboarding`. */
  async registerAuthUser(email: string, password: string): Promise<User> {
    const credential = await createUserWithEmailAndPassword(this.auth, email, password);
    this._user.set(credential.user);
    return credential.user;
  }

  async resetPassword(email: string): Promise<void> {
    await this.passwordLinks.request(email);
  }

  async logout(): Promise<void> {
    await signOut(this.auth);
  }
}
