// src\app\shared\maintenance-overlay\maintenance-overlay.ts
// 21.12.2026 full-screen "Site under maintenance" notice on top of every page (see MaintenanceService)
import { Component, OnDestroy, effect } from '@angular/core';
import { MaintenanceService } from '../../core/services/maintenance.service';

@Component({
  selector: 'app-maintenance-overlay',
  standalone: true,
  template: `
    @if (svc.reason()) {
      <div class="mo-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="mo-title">
        <div class="mo-card">
          <div class="mo-icon"><i class="ri-settings-3-line"></i></div>
          <h4 id="mo-title">Website is under construction</h4>
          <p>We are updating the DMS. Please wait for about 10 minutes.</p>
          <p class="mo-muted">{{ svc.reason() === 'api'
                ? 'Your work on this screen is not lost. This message closes by itself when the DMS is ready.'
                : 'Please do not save anything until it is back. This message closes by itself when the DMS is ready.' }}</p>
          <button type="button" class="btn btn-primary btn-sm" (click)="retry()">Try again</button>
        </div>
      </div>
    }
  `,
  styles: [`
    .mo-backdrop { position: fixed; inset: 0; z-index: 20000; display: flex; align-items: center; justify-content: center;
                   padding: 24px; background: rgba(11, 22, 38, .78); backdrop-filter: blur(3px); }
    .mo-card { width: 100%; max-width: 460px; padding: 32px 28px; text-align: center; background: #fff;
               border-radius: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, .35); }
    .mo-icon { width: 64px; height: 64px; margin: 0 auto 16px; display: flex; align-items: center; justify-content: center;
               border-radius: 50%; background: rgba(64, 81, 137, .1); color: #405189; font-size: 34px; }
    .mo-icon i { animation: mo-spin 4s linear infinite; }
    h4 { margin: 0 0 8px; font-weight: 700; }
    p { margin: 0 0 6px; color: #475569; }
    .mo-muted { font-size: 13px; color: #94a3b8; margin-bottom: 18px; }
    @keyframes mo-spin { to { transform: rotate(360deg); } }
  `]
})
export class MaintenanceOverlay implements OnDestroy {
  private apiRetry: any;

  constructor(public svc: MaintenanceService) {
    // API update: retry quietly every 30 s; a page reload brings everything back once it answers again
    effect(() => {
      clearInterval(this.apiRetry);
      if (this.svc.reason() === 'api') this.apiRetry = setInterval(() => this.svc.pingApi(), 30000);
    });
  }

  retry(): void {
    if (this.svc.reason() === 'api') { this.svc.pingApi(); return; }
    this.svc.check();
  }

  ngOnDestroy(): void { clearInterval(this.apiRetry); }
}
