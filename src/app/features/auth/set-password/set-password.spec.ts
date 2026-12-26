import { MatIconTestingModule } from '@angular/material/icon/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PasswordLink, PasswordLinks } from '../../../core/auth/password-links';
import { SetPassword } from './set-password';

describe('SetPassword', () => {
  const valid: PasswordLink = {
    valid: true,
    purpose: 'setup',
    name: 'Ayşe',
    email: 'ayse@firma.com',
  };
  let code: string;
  let check: () => Promise<PasswordLink>;
  let complete: () => Promise<{ email: string }>;
  let signIn: (email: string, password: string) => Promise<unknown>;
  let opened: string[];
  let saved: number;

  beforeEach(() => {
    code = 'kod-1';
    check = () => Promise.resolve(valid);
    complete = () => Promise.resolve({ email: 'ayse@firma.com' });
    signIn = () => Promise.resolve(true);
    opened = [];
    saved = 0;
    TestBed.configureTestingModule({
      imports: [SetPassword, MatIconTestingModule],
      providers: [
        provideRouter([]),
        {
          provide: PasswordLinks,
          useValue: {
            code: () => code,
            forget: () => (code = ''),
            check: () => check(),
            complete: () => {
              saved++;
              return complete();
            },
          },
        },
        {
          provide: AuthService,
          useValue: { login: (email: string, password: string) => signIn(email, password) },
        },
      ],
    });
    TestBed.inject(Router).navigateByUrl = (url) => {
      opened.push(String(url));
      return Promise.resolve(true);
    };
  });

  async function render() {
    const fixture = TestBed.createComponent(SetPassword);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const save = async (password: string) => {
      const field = page.querySelector<HTMLInputElement>('#new-password')!;
      field.value = password;
      field.dispatchEvent(new Event('input'));
      page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { page, save };
  }

  it('saves the password, signs in and opens the app', async () => {
    const used: string[] = [];
    signIn = (email, password) => Promise.resolve(used.push(email, password));
    const { page, save } = await render();
    expect(page.querySelector<HTMLInputElement>('#account')!.value).toBe('ayse@firma.com');
    await save('yeni-sifre');
    expect(used).toEqual(['ayse@firma.com', 'yeni-sifre']);
    expect(opened).toEqual(['/panel']);
    expect(code).toBe('');
  });

  it('does not send a password that is too short', async () => {
    const { page, save } = await render();
    await save('kisa');
    expect(saved).toBe(0);
    expect(page.querySelector('#new-password')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('offers a new link when the link is missing, expired or already used', async () => {
    code = '';
    expect((await render()).page.textContent).toContain('Bu bağlantı artık geçerli değil');

    code = 'kod-1';
    check = () => Promise.resolve({ valid: false });
    expect((await render()).page.textContent).toContain('Bu bağlantı artık geçerli değil');

    code = 'kod-1';
    check = () => Promise.resolve(valid);
    complete = () => Promise.reject({ status: 410 });
    const { page, save } = await render();
    await save('yeni-sifre');
    expect(page.textContent).toContain('Bu bağlantı artık geçerli değil');
  });

  it('keeps the form open when saving fails', async () => {
    complete = () => Promise.reject({ status: 0 });
    const { page, save } = await render();
    await save('yeni-sifre');
    expect(page.querySelector('[role="alert"]')!.textContent).toContain(
      'Şifre kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.',
    );
    expect(page.querySelector('form')).not.toBeNull();
    expect(code).toBe('kod-1');
  });

  it('says the password is ready when only the sign-in fails', async () => {
    signIn = () => Promise.reject(new Error('offline'));
    const { page, save } = await render();
    await save('yeni-sifre');
    expect(page.textContent).toContain('Şifreniz hazır');
    expect(opened).toEqual([]);
  });

  it('can check the link again after a network error', async () => {
    check = () => Promise.reject({ status: 0 });
    const { page } = await render();
    expect(page.textContent).toContain('Bağlantı kontrol edilemedi');
    expect(code).toBe('kod-1');
  });
});
