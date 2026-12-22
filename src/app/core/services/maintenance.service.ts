// src\app\core\services\maintenance.service.ts
// 21.12.2026 "Site under maintenance" for users who already have the DMS open:
//  - site update: every 60 s the app reads /maintenance.on (the switch file, see public/web.config);
//    when it answers "on" a full-screen notice covers every page until the file is removed.
//  - API update: while the API is being published it answers 503 (Azure app_offline); the interceptor
//    reports that here and the same notice shows until an API call works again.
//  - new version deployed (automatic, 21.12.2026): every 60 s the app also reads /index.html; when its main
//    script name changes, or a page's code can no longer be loaded (old files replaced), the site was deployed:
//    the notice asks to reload, so nobody keeps working on the old version.
import { Injectable, NgZone, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

export type MaintenanceReason = 'site' | 'api' | 'update' | null;

@Injectable({ providedIn: 'root' })
export class MaintenanceService {
  readonly reason = signal<MaintenanceReason>(null);
  private timer: any;
  private started = false;
  /** main-XXXX.js of the version running in this browser */
  private readonly runningMain = MaintenanceService.mainScript(document.documentElement.outerHTML);

  constructor(private zone: NgZone) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    this.check();
    // outside Angular so the 60 s timer does not keep change detection busy
    this.zone.runOutsideAngular(() => {
      this.timer = setInterval(() => { this.check(); this.checkVersion(); }, 60000);
      // a page's code file of the old version is gone after a deployment
      window.addEventListener('error', e => { if (MaintenanceService.isChunkError(e?.error ?? e?.message)) this.updated(); });
      window.addEventListener('unhandledrejection', e => { if (MaintenanceService.isChunkError(e?.reason)) this.updated(); });
    });
  }

  private static mainScript(html: string): string | null {
    const m = /\bmain-[A-Za-z0-9]+\.js/.exec(html || '');
    return m ? m[0] : null;
  }

  private static isChunkError(err: any): boolean {
    const text = String(err?.message ?? err ?? '');
    return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(text);
  }

  /** a new build on the server: index.html points at a different main-XXXX.js */
  checkVersion(): void {
    if (!this.runningMain) return;   // ng serve / local dev
    fetch(`/index.html?t=${Date.now()}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(html => {
        const serverMain = MaintenanceService.mainScript(html);
        if (serverMain && serverMain !== this.runningMain) this.updated();
      })
      .catch(() => { /* offline */ });
  }

  private updated(): void {
    this.zone.run(() => { if (this.reason() !== 'site') this.reason.set('update'); });
  }

  /** reads the switch file; on the server without it the request returns the app page instead of "on" */
  check(): void {
    fetch(`/maintenance.on?t=${Date.now()}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.text() : ''))
      .then(text => {
        const on = text.trim().toLowerCase().startsWith('on');
        this.zone.run(() => {
          if (on) this.reason.set('site');
          else if (this.reason() === 'site') { this.reason.set(null); this.checkVersion(); }
        });
      })
      .catch(() => { /* offline or local dev: leave as is */ });
  }

  apiDown(): void { if (this.reason() === null) this.reason.set('api'); }

  /**
   * an API call failed. 503 = being published. Status 0 = the browser got no readable answer: while the API is
   * being published its 503 page has no CORS headers, so it looks like this too - but so does a lost internet
   * connection. A plain "no-cors" request tells them apart: it only succeeds when the server is reachable.
   */
  apiError(status: number): void {
    if (this.reason() !== null) return;
    if (status === 503) { this.zone.run(() => this.apiDown()); return; }
    if (status !== 0 || !navigator.onLine) return;
    const url = `${environment.apiUrl.replace(/\/+$/, '')}/menu?t=${Date.now()}`;
    // a normal request first: if the API answers properly, only that one call failed - not maintenance
    fetch(url, { cache: 'no-store' })
      .then(r => { if (r.status === 503) this.zone.run(() => this.apiDown()); })
      .catch(() => fetch(url, { mode: 'no-cors', cache: 'no-store' })
        .then(() => this.zone.run(() => this.apiDown()))           // server reachable, API not answering: being updated
        .catch(() => { /* network problem, not maintenance */ }));
  }

  /** API being published answers 503 (without CORS headers, so the browser rejects it); any other answer = back */
  pingApi(): void {
    fetch(`${environment.apiUrl.replace(/\/+$/, '')}/menu?t=${Date.now()}`, { cache: 'no-store' })
      .then(r => { if (r.status !== 503) this.zone.run(() => this.apiUp()); })
      .catch(() => { /* still down */ });
  }

  apiUp(): void { if (this.reason() === 'api') this.reason.set(null); }
}
