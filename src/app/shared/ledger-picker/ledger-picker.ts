// src\app\shared\ledger-picker\ledger-picker.ts
// 28.12.2026 Customer Name on the B2C / B2B job card forms as a searchable dropdown of the dealer's customer ledgers
// (Customer Ledger page, Ledger Type = Party): the list opens only from the "+" button. Picking a ledger gives the
// form its name, mobile, e-mail and address. Searching / changing / adding is the page button right
// "Change customer ledger" (pageId + rightBit); without it the name is read-only.
// 29.12.2026 second button "Job" (page right "Add Job customer", jobPageId + jobRightBit): opens the Customer Ledger page as a
// popup with Ledger Type fixed to Job; the saved Job ledger becomes this job card's customer. The sale is not changed and older
// job cards keep their own customer details.
import { Component, ElementRef, EventEmitter, HostListener, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, debounceTime, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CustomerLedger as CustomerLedgerPage } from '../../components/customer-ledger/customer-ledger';

export interface CustomerLedger {
  id: number; ledgerCode?: string | null; ledgerName?: string | null; ledgerType?: string | null; mobileNumber?: string | null; alternateMobileNo?: string | null;
  email?: string | null; address1?: string | null; address2?: string | null; city?: string | null; state?: string | null;
  pin?: string | null; gstNo?: string | null; dealerCode?: string | null;
}

