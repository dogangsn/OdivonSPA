import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { capturePartnerFromUrl } from './core/partner/partner-code';
import { ThemeService } from './core/services/theme.service';
import { VersionService } from './core/version/version.service';
import { UpdateBanner } from './shared/components/update-banner/update-banner';

@Component({
  imports: [RouterOutlet, UpdateBanner],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly theme = inject(ThemeService);
  private readonly version = inject(VersionService);

  constructor() {
    this.version.start();
    // Satış ortağı bağlantısı (odivon.com → ?partner=KOD): işletme sahibinin ilk girişine kadar saklanır.
    if (typeof window !== 'undefined') capturePartnerFromUrl(window.location.search);
  }
}
