// src\app\components\Historical\historical-vehicle-sale\historical-vehicle-sale.ts
// 30.11.2026 - Historical > Vehicle Sale (/Historical_Vehicle_Sale_Report) on dbo.DMS_VehicleSales.
// Dealer + date range (default month-to-date) + text search, server paging, Excel export,
// row click -> every field of that sale. Admin sees all dealers; a dealer / BG employee only its own (API scoped).
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdownModule, NgbModal, NgbModalModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import { ReportService } from '../../../core/services/report.service';
import { StorageService } from '../../../core/services/storage';
import { getDefaultDateRange } from '../../../shared/date-range';
import {
  HistoricalVehicleSaleRow, HistoricalVehicleSaleService
} from '../../../core/services/historical-vehicle-sale';

interface DetailGroup { title: string; fields: { label: string; value: string; amount?: boolean }[]; }

@Component({
  selector: 'app-historical-vehicle-sale',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbModalModule, NgbDropdownModule, NgbTooltipModule],
  templateUrl: './historical-vehicle-sale.html',
  styleUrl: './historical-vehicle-sale.scss'
})
export class HistoricalVehicleSale implements OnInit, OnDestroy {
  isAdmin = false;
  /** 30.11.2026 - several dealers can be ticked; none ticked = all (my) dealers */
  dealerOptions: { value: string; label: string }[] = [];
  dealerCodes: string[] = [];

  dealerSearch = '';
  /** header sorting (done on the server, so it covers every page) */
  sortBy = 'InvoiceDate';
  sortDir: 'asc' | 'desc' = 'desc';
  fromDate = '';
  toDate = '';
  search = '';

  rows: HistoricalVehicleSaleRow[] = [];
  totalRecords = 0;
  totalNetAmount = 0;
  pageIndex = 1;
  pageSize = 100;
  readonly pageSizes = [50, 100, 200, 500];

  isLoading = false;
  isExporting = false;
  errorMessage = '';

  detail: Record<string, any> | null = null;
  detailGroups: DetailGroup[] = [];
  detailLoading = false;

  private destroy$ = new Subject<void>();

  constructor(
    private api: HistoricalVehicleSaleService,
    private reportService: ReportService,
    private storage: StorageService,
    private modal: NgbModal,
    private route: ActivatedRoute
  ) { }

