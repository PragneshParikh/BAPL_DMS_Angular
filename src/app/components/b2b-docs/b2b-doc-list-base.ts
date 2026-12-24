// src\app\components\b2b-docs\b2b-doc-list-base.ts
// 19.12.2026 shared logic of the B2B Repair Bill and B2B Material Transfer lists (JobCardScanner database):
// filters (dealer for Admin, dates, status, search), server paging, line items on click, Excel with line items.
import { Directive, OnInit } from '@angular/core';
import * as XLSX from 'xlsx';
import { StorageService } from '../../core/services/storage';
import { ToastService } from '../../shared/toaster/toast-service';
import { B2BJobcardService } from '../b2b-jobcard/services/b2b-jobcard.service';
import { B2BDealer } from '../b2b-jobcard/models/b2b-jobcard.model';
import { readDashboardDrill, drillDay } from '../../shared/dashboard-drill';
import { B2BDocFilter, B2BDocKind, B2BDocsService } from './b2b-docs.service';
import { getDefaultDateRange } from '../../shared/date-range';

export interface ExcelColumn { key: string; header: string; num?: boolean; date?: boolean; }

@Directive()
export abstract class B2BDocListBase implements OnInit {
  abstract readonly kind: B2BDocKind;
  abstract readonly title: string;
  statuses: string[] = [];
  abstract readonly excelColumns: ExcelColumn[];
  abstract readonly fileName: string;

  isAdmin = false;
  dealers: B2BDealer[] = [];
  filter: B2BDocFilter = { pageIndex: 1, pageSize: 10, dealerCode: null, search: '', status: '' };
  rows: any[] = [];
  totalRecords = 0;
  totalAmount = 0;
  totalTaxable = 0;
  loading = false;
  exporting = false;
  error = '';

  /** line items of the rows opened, by document id */
  items: { [id: string]: any[] | 'loading' | 'error' } = {};
  private searchTimer: any;

  /** opened from a dashboard (its dates) */
  readonly drill = readDashboardDrill();
  get fromDashboard(): boolean { return !!(this.drill.from && this.drill.to); }
  get drillRange(): string { return `${drillDay(this.filter.fromDate ?? null)} – ${drillDay(this.filter.toDate ?? null)}`; }

  protected constructor(protected api: B2BDocsService, protected b2b: B2BJobcardService,
                        protected storage: StorageService, protected toaster: ToastService) {}

  ngOnInit(): void {
    const role = (this.storage.getRole() || '').toLowerCase();
    this.isAdmin = role === 'superadmin' || role === 'admin';
    const today = new Date();
    this.filter.fromDate = this.drill.from ?? this.fmt(new Date(today.getFullYear(), today.getMonth(), 1));
    this.filter.toDate = this.drill.to ?? this.fmt(today);
    // 24.12.2026 dashboard "Proforma" card passes the exact status
    const st = this.drill.param('status');
    if (st && !this.drill.status) this.filter.status = st;
    this.api.statuses(this.kind).subscribe({ next: s => (this.statuses = s ?? []), error: () => (this.statuses = []) });
    if (this.isAdmin) {
      this.b2b.getDealers().subscribe({ next: d => (this.dealers = d || []), error: () => (this.dealers = []) });
    }
    this.load();
  }

  protected fmt(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.items = {};
    this.api.list(this.kind, this.filter).subscribe({
      next: r => {
        this.rows = r?.data ?? [];
        this.totalRecords = r?.totalRecords ?? 0;
        this.totalAmount = r?.totalAmount ?? 0;
        this.totalTaxable = r?.totalTaxable ?? 0;
        this.loading = false;
      },
      error: e => {
        this.rows = [];
        this.totalRecords = 0;
        this.totalAmount = 0;
        this.loading = false;
        this.error = e?.error?.message || `Could not load ${this.title}.`;
      }
    });
  }

  search(): void { this.filter.pageIndex = 1; this.load(); }

  onTextChange(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), 400);
  }

  pageChange(page: number): void { this.filter.pageIndex = page; this.load(); }

  reset(): void {
    const dateRange = getDefaultDateRange();
    this.filter = {
      pageIndex: 1, pageSize: this.filter.pageSize, dealerCode: this.filter.dealerCode, search: '', status: '',
      fromDate: dateRange.fromDate, toDate: dateRange.toDate
    };
    this.load();
  }

  srNo(i: number): number { return (this.filter.pageIndex - 1) * this.filter.pageSize + i + 1; }

  // ---------------------------------------------------------------- line items
  isOpen(row: any): boolean { return this.items[row.id] !== undefined; }
  itemsOf(row: any): any[] { const v = this.items[row.id]; return Array.isArray(v) ? v : []; }
  itemsState(row: any): string { const v = this.items[row.id]; return Array.isArray(v) ? 'ok' : (v ?? ''); }

  toggleItems(row: any): void {
    if (this.isOpen(row)) { delete this.items[row.id]; return; }
    this.items[row.id] = 'loading';
    this.api.items(this.kind, row.id, this.filter.dealerCode).subscribe({
      next: list => (this.items[row.id] = list ?? []),
      error: () => (this.items[row.id] = 'error')
    });
  }

  itemsTotal(row: any, key: string): number { return this.itemsOf(row).reduce((s, x) => s + (Number(x?.[key]) || 0), 0); }

  // ---------------------------------------------------------------- Excel (one row per line item)
  exportExcel(): void {
    this.exporting = true;
    this.api.export(this.kind, this.filter).subscribe({
      next: r => {
        this.exporting = false;
        const rows = r?.rows ?? [];
        if (!rows.length) {
          this.toaster.show('Nothing to download for these filters.', { classname: 'bg-warning text-dark', delay: 4000 });
          return;
        }
        const sheet = rows.map(x => {
          const o: Record<string, any> = {};
          for (const c of this.excelColumns) {
            const v = x?.[c.key];
            o[c.header] = v === null || v === undefined ? '' : c.num ? Number(v) : c.date ? this.day(v) : v;
          }
          return o;
        });
        const ws = XLSX.utils.json_to_sheet(sheet);
        ws['!cols'] = this.excelColumns.map(c => ({ wch: Math.max(10, c.header.length + 2) }));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Line Items');
        XLSX.writeFile(wb, `${this.fileName}_${this.filter.fromDate ?? ''}_${this.filter.toDate ?? ''}.xlsx`);
        if (r.limited) {
          this.toaster.show('Only the first 50,000 lines were downloaded. Narrow the dates for the rest.', { classname: 'bg-warning text-dark', delay: 6000 });
        }
      },
      error: e => {
        this.exporting = false;
        this.toaster.show(e?.error?.message || 'Download failed.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  /** DD-MM-YYYY */
  day(v: any): string {
    if (!v) return '';
    const s = String(v).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('-') : String(v);
  }

  statusClass(s: string | null | undefined): string {
    switch ((s ?? '').toLowerCase()) {
      case 'billed': case 'issued': case 'completed': return 'bg-success';
      case 'cancelled': return 'bg-secondary';
      case 'draft': return 'bg-warning text-dark';
      case 'rb pending': return 'bg-danger-subtle text-danger';
      default: return 'bg-info text-dark';
    }
  }
}
