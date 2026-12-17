import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AuthService } from '../../core/auth/auth.service';
import { ApiError } from '../../core/http/api-error';
import {
  BillingCycle,
  CheckoutBuyer,
  PLAN_LABELS,
  SaasPayment,
  SaasPlan,
  SubscriptionService,
} from './subscription.service';

const STATUS_LABELS: Record<string, string> = {
  trial: 'Deneme sürümü',
  active: 'Aktif',
  expired: 'Süresi doldu',
  cancelled: 'İptal edildi',
};

/** Odivon subscription: status, Main API prices and PayTR payment. */
@Component({
  selector: 'app-subscription',
  standalone: true,
  imports: [FormsModule, CurrencyPipe, DatePipe],
  templateUrl: './subscription.html',
})
export class SubscriptionPage {
  readonly auth = inject(AuthService);
  private readonly service = inject(SubscriptionService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly sub = this.auth.subscription;
  readonly plans = signal<SaasPlan[]>([]);
  readonly plansLoading = signal(true);
  readonly plansError = signal<string | null>(null);
  readonly history = signal<SaasPayment[]>([]);
  readonly cycle = signal<BillingCycle>('monthly');
  readonly selected = signal<SaasPlan | null>(null);
  readonly submitting = signal(false);
  readonly checkoutError = signal<string | null>(null);
  /** PayTR secure payment page, shown in an iframe as PayTR requires. */
  readonly paymentFrame = signal<SafeResourceUrl | null>(null);

  readonly planLabels = PLAN_LABELS;
  readonly canPay = computed(() => this.auth.isOwner());
  readonly statusLabel = computed(() => STATUS_LABELS[this.sub()?.membershipStatus ?? ''] ?? 'Bilinmiyor');
  readonly tone = computed(() => {
    const s = this.sub();
    if (!s) return 'neutral';
    if (this.auth.subscriptionExpired()) return 'danger';
    if (s.inGrace || (s.daysLeft !== null && s.daysLeft <= 7)) return 'warning';
    return 'ok';
  });
  readonly visiblePlans = computed(() => this.plans().filter((plan) => this.priceOf(plan) !== null));
  readonly yearlySaving = computed(() => {
    const plan = this.plans().find((p) => p.monthly && p.yearly);
    if (!plan?.monthly || !plan.yearly) return null;
    const saving = Math.round((1 - plan.yearly / (plan.monthly * 12)) * 100);
    return saving > 0 ? saving : null;
  });

  buyer: CheckoutBuyer = {
    name: '',
    surname: '',
    identityNumber: '',
    email: this.auth.user()?.email ?? '',
    gsmNumber: '',
    address: '',
    city: '',
  };

  constructor() {
    const [first, ...rest] = (this.auth.user()?.displayName ?? '').trim().split(/\s+/).filter(Boolean);
    if (first) {
      this.buyer.name = rest.length ? [first, ...rest.slice(0, -1)].join(' ') : first;
      this.buyer.surname = rest.at(-1) ?? '';
    }
    void this.load();
  }

  private async load(): Promise<void> {
    // Refresh /spa/me so the status reflects a payment made in another tab.
    void this.auth.forceRefreshClaims().catch(() => undefined);
    try {
      const pricing = await this.service.pricing();
      this.plans.set(pricing.plans);
      if (!pricing.plans.some((p) => p.monthly !== null) && pricing.plans.some((p) => p.yearly !== null)) {
        this.cycle.set('yearly');
      }
    } catch (error) {
      this.plansError.set(error instanceof ApiError ? error.message : 'Paket fiyatları alınamadı.');
    } finally {
      this.plansLoading.set(false);
    }
    if (this.canPay()) {
      this.service.history().then((items) => this.history.set(items)).catch(() => undefined);
    }
  }

  priceOf(plan: SaasPlan): number | null {
    return this.cycle() === 'yearly' ? plan.yearly : plan.monthly;
  }

  isCurrent(plan: SaasPlan): boolean {
    const s = this.sub();
    return s?.membershipStatus === 'active' && s.planId === plan.id;
  }

  choose(plan: SaasPlan): void {
    this.checkoutError.set(null);
    this.selected.set(plan);
  }

  cancel(): void {
    this.selected.set(null);
    this.paymentFrame.set(null);
    this.checkoutError.set(null);
  }

  async pay(): Promise<void> {
    const plan = this.selected();
    if (!plan || this.submitting()) return;
    const problem = this.validate();
    if (problem) {
      this.checkoutError.set(problem);
      return;
    }
    this.submitting.set(true);
    this.checkoutError.set(null);
    try {
      const session = await this.service.startCheckout(plan.id, this.cycle(), {
        ...this.buyer,
        gsmNumber: this.buyer.gsmNumber.replace(/[^\d+]/g, ''),
      });
      if (!session.paymentPageUrl) throw new Error('Ödeme sayfası oluşturulamadı.');
      this.paymentFrame.set(this.sanitizer.bypassSecurityTrustResourceUrl(session.paymentPageUrl));
    } catch (error) {
      this.checkoutError.set(
        error instanceof ApiError && error.message
          ? error.message
          : 'Ödeme başlatılamadı. Lütfen tekrar deneyin.',
      );
    } finally {
      this.submitting.set(false);
    }
  }

  private validate(): string | null {
    const b = this.buyer;
    if (!b.name.trim() || !b.surname.trim()) return 'Ad ve soyad gerekli.';
    if (!/^\d{11}$/.test(b.identityNumber.trim())) return 'T.C. kimlik numarası 11 haneli olmalı.';
    if (!/^\S+@\S+\.\S+$/.test(b.email.trim())) return 'Geçerli bir e-posta girin.';
    if (b.gsmNumber.replace(/\D/g, '').length < 10) return 'Geçerli bir cep telefonu girin.';
    if (!b.address.trim() || !b.city.trim()) return 'Fatura adresi ve şehir gerekli.';
    return null;
  }
}
