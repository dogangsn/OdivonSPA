import {
  PENDING_PARTNER_KEY,
  capturePartnerFromUrl,
  claimPendingPartner,
  partnerClaimNotice,
  pendingPartner,
  setPartnerCodeFromForm,
  setPendingPartner,
} from './partner-code';

function httpError(status: number, error: unknown) {
  return Object.assign(new Error(`HTTP ${status}`), { status, error });
}

/** Some Node versions expose an unusable global localStorage over the DOM one; use memory then. */
function ensureStorage(): void {
  if (typeof globalThis.localStorage?.clear === 'function') return;
  const map = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value)),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

describe('partner-code (satış ortağı kodu)', () => {
  beforeEach(() => {
    ensureStorage();
    localStorage.clear();
  });

  it('keeps the first partner link, ignores ?ref= and lets a typed code replace only a typed one', () => {
    expect(capturePartnerFromUrl('?partner=pk7m-2qxa')).toBe('PK7M2QXA');
    expect(pendingPartner()).toEqual({ code: 'PK7M2QXA', source: 'link' });
    expect(capturePartnerFromUrl('?partner=PZZZZZZZ')).toBe('PK7M2QXA');
    expect(capturePartnerFromUrl('?ref=K7M2QX')).toBe('PK7M2QXA');
    expect(setPartnerCodeFromForm('pk7m2qxa')).toBe('PK7M2QXA');
    expect(pendingPartner()?.source).toBe('link');
    expect(setPartnerCodeFromForm('PAAAA111')).toBe('PAAAA111');
    expect(pendingPartner()).toEqual({ code: 'PAAAA111', source: 'code' });
    expect(setPartnerCodeFromForm('')).toBe('');
    expect(pendingPartner()).toBeNull();
    expect(capturePartnerFromUrl('?ref=K7M2QX')).toBe('');
    setPendingPartner('pab', 'code');
    expect(pendingPartner()).toBeNull();
  });

  it('claims the saved code once (enveloped response) and clears it', async () => {
    setPendingPartner('PK7M2QXA', 'link');
    const sent: unknown[] = [];
    const result = await claimPendingPartner(async body => {
      sent.push(body);
      return { success: true, data: { claimed: true, partner: { name: 'Ada Danışmanlık' } } };
    });
    expect(sent).toEqual([{ code: 'PK7M2QXA', source: 'link' }]);
    expect(result).toEqual({ status: 'claimed', partnerName: 'Ada Danışmanlık' });
    expect(localStorage.getItem(PENDING_PARTNER_KEY)).toBeNull();
    expect(partnerClaimNotice(result)?.title).toBe('Satış ortağı kodu işlendi');
    expect(partnerClaimNotice(result, 'en')?.title).toBe('Sales partner code applied');
  });

  it('does not call MainAPI without a code and stays silent when the business is already linked', async () => {
    let calls = 0;
    expect(await claimPendingPartner(async () => (calls++, {}))).toEqual({ status: 'none' });
    expect(calls).toBe(0);
    setPendingPartner('PK7M2QXA', 'code');
    const result = await claimPendingPartner(async () => ({ success: true, data: { claimed: false, reason: 'already_claimed' } }));
    expect(result).toEqual({ status: 'none' });
    expect(partnerClaimNotice(result)).toBeNull();
    expect(pendingPartner()).toBeNull();
  });

  it('keeps the code when MainAPI cannot be reached and drops one MainAPI rejects', async () => {
    setPendingPartner('PK7M2QXA', 'code');
    expect(await claimPendingPartner(() => Promise.reject(httpError(404, { message: 'Cannot POST' })))).toEqual({ status: 'retry' });
    expect(await claimPendingPartner(() => Promise.reject(httpError(0, null)))).toEqual({ status: 'retry' });
    expect(await claimPendingPartner(() => Promise.reject(httpError(503, null)))).toEqual({ status: 'retry' });
    expect(pendingPartner()?.code).toBe('PK7M2QXA');

    const result = await claimPendingPartner(() =>
      Promise.reject(httpError(400, JSON.stringify({ success: false, error: { code: 'PARTNER_INVALID', message: 'Satış ortağı kodu geçersiz.' } }))),
    );
    expect(result).toEqual({ status: 'rejected', message: 'Satış ortağı kodu geçersiz.' });
    expect(pendingPartner()).toBeNull();
    expect(partnerClaimNotice(result)?.text).toBe('Satış ortağı kodu geçersiz.');
    expect(partnerClaimNotice(result, 'en')?.text).toBe('The sales partner code could not be applied.');
  });

  it('drops the code on other client errors without showing a server message', async () => {
    setPendingPartner('PK7M2QXA', 'code');
    const result = await claimPendingPartner(() => Promise.reject(httpError(403, { error: { code: 'FORBIDDEN', message: 'x' } })));
    expect(result).toEqual({ status: 'rejected', message: null });
    expect(pendingPartner()).toBeNull();
  });
});
