// src\app\components\dashboard\sales-analytics\sales-analytics.ts
// Sales Analytics. 03.12.2026 rework:
//  * Top filter (Financial Year "Select" / From / To / Dealer multi-select) drives ONLY the 4 KPI cards.
//    Default = month to date. The cards read the same API as /vehicle-sale-report (POST Report/vehicle-sale-bill)
//    with the same filters, so a card's count equals what the report shows when the card is clicked.
//  * Charts have their own From / To (default this month): Sales Trend (one bar per day), Financed Sales Report
//    (credit sales by financier, with Excel download), Sales by State, Top Sales.
import { AfterViewInit, Component, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import * as XLSX from 'xlsx';
import { ReportService } from '../../../core/services/report.service';
import {
  UnifiedSaleReportFilter, UnifiedSaleReportResponse, UnifiedSaleReportViewModel
} from '../../../ViewModels/models/UnifiedSaleReportViewModel';
import {
  DashboardBase, DateRange, fmtRange, isoDate, toIsoDay, groupSum, pct, hBarChart, trendChart, COLORS, bucketParams } from '../dashboard-kit';
import { DashboardFilter } from '../dashboard-filter';
import { getDefaultDateRange } from '../../../shared/date-range';

/** Sale Type values on /vehicle-sale-report */
const CASH = 'Cash';
const CREDIT = 'Credit';
const NO_FINANCIER = 'Financier not entered';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface FinancierRow { name: string; units: number; value: number; share: number; }

@Component({
  selector: 'app-sales-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbDropdownModule, DashboardFilter],
  templateUrl: './sales-analytics.html',
  styleUrl: './sales-analytics.scss'
})
export class SalesAnalytics extends DashboardBase implements OnInit, AfterViewInit {
  @ViewChild('trend') trendEl?: ElementRef<HTMLDivElement>;
  @ViewChild('byState') stateEl?: ElementRef<HTMLDivElement>;
  @ViewChild('finance') financeEl?: ElementRef<HTMLDivElement>;

  // ---------------------------------------------------------------- KPI filter (top bar)
  private readonly defaultDateRange = getDefaultDateRange();
  readonly today = this.defaultDateRange.toDate;
  override from = this.defaultDateRange.fromDate;
  override to = this.defaultDateRange.toDate;

  dealerOptions: { value: string; label: string }[] = [];
  /** none ticked = All (every dealer this login may see) */
  dealerCodes: string[] = [];
  dealerSearch = '';

  kpiLoading = false;
  kpiFailed = false;
  billed: number | null = null;
  salesValue: number | null = null;
  cashCount: number | null = null;
  cashValue: number | null = null;
  financedCount: number | null = null;
  financedValue: number | null = null;

  // ---------------------------------------------------------------- chart filter (second bar)
  chartFrom = this.defaultDateRange.fromDate;
  chartTo = this.today;
  loading = false;
  failed = false;
  rows: UnifiedSaleReportViewModel[] = [];
  search = '';
  hasData = false;
  private viewReady = false;

  constructor(private report: ReportService, zone: NgZone, router: Router) {
    super(zone, router);
  }

  ngOnInit(): void {
    this.loadDealers();
    this.load();
  }
  ngAfterViewInit(): void { this.viewReady = true; this.render(); }

  /** Refresh button: cards + charts */
  load(): void {
    this.loadKpis();
    this.loadCharts();
  }

  /** top filter changes only the 4 cards */
  override onRange(r: DateRange): void {
    this.from = r.from;
    this.to = r.to;
    this.loadKpis();
  }

  // ---------------------------------------------------------------- dealer dropdown
  private loadDealers(): void {
    this.report.getDealerDropdown().pipe(catchError(() => of([]))).subscribe(list => {
      this.dealerOptions = (list || [])
        .map((d: any) => ({ value: (d.dealerCode || '').toString().trim(), label: d.dealerName || d.dealerCode }))
        .filter(d => !!d.value);
    });
  }
  get dealerShown(): { value: string; label: string }[] {
    const q = this.dealerSearch.trim().toLowerCase();
    return q ? this.dealerOptions.filter(d => `${d.value} ${d.label}`.toLowerCase().includes(q)) : this.dealerOptions;
  }
  get dealerLabel(): string {
    if (!this.dealerCodes.length) return 'All Dealers';
    if (this.dealerCodes.length === 1) {
      const d = this.dealerOptions.find(x => x.value === this.dealerCodes[0]);
      return d ? `${d.value} - ${d.label}` : this.dealerCodes[0];
    }
    return `${this.dealerCodes.length} dealers selected`;
  }
  isDealerPicked(code: string): boolean { return this.dealerCodes.includes(code); }
  toggleDealer(code: string): void {
    this.dealerCodes = this.isDealerPicked(code) ? this.dealerCodes.filter(c => c !== code) : [...this.dealerCodes, code];
    this.loadKpis();
  }
  pickAllDealers(): void {
    if (!this.dealerCodes.length) return;
    this.dealerCodes = [];
    this.loadKpis();
  }

  // ---------------------------------------------------------------- KPI cards
  private kpiFilter(saleType?: string): UnifiedSaleReportFilter {
    return {
      dealerCode: this.dealerCodes.length ? this.dealerCodes.join(',') : undefined,
      fromDate: this.from,
      toDate: this.to,
      saleType,
      pageIndex: 1,
      pageSize: 1
    };
  }

  loadKpis(): void {
    this.kpiLoading = true;
    this.kpiFailed = false;
    const call = (saleType?: string) => this.report.getVehicleSaleBillReport(this.kpiFilter(saleType))
      .pipe(catchError(() => { this.kpiFailed = true; return of(null as UnifiedSaleReportResponse | null); }));
    forkJoin([call(), call(CASH), call(CREDIT)]).subscribe(([all, cash, credit]) => {
      this.billed = all ? all.totalRecords ?? 0 : null;
      this.salesValue = all ? all.grandTotal ?? 0 : null;
      this.cashCount = cash ? cash.totalRecords ?? 0 : null;
      this.cashValue = cash ? cash.grandTotal ?? 0 : null;
      this.financedCount = credit ? credit.totalRecords ?? 0 : null;
      this.financedValue = credit ? credit.grandTotal ?? 0 : null;
      this.kpiLoading = false;
    });
  }

  get kpiPeriod(): string { return fmtRange(this.from, this.to); }
  get kpiDealerText(): string { return this.dealerCodes.length ? this.dealerLabel : 'All dealers'; }
  get cashPct(): number { return pct(this.cashCount ?? 0, this.billed ?? 0); }
  get financedPct(): number { return pct(this.financedCount ?? 0, this.billed ?? 0); }

  /** /vehicle-sale-report with the dashboard dates, dealers and (optional) sale type */
  openSaleReport(saleType?: string): void {
    const q: Record<string, string> = { fromDate: this.from, toDate: this.to };
    if (this.dealerCodes.length) q['dealerCode'] = this.dealerCodes.join(',');
    if (saleType) q['saleType'] = saleType;
    this.go(this.links.vehicleSale, q);
  }
  openBilled(): void { this.openSaleReport(); }
  openValue(): void { this.openSaleReport(); }
  openCash(): void { this.openSaleReport(CASH); }
  openFinanced(): void { this.openSaleReport(CREDIT); }

  // ---------------------------------------------------------------- charts (own dates)
  pickChartDate(which: 'from' | 'to', value: string): void {
    if (!value) return;
    let from = which === 'from' ? value : this.chartFrom;
    let to = which === 'to' ? value : this.chartTo;
    if (to > this.today) to = this.today;
    if (from > to) { if (which === 'from') to = from; else from = to; }
    this.chartFrom = from;
    this.chartTo = to;
    this.loadCharts();
  }
  resetChartDates(): void {
    const dateRange = getDefaultDateRange();
    this.chartFrom = dateRange.fromDate;
    this.chartTo = dateRange.toDate;
    this.loadCharts();
  }
  get chartPeriod(): string { return fmtRange(this.chartFrom, this.chartTo); }

  loadCharts(): void {
    this.loading = true;
    this.failed = false;
    this.report.getVehicleSaleBillReport({ fromDate: this.chartFrom, toDate: this.chartTo, pageIndex: 1, pageSize: 100000 })
      .pipe(catchError(() => { this.failed = true; return of(null as UnifiedSaleReportResponse | null); }))
      .subscribe(res => {
        this.rows = (res?.data || []).map(r => ({ ...r, financier: r.financier ?? r.financeBy }));
        this.loading = false;
        setTimeout(() => this.render());
      });
  }

  private amount(r: UnifiedSaleReportViewModel): number { return Number(r.finalAmount ?? r.totalAmount ?? 0) || 0; }
  private isCredit(r: UnifiedSaleReportViewModel): boolean { return (r.saleType || '').toString().trim().toLowerCase() === CREDIT.toLowerCase(); }

  // ---- Financed Sales Report (Sale Type = Credit, grouped by financier)
  get financedRows(): UnifiedSaleReportViewModel[] { return this.rows.filter(r => this.isCredit(r)); }
  get financiers(): FinancierRow[] {
    const rows = this.financedRows;
    const map = new Map<string, { units: number; value: number }>();
    for (const r of rows) {
      const name = (r.financier || '').toString().trim() || NO_FINANCIER;
      const cur = map.get(name) || { units: 0, value: 0 };
      cur.units += 1;
      cur.value += this.amount(r);
      map.set(name, cur);
    }
    return [...map.entries()]
      .map(([name, v]) => ({ name, units: v.units, value: v.value, share: pct(v.units, rows.length) }))
      .sort((a, b) => b.units - a.units);
  }
  get financedTotalValue(): number { return this.financedRows.reduce((s, r) => s + this.amount(r), 0); }

  downloadFinanced(): void {
    const rows = this.financedRows;
    if (!rows.length) return;
    const data = rows.map((r, i) => ({
      'Sr No': i + 1,
      'Sale Date': this.saleDate(r),
      'Bill No': r.saleBillNo || '',
      'Invoice No': r.invoiceNo || '',
      'Dealer Code': r.dealerCode || '',
      'Dealer Name': r.dealerName || '',
      'Customer': r.customerName || '',
      'Model': r.modelName || r.oemModelName || '',
      'Chassis No': r.chassisNo || r.chasisNo || '',
      'Financier': r.financier || '',
      'Sale Type': r.saleType || '',
      'Amount (INR)': this.amount(r)
    }));
    const summary = this.financiers.map(f => ({ 'Financier': f.name, 'Units': f.units, 'Amount (INR)': Math.round(f.value), 'Share %': f.share }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'By Financier');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Financed Sales');
    XLSX.writeFile(wb, `Financed_Sales_${this.chartFrom}_to_${this.chartTo}.xlsx`);
  }

  // ---- Top Sales table
  get topSales(): UnifiedSaleReportViewModel[] {
    const q = this.search.trim().toLowerCase();
    return [...this.rows]
      .filter(r => !q || [r.invoiceNo, r.saleBillNo, r.dealerName, r.dealerCode, r.modelName, r.colour, r.dealerCity]
        .some(v => (v ?? '').toString().toLowerCase().includes(q)))
      .sort((a, b) => this.amount(b) - this.amount(a))
      .slice(0, 10);
  }
  saleDate(r: UnifiedSaleReportViewModel): string {
    const d = toIsoDay(r.saleDate ?? r.billDate);
    return d ? d.split('-').reverse().join('.') : '—';
  }
  amountOf(r: UnifiedSaleReportViewModel): number { return this.amount(r); }
  openChartReport(saleType?: string): void {
    const q: Record<string, string> = { fromDate: this.chartFrom, toDate: this.chartTo };
    if (saleType) q['saleType'] = saleType;
    this.go(this.links.vehicleSale, q);
  }

  /** 03.12.2026 one financier -> /vehicle-sale-report with Financier = that name, Sale Type = All */
  openFinancier(name: string): void {
    if (!name || name === NO_FINANCIER) { this.openChartReport(CREDIT); return; }
    this.go(this.links.vehicleSale, { fromDate: this.chartFrom, toDate: this.chartTo, financier: name });
  }

  /** one bucket per day for ranges up to 3 months, else per month */
  private buckets(): { keys: string[]; labels: string[]; monthly: boolean } {
    const start = new Date(this.chartFrom + 'T00:00:00');
    const end = new Date(this.chartTo + 'T00:00:00');
    const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    const keys: string[] = [];
    const labels: string[] = [];
    if (days <= 92) {
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        keys.push(isoDate(d));
        // 03.12.2026 short labels so every date fits without overlapping: "1 Sep", "2", "3" ... "1 Oct"
        labels.push(d.getDate() === 1 || keys.length === 1 ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : String(d.getDate()));
      }
      return { keys, labels, monthly: false };
    }
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d <= end; d.setMonth(d.getMonth() + 1)) {
      keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      labels.push(`${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`);
    }
    return { keys, labels, monthly: true };
  }

  /** tooltip title: full date (or month) of a trend bucket */
  private bucketTitle(b: { keys: string[]; monthly: boolean }, i: number): string {
    const k = b.keys[i];
    if (!k) return '';
    if (b.monthly) { const [y, m] = k.split('-'); return `${MONTHS[Number(m) - 1]} ${y}`; }
    return k.split('-').reverse().join('.');
  }

  private render(): void {
    if (!this.viewReady) return;
    this.resetCharts();
    this.hasData = this.rows.length > 0;
    if (!this.hasData) return;

    // Sales Trend: units (bars) + value (line), every date of the range on the x axis
    const b = this.buckets();
    const idx = new Map(b.keys.map((k, i) => [k, i]));
    const units = new Array(b.keys.length).fill(0);
    const value = new Array(b.keys.length).fill(0);
    for (const r of this.rows) {
      const d = toIsoDay(r.saleDate ?? r.billDate);
      if (!d) continue;
      const i = idx.get(b.monthly ? d.slice(0, 7) : d);
      if (i === undefined) continue;
      units[i] += 1;
      value[i] += this.amount(r);
    }
    const trend = trendChart(b.labels,
      { name: 'Units', data: units }, { name: 'Sales Value', data: value.map(v => Math.round(v)), money: true },
      // 21.12.2026 a clicked day / month opens the vehicle sale report for just that day / month
      { height: 340, onClick: (_s, i) => this.go(this.links.vehicleSale, bucketParams(b.keys[i], this.chartFrom, this.chartTo)) });
    // 03.12.2026 clean daily view: every date on the x axis, no rotation; value as a straight line (the smooth
    // area curve swung below zero / spiked between days, which looked glitchy)
    trend.xaxis.tickAmount = undefined;
    trend.xaxis.labels = { ...trend.xaxis.labels, rotate: 0, rotateAlways: false, hideOverlappingLabels: false, trim: false,
                           style: { colors: COLORS.axis, fontSize: b.labels.length > 45 ? '9px' : '11px' } };
    trend.xaxis.tooltip = { enabled: false };
    trend.series[1].type = 'line';
    trend.stroke = { width: [0, 2.5], curve: 'straight' };
    trend.fill = { type: ['solid', 'solid'], opacity: [1, 1] };
    trend.markers = { size: b.labels.length > 45 ? 0 : 3, strokeWidth: 0, hover: { size: 5 } };
    trend.plotOptions = { bar: { columnWidth: b.labels.length > 45 ? '80%' : '55%', borderRadius: 3, borderRadiusApplication: 'end' } };
    trend.tooltip = { ...trend.tooltip, x: { formatter: (_v: any, o: any) => this.bucketTitle(b, o?.dataPointIndex) } };
    this.draw(this.trendEl?.nativeElement, trend);

    // Financed Sales Report: units per financier (credit sales only)
    const fin = this.financiers.slice(0, 10);
    if (fin.length) {
      this.draw(this.financeEl?.nativeElement, hBarChart(fin.map(f => f.name), fin.map(f => f.units),
        { name: 'Units', unit: 'units', height: Math.max(220, fin.length * 34 + 60), distributed: true,
          onClick: (_s, i) => this.openFinancier(fin[i]?.name) }));
    }

    // Sales by State (unchanged)
    const states = groupSum(this.rows, r => r.dealerState ?? r.customerState, () => 1, 8);
    this.draw(this.stateEl?.nativeElement, hBarChart(states.map(s => s.label), states.map(s => s.value),
      { name: 'Units', unit: 'units', height: 300, color: COLORS.indigo, onClick: () => this.go(this.links.totalSale, { fromDate: this.chartFrom, toDate: this.chartTo }) }));
  }
}
