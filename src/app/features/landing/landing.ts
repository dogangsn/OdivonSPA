import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Logo } from '../../core/ui/logo/logo';
import { BillingCycle, SaasPlan, SubscriptionService } from '../subscription/subscription.service';

type BoardView = 'staff' | 'room';

interface SampleBooking {
  /** Minutes after the board's opening hour. */
  start: number;
  length: number;
  service: string;
  customer: string;
  staff: number;
  room: number;
  status: 'Bekliyor' | 'Onaylandı' | 'Geldi' | 'Tamamlandı';
}

const OPENING_HOUR = 10;
const CLOSING_HOUR = 16;
const BOARD_MINUTES = (CLOSING_HOUR - OPENING_HOUR) * 60;

const STATUS_CLASS: Record<SampleBooking['status'], string> = {
  Bekliyor: 'waiting',
  Onaylandı: 'confirmed',
  Geldi: 'arrived',
  Tamamlandı: 'done',
};

/** Public product page at `/`; signed-in users are sent to the panel by `landingGuard`. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CurrencyPipe, RouterLink, Logo],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  private readonly subscriptions = inject(SubscriptionService);

  readonly year = new Date().getFullYear();
  readonly menuOpen = signal(false);

  readonly sections = [
    { id: 'tek-islem', label: 'Nasıl çalışır' },
    { id: 'ozellikler', label: 'Özellikler' },
    { id: 'paketler', label: 'Paketler' },
    { id: 'sss', label: 'Sorular' },
  ];

  // Sample day: the same bookings, laid out by therapist or by room.
  readonly view = signal<BoardView>('staff');
  readonly columns = computed(() =>
    this.view() === 'staff' ? ['Ece', 'Murat', 'Selin'] : ['Oda 1', 'Oda 2', 'Hamam'],
  );
  readonly hours = Array.from({ length: CLOSING_HOUR - OPENING_HOUR }, (_, i) => `${OPENING_HOUR + i}:00`);
  readonly bookings: SampleBooking[] = [
    { start: 0, length: 60, service: 'Aroma masajı', customer: 'Derya K.', staff: 0, room: 0, status: 'Tamamlandı' },
    { start: 30, length: 90, service: 'Hamam ve köpük', customer: 'Can T.', staff: 1, room: 2, status: 'Tamamlandı' },
    { start: 90, length: 60, service: 'Cilt bakımı', customer: 'Pelin A.', staff: 2, room: 1, status: 'Geldi' },
    { start: 120, length: 60, service: 'İsveç masajı', customer: 'Okan B.', staff: 0, room: 0, status: 'Geldi' },
    { start: 180, length: 60, service: 'Thai masajı', customer: 'Burak S.', staff: 1, room: 0, status: 'Onaylandı' },
    { start: 240, length: 90, service: 'Hamam ve köpük', customer: 'Nil E.', staff: 2, room: 2, status: 'Onaylandı' },
    { start: 270, length: 60, service: 'Aroma masajı', customer: 'Zeynep D.', staff: 0, room: 1, status: 'Bekliyor' },
    { start: 300, length: 60, service: 'Sıcak taş', customer: 'Emre Y.', staff: 1, room: 0, status: 'Bekliyor' },
  ];

  readonly everyone = [
    { title: 'Randevular', text: 'Gün takvimi, terapist ve oda filtreleri, bekliyor durumundan tamamlandıya kadar takip.' },
    { title: 'Seans ve satış', text: 'Hizmet, ek hizmet ve ürün aynı sepette. Ödemeyi birden fazla yönteme bölebilirsiniz.' },
    { title: 'Müşteriler', text: 'İletişim bilgileri ve geçmiş, müşterinin kendi kartında.' },
    { title: 'Seans paketleri', text: 'Paket planınızı oluşturup satışını yapın, kalan hakları görün.' },
    { title: 'Ürün ve stok', text: 'Giriş, fire, sayım ve iade kaydı. Kritik seviyenin altına inen ürün uyarı verir.' },
    { title: 'Günlük kasa', text: 'Nakit, kart ve havale ayrı ayrı. Gün sonunda kasayı kapatın.' },
    { title: 'Görev ve izinler', text: 'Ekibin görevleri ve izin günleri aynı panelde.' },
  ];

  readonly adminOnly = [
    { title: 'Raporlar', text: 'Ciro, seans, gider, personel, prim ve paket raporları. CSV olarak indirin.' },
    { title: 'Prim kuralları', text: 'Hizmete, hizmet türüne ya da personele göre yüzde veya sabit tutar.' },
    { title: 'Giderler', text: 'Gideri girin, net kasayı gelirle birlikte görün.' },
    { title: 'Kullanıcılar ve roller', text: 'Yönetici, resepsiyon ve terapist yetkileri.' },
    { title: 'Denetim kaydı', text: 'Kim, neyi, ne zaman değiştirdi.' },
  ];

  readonly questions = [
    {
      q: 'Bilgisayara program kurmam gerekiyor mu?',
      a: 'Hayır. OdivonSPA tarayıcıda çalışır; bilgisayar, tablet ve telefondan aynı hesaba girersiniz.',
    },
    {
      q: 'Aynı odaya iki randevu yazılabilir mi?',
      a: 'Yazılamaz. Kayıt sırasında terapistin ve odanın dolu olup olmadığı, terapistin izin günü ve çalışma saatleri kontrol edilir.',
    },
    {
      q: 'Seans paketi satan bir işletmeyim, kalan hakları takip eder mi?',
      a: 'Evet. Müşteri paketinden bir seans kullandığında hak otomatik düşer. Tamamı paketten karşılanan seansta ödeme alınmaz.',
    },
    {
      q: 'Terapistler raporları ve prim tutarlarını görür mü?',
      a: 'Raporlar, primler, giderler ve denetim kaydı yalnızca yönetici rolüne açıktır.',
    },
    {
      q: 'Abonelik ödemesi nasıl alınıyor?',
      a: 'Panelin Abonelik ekranından, PayTR güvenli ödeme sayfasında kartla ödersiniz. Kart bilgileriniz Odivon’a iletilmez.',
    },
  ];

  // Live price list; the section offers sign-up without prices when the list cannot be read.
  readonly plans = signal<SaasPlan[]>([]);
  readonly plansState = signal<'loading' | 'ready' | 'error'>('loading');
  readonly cycle = signal<BillingCycle>('monthly');
  readonly visiblePlans = computed(() => this.plans().filter((plan) => this.priceOf(plan) !== null));
  readonly hasBothCycles = computed(
    () => this.plans().some((p) => p.monthly !== null) && this.plans().some((p) => p.yearly !== null),
  );

  constructor() {
    const title = inject(Title);
    const previous = title.getTitle();
    title.setTitle('Spa ve Masaj Salonu Programı | OdivonSPA');
    inject(DestroyRef).onDestroy(() => title.setTitle(previous));
    void this.loadPlans();
  }

  private async loadPlans(): Promise<void> {
    try {
      const { plans } = await this.subscriptions.pricing();
      this.plans.set(plans);
      if (!plans.some((p) => p.monthly !== null)) this.cycle.set('yearly');
      this.plansState.set(this.visiblePlans().length ? 'ready' : 'error');
    } catch {
      this.plansState.set('error');
    }
  }

  priceOf(plan: SaasPlan): number | null {
    return this.cycle() === 'yearly' ? plan.yearly : plan.monthly;
  }

  /** Whole-percent saving of paying yearly instead of twelve months, or null when there is none. */
  savingOf(plan: SaasPlan): number | null {
    if (!plan.monthly || !plan.yearly) return null;
    const saving = Math.floor((1 - plan.yearly / (plan.monthly * 12)) * 100);
    return saving > 0 ? saving : null;
  }

  columnOf(booking: SampleBooking): number {
    return this.view() === 'staff' ? booking.staff : booking.room;
  }

  statusClass(booking: SampleBooking): string {
    return STATUS_CLASS[booking.status];
  }

  topOf(booking: SampleBooking): number {
    return (booking.start / BOARD_MINUTES) * 100;
  }

  heightOf(booking: SampleBooking): number {
    return (booking.length / BOARD_MINUTES) * 100;
  }

  timeOf(booking: SampleBooking): string {
    const minutes = OPENING_HOUR * 60 + booking.start;
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
  }

  /** In-page jump. A plain `#id` link would reload the app because of `<base href="/">`. */
  goTo(event: Event, id: string): void {
    event.preventDefault();
    this.menuOpen.set(false);
    const target = document.getElementById(id);
    if (!target) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  }
}
