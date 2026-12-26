import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { PasswordLinks, capturePasswordCode } from './password-links';

describe('PasswordLinks', () => {
  const url = `${environment.apiBaseUrl}/identity/password`;
  let links: PasswordLinks;
  let http: HttpTestingController;

  /** Opens `address` in a stand-in window; returns the addresses it was rewritten to. */
  function open(address: string): string[] {
    const { pathname, search } = new URL(address, 'https://app.test');
    const rewritten: string[] = [];
    capturePasswordCode({
      location: { pathname, search } as Location,
      history: {
        state: null,
        replaceState: (_: unknown, __: string, to: string) => rewritten.push(to),
      } as unknown as History,
      sessionStorage,
    });
    return rewritten;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    links = TestBed.inject(PasswordLinks);
    http = TestBed.inject(HttpTestingController);
    links.forget();
  });

  afterEach(() => http.verify());

  it('takes the code out of the address and keeps the rest', () => {
    expect(open('/sifre-belirle?kod=abc&dil=en')).toEqual(['/sifre-belirle?dil=en']);
    expect(links.code()).toBe('abc');
    links.forget();
    expect(links.code()).toBe('');
  });

  it('ignores codes on other pages', () => {
    expect(open('/?kod=abc')).toEqual([]);
    expect(links.code()).toBe('');
  });

  it('asks Main API for the reset e-mail', async () => {
    const sent = links.request('  Ayse@Firma.com ');
    const call = http.expectOne(`${url}/request`);
    expect(call.request.body).toEqual({ email: 'ayse@firma.com', product: 'spa' });
    call.flush({ data: { received: true } });
    await sent;
  });

  it('checks a link and saves the password', async () => {
    const checked = links.check('abc');
    const check = http.expectOne(`${url}/check`);
    expect(check.request.body).toEqual({ token: 'abc' });
    check.flush({ data: { valid: false } });
    expect(await checked).toEqual({ valid: false });

    const saved = links.complete('abc', 'yeni-sifre');
    const complete = http.expectOne(`${url}/complete`);
    expect(complete.request.body).toEqual({ token: 'abc', password: 'yeni-sifre' });
    complete.flush({ data: { email: 'ayse@firma.com' } });
    expect((await saved).email).toBe('ayse@firma.com');
  });
});
