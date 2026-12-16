/**
 * Odivon satış ortaklığı programı: bir satış ortağının kodu odivon.com bağlantısından (`?partner=KOD`,
 * source `link`) gelir ya da kayıt formunda elle yazılır (source `code`). Kod, yeni işletmenin sahibi
 * ilk kez giriş yapana kadar `localStorage`'da bekler; sonra MainAPI'ye
 * `POST /partners/attribution/claim { code, source }` ile bildirilir. Ürünün kendi müşteri davet
 * parametresi `?ref=` ile karışmaz.
 *
 * MainAPI kuralları: kayıttan sonraki 14 gün içinde, yalnızca işletme sahibi (owner), ilk geçerli kod
 * kazanır; tavsiye koduyla gelen işletmeye ayrıca satış ortağı kodu bağlanamaz.
 *
 * Bu dosya Angular'a bağlı değildir ve tüm Odivon ürünlerinde aynıdır (kaynak: OdivonDiet
 * `core/billing/partner-claim.ts`). Değiştirirsen diğer ürünlerdeki kopyaları da güncelle.
 */
export const PENDING_PARTNER_KEY = 'odivon:pending-partner';

export type PartnerSource = 'link' | 'code';

export interface PendingPartner {
  readonly code: string;
  readonly source: PartnerSource;
}

/**
 * - `claimed`: işletme satış ortağına bağlandı.
 * - `rejected`: MainAPI kodu kabul etmedi (geçersiz, süre doldu, tavsiye koduyla gelmiş…); kod silindi.
 * - `none`: gönderilecek kod yok ya da işletme zaten bağlı; kullanıcıya bir şey gösterme.
 * - `retry`: MainAPI'ye ulaşılamadı; kod sonraki girişte yeniden denenir.
 */
export type PartnerClaimResult =
  | { readonly status: 'claimed'; readonly partnerName: string | null }
  | { readonly status: 'rejected'; readonly message: string | null }
  | { readonly status: 'none' }
  | { readonly status: 'retry' };

export function normalizePartnerCode(code: string | null | undefined): string {
  return (code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

export function pendingPartner(): PendingPartner | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_PARTNER_KEY) ?? 'null') as Partial<PendingPartner> | null;
    const code = normalizePartnerCode(value?.code);
    return code.length >= 4 ? { code, source: value?.source === 'link' ? 'link' : 'code' } : null;
  } catch {
    return null;
  }
}

export function clearPendingPartner(): void {
  try {
    localStorage.removeItem(PENDING_PARTNER_KEY);
  } catch {}
}

/** Saves a code (an empty or too short one clears it). Returns the normalised code, or ''. */
export function setPendingPartner(code: string | null | undefined, source: PartnerSource): string {
  const normalized = normalizePartnerCode(code);
  try {
    if (normalized.length >= 4) localStorage.setItem(PENDING_PARTNER_KEY, JSON.stringify({ code: normalized, source }));
    else localStorage.removeItem(PENDING_PARTNER_KEY);
  } catch {}
  return normalized.length >= 4 ? normalized : '';
}

/** Keeps `?partner=` from the address bar; an earlier code that came from a link is not replaced. */
export function capturePartnerFromUrl(search: string): string {
  const code = new URLSearchParams(search).get('partner');
  const existing = pendingPartner();
  if (!code || existing?.source === 'link') return existing?.code ?? '';
  return setPendingPartner(code, 'link');
}

/** The sign-up form's optional field: a code typed there; the link's own code keeps its `link` source. */
export function setPartnerCodeFromForm(value: string | null | undefined): string {
  const existing = pendingPartner();
  const source: PartnerSource = existing?.source === 'link' && existing.code === normalizePartnerCode(value) ? 'link' : 'code';
  return setPendingPartner(value, source);
}

let inFlight: Promise<PartnerClaimResult> | null = null;

/**
 * Sends the saved code once. `send` posts `{ code, source }` to `/partners/attribution/claim` with
 * the product's own authenticated HTTP client and resolves with the response body. Call it only for
 * a signed-in, non-demo business owner. The code is dropped once MainAPI has answered; it is kept
 * only when MainAPI could not be reached (network, 401, 404, 408, 426 old client, 429, 5xx).
 */
export function claimPendingPartner(send: (body: PendingPartner) => Promise<unknown>): Promise<PartnerClaimResult> {
  const pending = pendingPartner();
  if (!pending) return Promise.resolve({ status: 'none' });
  if (inFlight) return inFlight;
  inFlight = (async (): Promise<PartnerClaimResult> => {
    try {
      const raw = (await send(pending)) as { data?: ClaimBody } & ClaimBody;
      clearPendingPartner();
      // MainAPI wraps every response in { success, data }.
      const body: ClaimBody = raw?.data ?? raw ?? {};
      return body.claimed === true ? { status: 'claimed', partnerName: body.partner?.name ?? null } : { status: 'none' };
    } catch (error) {
      const { status, code, message } = partnerErrorDetails(error);
      const ours = code.startsWith('PARTNER_');
      const unreachable = [0, 401, 404, 408, 426, 429].includes(status) || status >= 500;
      if (!ours && unreachable) {
        return { status: 'retry' };
      }
      clearPendingPartner();
      return { status: 'rejected', message: ours ? message : null };
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Short Turkish/English notice for a claim result; null when there is nothing to tell the user. */
export function partnerClaimNotice(result: PartnerClaimResult, lang = 'tr'): { title: string; text: string } | null {
  const tr = !lang || lang.toLowerCase().startsWith('tr');
  if (result.status === 'claimed') {
    return tr
      ? { title: 'Satış ortağı kodu işlendi', text: result.partnerName ? `İşletmeniz Odivon satış ortağınız ${result.partnerName} ile eşleştirildi.` : 'İşletmeniz Odivon satış ortağınızla eşleştirildi.' }
      : { title: 'Sales partner code applied', text: result.partnerName ? `Your business is now linked to your Odivon sales partner ${result.partnerName}.` : 'Your business is now linked to your Odivon sales partner.' };
  }
  if (result.status === 'rejected') {
    const fallback = tr ? 'Satış ortağı kodu işlenemedi.' : 'The sales partner code could not be applied.';
    // MainAPI's own explanation is Turkish; other languages get the plain sentence.
    return { title: tr ? 'Satış ortağı kodu' : 'Sales partner code', text: tr && result.message ? result.message : fallback };
  }
  return null;
}

type ClaimBody = { claimed?: boolean; reason?: string; partner?: { name?: string | null } };

function partnerErrorDetails(error: unknown): { status: number; code: string; message: string | null } {
  const e = (error ?? {}) as Record<string, unknown>;
  const status = typeof e['status'] === 'number' ? e['status'] : typeof e['statusCode'] === 'number' ? e['statusCode'] : 0;
  let body: unknown = e['error'] ?? e['body'] ?? e['details'];
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {}
  }
  const envelope = (body && typeof body === 'object' ? body : {}) as { error?: { code?: unknown; message?: unknown }; code?: unknown; message?: unknown };
  const inner = envelope.error && typeof envelope.error === 'object' ? envelope.error : envelope;
  const code = [inner.code, e['apiCode'], e['code']].find((value): value is string => typeof value === 'string') ?? '';
  const rawMessage = typeof inner.message === 'string' ? inner.message : typeof e['message'] === 'string' ? (e['message'] as string) : '';
  return { status, code, message: rawMessage.trim() || null };
}
