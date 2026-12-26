import { Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { PasswordLinks, passwordErrorStatus } from '../../../core/auth/password-links';
import { Logo } from '../../../core/ui/logo/logo';

/** Opened by the password links in our e-mails: `/sifre-belirle?kod=…`. */
@Component({
  selector: 'app-set-password',
  standalone: true,
  imports: [RouterLink, MatIconModule, Logo],
  templateUrl: './set-password.html',
})
export class SetPassword {
  private readonly links = inject(PasswordLinks);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly state = signal<'loading' | 'form' | 'invalid' | 'failed' | 'done'>('loading');
  readonly purpose = signal<'setup' | 'reset'>('reset');
  readonly email = signal('');
  readonly password = signal('');
  readonly visible = signal(false);
  readonly busy = signal(false);
  readonly tooShort = signal(false);
  readonly error = signal('');

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    const code = this.links.code();
    if (!code) {
      this.state.set('invalid');
      return;
    }
    this.state.set('loading');
    try {
      const link = await this.links.check(code);
      if (!link.valid) {
        this.reject();
        return;
      }
      this.purpose.set(link.purpose);
      this.email.set(link.email);
      this.state.set('form');
    } catch {
      this.state.set('failed');
    }
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;
    const password = this.password();
    this.error.set('');
    this.tooShort.set(password.length < 8);
    if (this.tooShort()) return;

    this.busy.set(true);
    try {
      const { email } = await this.links.complete(this.links.code(), password);
      this.links.forget();
      await this.enter(email, password);
    } catch (error) {
      const status = passwordErrorStatus(error);
      if (status === 410) this.reject();
      else
        this.error.set(
          status === 429
            ? 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.'
            : 'Şifre kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.',
        );
    } finally {
      this.busy.set(false);
    }
  }

  private reject(): void {
    this.links.forget();
    this.state.set('invalid');
  }

  /** The password is saved by now: a failed sign-in must not look like a failed save. */
  private async enter(email: string, password: string): Promise<void> {
    try {
      const hasTenant = await this.auth.login(email, password);
      await this.router.navigateByUrl(hasTenant ? '/panel' : '/auth/onboarding', {
        replaceUrl: true,
      });
    } catch {
      this.state.set('done');
    }
  }
}
