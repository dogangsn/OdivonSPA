import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { PartnerClaimResult, claimPendingPartner, pendingPartner } from './partner-code';

/**
 * Sends a pending sales partner code (see partner-code.ts) for the signed-in spa owner. Uses
 * HttpClient directly: ApiService replaces MainAPI's own partner messages with generic ones.
 */
@Injectable({ providedIn: 'root' })
export class PartnerClaim {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  run(): Promise<PartnerClaimResult> {
    if (!pendingPartner() || !this.auth.tenantId() || !this.auth.isOwner()) return Promise.resolve({ status: 'none' });
    return claimPendingPartner((body) =>
      firstValueFrom(this.http.post(`${environment.apiBaseUrl}/partners/attribution/claim`, body)),
    );
  }
}
