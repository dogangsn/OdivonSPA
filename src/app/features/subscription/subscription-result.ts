import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PaymentStatus, SubscriptionService } from './subscription.service';

const POLL_MS = 3_000;
const POLL_LIMIT = 40; // ~2 minutes

/**
 * PayTR sends the buyer here (Main API `returnUrl`). The result itself arrives at Main API by
 * PayTR's server notification, so this page polls the payment session until it settles.
 */
@Component({
  selector: 'app-subscription-result',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="max-w-xl mx-auto odv-panel p-8 text-center space-y-4">
      @switch (status()) {
        @case ('succeeded') {
          <h1 class="odv-page-title">Ödeme alındı</h1>
          <p class="text-slate-600 dark:text-slate-300">Aboneliğiniz uzatıldı. Teşekkür ederiz!</p>
          <a routerLink="/panel" class="odv-btn-primary inline-flex">Panele dön</a>
        }
        @case ('failed') {
          <h1 class="odv-page-title">Ödeme tamamlanamadı</h1>
          <p class="text-slate-600 dark:text-slate-300">Kartınızdan tutar çekilmedi. Farklı bir kartla tekrar deneyebilirsiniz.</p>
          <a routerLink="/abonelik" class="odv-btn-primary inline-flex">Aboneliğe dön</a>
        }
        @case ('timeout') {
          <h1 class="odv-page-title">Ödeme onayı bekleniyor</h1>
          <p class="text-slate-600 dark:text-slate-300">
            PayTR'den onay henüz gelmedi. Birkaç dakika içinde abonelik ekranında güncellenecektir.
          </p>
          <a routerLink="/abonelik" class="odv-btn-primary inline-flex">Aboneliğe dön</a>
        }
        @default {
          <h1 class="odv-page-title">Ödeme kontrol ediliyor...</h1>
          <p class="text-slate-500 dark:text-slate-400">Lütfen bu sayfayı kapatmayın.</p>
        }
      }
    </div>
  `,
})
export class SubscriptionResult {
  private readonly auth = inject(AuthService);
  private readonly service = inject(SubscriptionService);
  readonly status = signal<'checking' | 'succeeded' | 'failed' | 'timeout'>('checking');
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // PayTR runs in an iframe on /abonelik and redirects that frame here: break out to the top window.
    if (typeof window !== 'undefined' && window.top && window.top !== window.self) {
      try {
        window.top.location.href = window.location.href;
        return;
      } catch {
        /* different origin: stay in the frame */
      }
    }
    const params = inject(ActivatedRoute).snapshot.queryParamMap;
    const id = params.get('paymentSession');
    inject(DestroyRef).onDestroy(() => this.timer && clearTimeout(this.timer));
    if (!id) {
      this.status.set(params.get('status') === 'failed' ? 'failed' : 'timeout');
      return;
    }
    void this.poll(id, 0);
  }

  private async poll(id: string, attempt: number): Promise<void> {
    let status: PaymentStatus | null = null;
    try {
      status = (await this.service.session(id)).status;
    } catch {
      status = null;
    }
    if (status === 'succeeded') {
      await this.auth.forceRefreshClaims().catch(() => undefined);
      this.status.set('succeeded');
      return;
    }
    if (status === 'failed' || status === 'abandoned') {
      this.status.set('failed');
      return;
    }
    if (attempt >= POLL_LIMIT) {
      this.status.set('timeout');
      return;
    }
    this.timer = setTimeout(() => void this.poll(id, attempt + 1), POLL_MS);
  }
}