@Component({
  selector: 'app-ledger-picker',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="lp">
      <div class="input-group input-group-sm">
        <input #box class="form-control form-control-sm" [class.bg-light]="!freeText && !open" [readonly]="!freeText && !open"
               [class.is-invalid]="invalid" [(ngModel)]="term" (ngModelChange)="onType($event)"
               [placeholder]="open ? 'Search Party ledger (name / mobile / code)…' : ''" autocomplete="off">
        @if (editable) {
          <button type="button" class="btn lp-add" [class.btn-primary]="open" [class.btn-soft-primary]="!open"
                  [title]="open ? 'Close the ledger list' : 'Choose a customer ledger (Customer Ledger - Party)'" (click)="toggle(box)">
            <i [class]="open ? 'ri-close-line' : 'ri-add-line'"></i>
          </button>
        }
        @if (jobEditable) {
          <button type="button" class="btn btn-soft-success lp-add" title="Add Job customer (Customer Ledger - Ledger Type Job)"
                  [disabled]="jobBusy" (click)="openJob()">
            <i class="ri-user-add-line me-1"></i>Job
          </button>
        }
      </div>
      @if (open) {
        <div class="lp-list">
          @if (loading) { <div class="lp-msg">Searching…</div> }
          @for (l of results; track l.id) {
            <button type="button" class="lp-item" (mousedown)="pick(l)">
              <span class="lp-name">{{ l.ledgerName }}</span>
              <span class="lp-sub">{{ l.mobileNumber || '-' }}{{ l.ledgerCode ? ' · ' + l.ledgerCode : '' }}{{ l.city ? ' · ' + l.city : '' }}</span>
            </button>
          } @empty {
            @if (!loading) { <div class="lp-msg">{{ error || 'No customer ledger found - use + to add one.' }}</div> }
          }
        </div>
      }
    </div>`,
  styles: [`
    .lp { position: relative; }
    .lp-add { padding: 0 .6rem; }
    .lp-list { position: absolute; z-index: 1055; left: 0; right: 0; top: calc(100% + 2px); max-height: 240px; overflow: auto;
      border: 1px solid #e9ebec; border-radius: 6px; background: #fff; box-shadow: 0 6px 18px rgba(56,65,74,.15); }
    .lp-item { display: flex; flex-direction: column; align-items: flex-start; width: 100%; border: 0; border-bottom: 1px solid #f3f4f6;
      background: #fff; padding: .4rem .6rem; text-align: left; }
    .lp-item:hover { background: rgba(64,81,137,.07); }
    .lp-name { font-size: .8125rem; font-weight: 600; color: #212529; } .lp-sub { font-size: .72rem; color: #878a99; }
    .lp-msg { padding: .5rem .6rem; font-size: .78rem; color: #878a99; }
  `]
})
export class LedgerPicker implements OnChanges, OnDestroy {
  /** current customer name shown in the box */
  @Input() value: string | null | undefined = '';
  /** dealer whose ledgers are listed (SuperAdmin / Admin); dealers and their staff always get their own */
  @Input() dealerCode: string | null | undefined;
  /** page and page-button bit of "Change customer ledger" */
  @Input() pageId = 0;
  @Input() rightBit = 0;
  /** false = read-only (e.g. a saved / closed job card) */
  @Input() enabled = true;
  @Input() invalid = false;
  /** the name may also be typed by hand (B2B new vehicle) */
  @Input() freeText = false;
  /** 29.12.2026 page and page-button bit of "Add Job customer" (0 = no Job button) */
  @Input() jobPageId = 0;
  @Input() jobRightBit = 0;
  @Output() picked = new EventEmitter<CustomerLedger>();
  /** free text typed (B2B new vehicle: a customer that is not a ledger yet) */
  @Output() typed = new EventEmitter<string>();

  term = '';
  open = false;
  results: CustomerLedger[] = [];
  loading = false;
  error = '';
  private readonly search$ = new Subject<string>();
  private sub: Subscription;

  jobBusy = false;

  constructor(private http: HttpClient, private menuAccess: MenuAccessService, private el: ElementRef<HTMLElement>,
    private modal: NgbModal) {
    this.sub = this.search$.pipe(
      debounceTime(200),
      tap(() => { this.loading = true; this.error = ''; }),
      switchMap(t => {
        let p = new HttpParams().set('term', (t || '').trim());
        if (this.dealerCode) p = p.set('dealerCode', this.dealerCode);
        return this.http.get<CustomerLedger[]>(`${environment.apiUrl}/customer-ledger-lookup`, { params: p }).pipe(
          catchError(e => { this.error = e?.error?.message || 'Could not load customer ledgers.'; return of([] as CustomerLedger[]); }));
      })
    ).subscribe(r => { this.results = r || []; this.loading = false; });
  }

  get editable(): boolean {
    return this.enabled && (!this.pageId || !this.rightBit || this.menuAccess.can(this.pageId, this.rightBit));
  }

  get jobEditable(): boolean {
    return this.enabled && !!this.jobPageId && !!this.jobRightBit && this.menuAccess.can(this.jobPageId, this.jobRightBit);
  }

  /** "Job": Customer Ledger popup, Ledger Type = Job; the new ledger is picked for this job card */
  openJob(): void {
    if (!this.jobEditable || this.jobBusy) return;
    this.close();
    const ref = this.modal.open(CustomerLedgerPage, { size: 'xl', backdrop: 'static', scrollable: true });
    const page = ref.componentInstance as CustomerLedgerPage;
    page.defaultLedgerType = 'Job';
    page.lockLedgerType = true;
    page.allowSave = true;
    page.forDealerCode = this.dealerCode || null;
    ref.result.then((res: any) => {
      const id = Number(typeof res === 'object' && res !== null ? (res.id ?? res.Id) : res);
      if (!(id > 0)) return;
      this.jobBusy = true;
      this.http.get<CustomerLedger>(`${environment.apiUrl}/customer-ledger-lookup/${id}`).subscribe({
        next: l => { this.jobBusy = false; if (l?.id) this.pick(l); },
        error: () => { this.jobBusy = false; this.error = 'The Job customer was saved but could not be loaded - search it again.'; }
      });
    }, () => { /* closed without saving */ });
  }

  ngOnChanges(ch: SimpleChanges): void {
    if (ch['value'] && !this.open) this.term = this.value || '';
  }

  /** "+": open the Party ledger list (search box), click again to close */
  toggle(box: HTMLInputElement): void {
    if (!this.editable) return;
    if (this.open) { this.close(); return; }
    this.open = true;
    this.term = '';
    this.results = [];
    this.search$.next('');
    setTimeout(() => box.focus());
  }
  private close(): void { this.open = false; this.term = this.value || ''; }
  onType(v: string): void {
    if (this.open) { this.search$.next(v); return; }
    if (this.freeText) this.typed.emit(v);
  }
  pick(l: CustomerLedger): void {
    this.term = l.ledgerName || '';
    this.open = false;
    this.picked.emit(l);
  }

  @HostListener('document:mousedown', ['$event'])
  onDoc(e: MouseEvent): void {
    if (this.open && !this.el.nativeElement.contains(e.target as Node)) this.close();
  }
  ngOnDestroy(): void { this.sub.unsubscribe(); }
}
