import { registerLocaleData } from '@angular/common';
import localeTr from '@angular/common/locales/tr';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SaasPricing, SubscriptionService } from '../subscription/subscription.service';
import { Landing } from './landing';

const PRICING: SaasPricing = {
  currency: 'TRY',
  updatedAt: null,
  plans: [
    { id: 'starter', name: 'Başlangıç', monthly: 100, yearly: 900 },
    { id: 'pro', name: 'Profesyonel', monthly: 200, yearly: null },
  ],
};

describe('Landing', () => {
  beforeAll(() => registerLocaleData(localeTr));

  async function render(pricing: () => Promise<SaasPricing>) {
    TestBed.configureTestingModule({
      imports: [Landing],
      providers: [provideRouter([]), { provide: SubscriptionService, useValue: { pricing } }],
    });
    const fixture = TestBed.createComponent(Landing);
    await fixture.whenStable();
    fixture.detectChanges();
    return { page: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, fixture };
  }

  it('shows only the plans sold in the chosen cycle', async () => {
    const { page, el, fixture } = await render(() => Promise.resolve(PRICING));
    expect(el.querySelectorAll('.plan').length).toBe(2);

    page.cycle.set('yearly');
    fixture.detectChanges();
    expect(el.querySelectorAll('.plan').length).toBe(1);
    expect(el.querySelector('.saving')?.textContent).toContain('%25');
  });

  it('keeps the page usable when prices cannot be loaded', async () => {
    const { el } = await render(() => Promise.reject(new Error('offline')));
    expect(el.querySelectorAll('.plan').length).toBe(0);
    expect(el.querySelector('.plans-note')?.textContent).toContain('gösterilemiyor');
  });

  it('has a sample day without double-booked therapists or rooms', async () => {
    const { page } = await render(() => Promise.resolve(PRICING));
    for (const key of ['staff', 'room'] as const) {
      for (const a of page.bookings) {
        for (const b of page.bookings) {
          if (a === b || a[key] !== b[key]) continue;
          expect(a.start + a.length <= b.start || b.start + b.length <= a.start).toBe(true);
        }
      }
    }
  });
});