  ngOnInit(): void {
    const role = (this.storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = ['superadmin', 'admin', 'administrator'].includes(role);
    this.setDefaultDates();
    this.applyQueryParams();
    this.loadDealers();
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ------------------------------------------------------------------ filters
  private ymd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Current month through today. */
  private setDefaultDates(): void {
    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;
  }

  /** 02.12.2026 dashboard drill-down: ?fromDate=yyyy-MM-dd&toDate=yyyy-MM-dd&dealerCode=A,B override the defaults */
  private applyQueryParams(): void {
    const q = this.route.snapshot.queryParamMap;
    const ok = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    if (ok(q.get('fromDate'))) this.fromDate = q.get('fromDate')!;
    if (ok(q.get('toDate'))) this.toDate = q.get('toDate')!;
    const dc = q.get('dealerCode');
    if (dc) this.dealerCodes = dc.split(',').map(c => c.trim()).filter(Boolean);
  }

  /** the API already limits the dropdown to the user's own (mapped) dealers */
  private loadDealers(): void {
    this.reportService.getDealerDropdown().pipe(takeUntil(this.destroy$)).subscribe({
      next: (list: any[]) => {
        this.dealerOptions = (list || []).map(d => ({ value: d.dealerCode, label: d.dealerName || d.dealerCode }));
        // a single-dealer login: preselect it
        if (!this.isAdmin && this.dealerOptions.length === 1 && !this.dealerCodes.length) this.dealerCodes = [this.dealerOptions[0].value];
      },
      error: () => (this.dealerOptions = [])
    });
  }

  private filter() {
    return { fromDate: this.fromDate, toDate: this.toDate, dealerCode: this.dealerCodes.join(','), search: this.search,
      sortBy: this.sortBy, sortDir: this.sortDir };
  }

  // ---------- dealer multi-select
  get filteredDealers(): { value: string; label: string }[] {
    const q = this.dealerSearch.trim().toLowerCase();
    return this.dealerOptions.filter(d => !q || `${d.label} ${d.value}`.toLowerCase().includes(q)).slice(0, 500);
  }

  isDealerPicked(code: string): boolean { return this.dealerCodes.includes(code); }

  toggleDealer(code: string): void {
    this.dealerCodes = this.isDealerPicked(code) ? this.dealerCodes.filter(c => c !== code) : [...this.dealerCodes, code];
  }

  /** ticks / unticks every dealer the search currently shows */
  toggleAllShown(): void {
    const shown = this.filteredDealers.map(d => d.value);
    const allOn = shown.length > 0 && shown.every(c => this.dealerCodes.includes(c));
    this.dealerCodes = allOn ? this.dealerCodes.filter(c => !shown.includes(c)) : Array.from(new Set([...this.dealerCodes, ...shown]));
  }

  get allShownPicked(): boolean {
    const shown = this.filteredDealers;
    return shown.length > 0 && shown.every(d => this.dealerCodes.includes(d.value));
  }

  clearDealers(): void { this.dealerCodes = []; }

  get dealerSummary(): string {
    if (!this.dealerCodes.length) return this.isAdmin ? '-- All Dealers --' : '-- All My Dealers --';
    if (this.dealerCodes.length === 1) return this.dealerOptions.find(d => d.value === this.dealerCodes[0])?.label || this.dealerCodes[0];
    return `${this.dealerCodes.length} dealers selected`;
  }

  // ---------- sorting
  sort(col: string): void {
    if (this.sortBy === col) this.sortDir = this.sortDir === 'asc' ? 'desc' : 'asc';
    else { this.sortBy = col; this.sortDir = 'asc'; }
    this.pageIndex = 1;
    this.load();
  }

  sortIcon(col: string): string {
    return this.sortBy !== col ? 'ri-arrow-up-down-line hvs-sort-idle' : this.sortDir === 'asc' ? 'ri-arrow-up-line' : 'ri-arrow-down-line';
  }

  private validDates(): boolean {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.errorMessage = 'From Date cannot be after To Date.';
      return false;
    }
    return true;
  }

  load(): void {
    if (!this.validDates()) return;
    this.isLoading = true;
    this.errorMessage = '';
    this.api.list({ ...this.filter(), pageIndex: this.pageIndex, pageSize: this.pageSize })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.rows = res.data || [];
          this.totalRecords = res.totalRecords || 0;
          this.totalNetAmount = res.totalNetAmount || 0;
          this.isLoading = false;
        },
        error: async (err) => {
          this.rows = [];
          this.totalRecords = 0;
          this.totalNetAmount = 0;
          this.isLoading = false;
          this.errorMessage = await HistoricalVehicleSaleService.errorText(err, 'Failed to load historical vehicle sales.');
        }
      });
  }

  onSearch(): void {
    this.pageIndex = 1;
    this.load();
  }

  onReset(): void {
    this.dealerCodes = !this.isAdmin && this.dealerOptions.length === 1 ? [this.dealerOptions[0].value] : [];
    this.dealerSearch = '';
    this.search = '';
    this.sortBy = 'InvoiceDate';
    this.sortDir = 'desc';
    this.setDefaultDates();
    this.pageIndex = 1;
    this.load();
  }

  onPageSize(): void {
    this.pageIndex = 1;
    this.load();
  }

  get totalPages(): number { return Math.max(1, Math.ceil(this.totalRecords / this.pageSize)); }

  goToPage(p: number): void {
    if (p < 1 || p > this.totalPages || p === this.pageIndex) return;
    this.pageIndex = p;
    this.load();
  }

  trackById(_: number, r: HistoricalVehicleSaleRow): number { return r.Id; }

  // ------------------------------------------------------------------ Excel
  exportToExcel(): void {
    if (!this.validDates() || this.isExporting) return;
    this.isExporting = true;
    this.errorMessage = '';
    this.api.export(this.filter()).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isExporting = false;
        const blob = res.body;
        if (!blob) return;
        const cd = res.headers.get('content-disposition') || '';
        const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd);
        const name = m ? decodeURIComponent(m[1]) : `Historical_Vehicle_Sale_${this.ymd(new Date())}.xlsx`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: async (err) => {
        this.isExporting = false;
        this.errorMessage = await HistoricalVehicleSaleService.errorText(err, 'Failed to export Excel file.');
      }
    });
  }

  // ------------------------------------------------------------------ row click -> detail
  private static readonly GROUPS: { title: string; keys: [string, string][] }[] = [
    { title: 'Invoice', keys: [['InvoiceNo', 'Invoice No'], ['InvoiceDate', 'Invoice Date'], ['DealerCode', 'Dealer Code'], ['DealerName', 'Dealer Name'],
      ['Location', 'Location'], ['LocCode', 'Location Code'], ['LocationCity', 'Location City'], ['ExecutiveName', 'Executive'],
      ['SaleType', 'Sale Type'], ['FinancedBy', 'Financed By'], ['FinAmount', 'Finance Amount'], ['ReferenceNo', 'Reference No'],
      ['BookingDate', 'Booking Date'], ['SegmentName', 'Segment'], ['InstitutionalName', 'Institutional Name'], ['SchemeName', 'Scheme'], ['Remarks', 'Remarks']] },
    { title: 'Customer', keys: [['SoldTo', 'Sold To'], ['AccountType', 'Account Type'], ['CusMob', 'Mobile'], ['PartyEmail', 'Email'],
      ['Gender', 'Gender'], ['CustDOB', 'Date of Birth'], ['Address1', 'Address 1'], ['Address2', 'Address 2'], ['City', 'City'],
      ['State', 'State'], ['Pin', 'PIN']] },
    { title: 'Vehicle', keys: [['ChassisNo', 'Chassis No'], ['MotorNo', 'Motor No'], ['ItemModel', 'Item Model'], ['OEMModel', 'OEM Model'],
      ['ColorCode', 'Colour'], ['VehicleType', 'Vehicle Type'], ['VehicleGroup', 'Vehicle Group'], ['HSNSACCode', 'HSN / SAC'],
      ['Battery', 'Battery No'], ['BatteryChemical', 'Battery Chemistry'], ['BatteryCapacity', 'Battery Capacity'], ['BatteryMake', 'Battery Make'],
      ['ChargerNo', 'Charger No'], ['ChargerNo2', 'Charger No 2'], ['Converter', 'Converter'], ['VCU', 'VCU'], ['ControllerNo', 'Controller No'],
      ['FameIIRequired', 'FAME-II Required']] },
    { title: 'Amounts', keys: [['ItemRate', 'Item Rate'], ['PreGSTDiscAmount', 'Pre-GST Discount'], ['DiscTypeName', 'Discount Type'],
      ['PostGSTDisc', 'Post-GST Discount'], ['FameII', 'FAME-II'], ['StateFameII', 'State Subsidy'], ['InsuAmount', 'Insurance'],
      ['RegnAmount', 'Registration'], ['AcsryAmount', 'Accessories'], ['SGSTPer', 'SGST %'], ['SGSTAmount', 'SGST'], ['CGSTPer', 'CGST %'],
      ['CGSTAmount', 'CGST'], ['IGSTPer', 'IGST %'], ['IGSTAmount', 'IGST'], ['NetAmount', 'Net Amount']] },
    { title: 'Record', keys: [['Id', 'Record Id'], ['TotalCount', 'Total Count'], ['CreatedAt', 'Created At'], ['UpdatedAt', 'Updated At']] }
  ];
  private static readonly AMOUNTS = new Set(['FinAmount', 'ItemRate', 'InsuAmount', 'RegnAmount', 'AcsryAmount', 'PreGSTDiscAmount',
    'PostGSTDisc', 'FameII', 'StateFameII', 'SGSTAmount', 'CGSTAmount', 'IGSTAmount', 'NetAmount']);

  openDetail(r: HistoricalVehicleSaleRow, tpl: any): void {
    this.detail = null;
    this.detailGroups = [];
    this.detailLoading = true;
    this.modal.open(tpl, { size: 'xl', centered: true, scrollable: true });
    this.api.get(r.Id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (d) => {
        this.detail = d;
        this.detailGroups = HistoricalVehicleSale.GROUPS.map(g => ({
          title: g.title,
          fields: g.keys
            .filter(([k]) => this.hasValue(d[k]))
            .map(([k, label]) => ({ label, value: this.display(k, d[k]), amount: HistoricalVehicleSale.AMOUNTS.has(k) }))
        })).filter(g => g.fields.length);
        this.detailLoading = false;
      },
      error: async (err) => {
        this.detailLoading = false;
        this.errorMessage = await HistoricalVehicleSaleService.errorText(err, 'Could not load the sale.');
      }
    });
  }

  private hasValue(v: any): boolean {
    if (v === null || v === undefined) return false;
    const s = String(v).trim();
    return s !== '' && s.toUpperCase() !== 'NULL';
  }

  private display(key: string, v: any): string {
    if (HistoricalVehicleSale.AMOUNTS.has(key) && !isNaN(Number(v)))
      return '₹ ' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const s = String(v);
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s);
    if (m) {
      const date = `${m[3]}.${m[2]}.${m[1]}`;
      return m[4] && !(m[4] === '00' && m[5] === '00') ? `${date} ${m[4]}:${m[5]}` : date;
    }
    return s;
  }

  amount(v: number | null | undefined): string {
    return v === null || v === undefined ? '-' : Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
