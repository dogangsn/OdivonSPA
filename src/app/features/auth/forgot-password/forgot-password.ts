import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/auth/auth.service';
import { passwordErrorStatus } from '../../../core/auth/password-links';
import { Logo } from '../../../core/ui/logo/logo';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [FormsModule, RouterLink, MatIconModule, Logo],
  templateUrl: './forgot-password.html',
})
export class ForgotPassword {
  private readonly auth = inject(AuthService);

  readonly email = signal('');
  readonly submitting = signal(false);
  readonly sent = signal(false);
  readonly errorMessage = signal('');

  async submit(): Promise<void> {
    this.errorMessage.set('');
    this.submitting.set(true);
    try {
      await this.auth.resetPassword(this.email());
      this.sent.set(true);
    } catch (err) {
      // Main API answers the same for every address, so a failure never reveals an account.
      this.errorMessage.set(
        passwordErrorStatus(err) === 400
          ? 'Geçerli bir e-posta adresi girin.'
          : 'İstek şu anda gönderilemedi. Lütfen biraz sonra tekrar deneyin.',
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
