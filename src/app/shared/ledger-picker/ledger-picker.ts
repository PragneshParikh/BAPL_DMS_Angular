// src\app\shared\ledger-picker\ledger-picker.ts
// 28.12.2026 "Change customer ledger" under Customer Name on the B2C / B2B job card forms: search the dealer's
// customer ledgers (Customer Ledger page) and pick one; the form takes its name, mobile, e-mail and address.
// The button is a page button right ("Change customer ledger") - RightsDomGuard hides it for users without it.
import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface CustomerLedger {
  id: number; ledgerCode?: string | null; ledgerName?: string | null; mobileNumber?: string | null; alternateMobileNo?: string | null;
  email?: string | null; address1?: string | null; address2?: string | null; city?: string | null; state?: string | null;
  pin?: string | null; gstNo?: string | null; dealerCode?: string | null;
}

@Component({
  selector: 'app-ledger-picker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="lp">
      @if (!open) {
        <button type="button" class="btn btn-soft-primary btn-sm mt-1" data-right="Change customer ledger" (click)="start()" [disabled]="disabled">
          <i class="ri-user-search-line me-1"></i>Change customer ledger
        </button>
      } @else {
        <div class="lp-box mt-1" data-right="Change customer ledger">
          <div class="input-group input-group-sm">
            <span class="input-group-text"><i class="ri-search-line"></i></span>
            <input class="form-control" placeholder="Search ledger name, mobile or code…" [(ngModel)]="term" (ngModelChange)="search$.next($event)" autofocus>
            <button type="button" class="btn btn-light border" (click)="close()" title="Close"><i class="ri-close-line"></i></button>
          </div>
          <div class="lp-list">
            @if (loading) { <div class="lp-msg">Searching…</div> }
            @for (l of results; track l.id) {
              <button type="button" class="lp-item" (click)="pick(l)">
                <span class="lp-name">{{ l.ledgerName }}</span>
                <span class="lp-sub">{{ l.mobileNumber || '-' }}{{ l.ledgerCode ? ' · ' + l.ledgerCode : '' }}{{ l.city ? ' · ' + l.city : '' }}</span>
              </button>
            } @empty {
              @if (!loading) { <div class="lp-msg">{{ error || 'No customer ledger found.' }}</div> }
            }
          </div>
        </div>
      }
    </div>`,
  styles: [`
    .lp-box { position: relative; }
    .lp-list { max-height: 230px; overflow: auto; border: 1px solid #e9ebec; border-top: 0; border-radius: 0 0 6px 6px; background: #fff; }
    .lp-item { display: flex; flex-direction: column; align-items: flex-start; width: 100%; border: 0; border-bottom: 1px solid #f3f4f6;
      background: #fff; padding: .4rem .6rem; text-align: left; }
    .lp-item:hover { background: rgba(64,81,137,.07); }
    .lp-name { font-size: .8125rem; font-weight: 600; color: #212529; } .lp-sub { font-size: .72rem; color: #878a99; }
    .lp-msg { padding: .5rem .6rem; font-size: .78rem; color: #878a99; }
  `]
})
export class LedgerPicker implements OnDestroy {
  /** dealer whose ledgers are listed (SuperAdmin / Admin); dealers and their staff always get their own */
  @Input() dealerCode: string | null | undefined;
  @Input() disabled = false;
  @Output() picked = new EventEmitter<CustomerLedger>();

  open = false;
  term = '';
  results: CustomerLedger[] = [];
  loading = false;
  error = '';
  readonly search$ = new Subject<string>();
  private sub: Subscription;

  constructor(private http: HttpClient) {
    this.sub = this.search$.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      tap(() => { this.loading = true; this.error = ''; }),
      switchMap(t => {
        let p = new HttpParams().set('term', (t || '').trim());
        if (this.dealerCode) p = p.set('dealerCode', this.dealerCode);
        return this.http.get<CustomerLedger[]>(`${environment.apiUrl}/customer-ledger-lookup`, { params: p }).pipe(
          catchError(e => { this.error = e?.error?.message || 'Could not load customer ledgers.'; return of([] as CustomerLedger[]); }));
      })
    ).subscribe(r => { this.results = r || []; this.loading = false; });
  }

  start(): void { this.open = true; this.term = ''; this.search$.next(' '); this.search$.next(''); }
  close(): void { this.open = false; }
  pick(l: CustomerLedger): void { this.picked.emit(l); this.open = false; }
  ngOnDestroy(): void { this.sub.unsubscribe(); }
}
