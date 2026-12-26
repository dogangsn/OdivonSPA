import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';

export type PasswordLink =
  { valid: false } | { valid: true; purpose: 'setup' | 'reset'; name: string; email: string };

/** Path the password e-mails open: `/sifre-belirle?kod=…`. */
export const PASSWORD_PAGE_PATH = '/sifre-belirle';
const STORAGE_KEY = 'odivon:password-code';

let capturedCode = '';

/**
 * Takes the one-time code out of the address. `main.ts` calls this before the app starts, so the code
 * never reaches analytics, error reports or the router. The tab keeps it, so a page refresh still works.
 */
export function capturePasswordCode(
  win: Pick<Window, 'location' | 'history' | 'sessionStorage'> = window,
): void {
  if (win.location.pathname.replace(/\/$/, '') !== PASSWORD_PAGE_PATH) return;
  const params = new URLSearchParams(win.location.search);
  const code = params.get('kod');
  if (!code) return;
  capturedCode = code;
  try {
    win.sessionStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Storage is blocked: the code lives until the page is refreshed.
  }
  params.delete('kod');
  const rest = params.toString();
  win.history.replaceState(win.history.state, '', PASSWORD_PAGE_PATH + (rest ? `?${rest}` : ''));
}

/** Password links of Main API: the e-mails come from info@odivon.com and open this app's own page. */
@Injectable({ providedIn: 'root' })
export class PasswordLinks {
  // Straight to the backend: these calls need no session, and a stale one must not get in their way.
  private readonly http = new HttpClient(inject(HttpBackend));
  private readonly url = `${environment.apiBaseUrl}/identity/password`;

  /** Code of the e-mailed link this tab was opened with; empty when there is none. */
  code(): string {
    if (capturedCode) return capturedCode;
    try {
      return sessionStorage.getItem(STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  }

  forget(): void {
    capturedCode = '';
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was stored.
    }
  }

  /** "Şifremi unuttum": the answer is the same whether or not the address has an account. */
  async request(email: string): Promise<void> {
    await this.post('request', { email: email.trim().toLowerCase(), product: 'spa' });
  }

  check(code: string): Promise<PasswordLink> {
    return this.post('check', { token: code });
  }

  complete(code: string, password: string): Promise<{ email: string }> {
    return this.post('complete', { token: code, password });
  }

  private async post<T>(action: string, body: object): Promise<T> {
    return (await firstValueFrom(this.http.post<{ data: T }>(`${this.url}/${action}`, body))).data;
  }
}

/** HTTP status of a failed call; 0 when the server could not be reached. */
export function passwordErrorStatus(error: unknown): number {
  return (error as { status?: number } | null)?.status ?? 0;
}
