import { Injectable, inject } from '@angular/core';
import { ApiService } from '../../../core/http/api.service';
import { StaffRole } from '../../../core/models';
import { DataRefreshService } from '../../../core/services/data-refresh.service';

export interface StaffInvite {
  staffId: string;
  /** Page where the invited person sets a password; to pass on by hand when the e-mail did not go out. */
  resetLink: string;
  /** Missing on an older Main API, which sends no invitation e-mail. */
  emailSent?: boolean;
}

@Injectable({ providedIn: 'root' })
export class StaffAdminService {
  private readonly api = inject(ApiService);
  private readonly refresh = inject(DataRefreshService);

  async inviteStaffUser(input: { email: string; ad: string; role: StaffRole }): Promise<StaffInvite> {
    const result = await this.api.post<StaffInvite>('/spa/staff/invite', input);
    this.refresh.notifyChanged();
    return result;
  }

  async setStaffRole(staffId: string, role: StaffRole): Promise<void> {
    await this.api.patch(`/spa/staff/${staffId}/role`, { role });
    this.refresh.notifyChanged();
  }

  async deactivateStaffUser(staffId: string): Promise<void> {
    await this.api.post(`/spa/staff/${staffId}/deactivate`);
    this.refresh.notifyChanged();
  }
}
