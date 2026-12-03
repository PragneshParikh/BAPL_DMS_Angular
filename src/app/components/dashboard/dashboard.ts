// src\app\components\dashboard\dashboard.ts
// Landing page after login (route '').
// Every figure comes from Report / Dashboard APIs - nothing is hard-coded.
// Dealer users automatically see only their own data (enforced server-side).
// 02.12.2026:
//  * default period = this month (1st - today); Financial Year starts on "Select"
//  * KPI cards open their report with the dashboard's dates; the two sales cards ask: Historical or Current sale
//  * Vehicle Sales (Jan-Dec, this year vs last year), Sale by Model, Top Dealers Selling, Vehicle Type (B2B / B2C)
//    - each with a Current / Historical switch; Job Card Status removed
import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import ApexCharts from 'apexcharts';
import Swal from 'sweetalert2';
import { ReportService } from '../../core/services/report.service';
import { TotalSaleReportDealerWiseResponse } from '../../ViewModels/models/total-sale-reportModel';
import { ModelWiseStockPivotResponse } from '../../ViewModels/models/Model wise stock count.model';
import { ComparisonReportPagedResponse } from '../../ViewModels/models/Comaprision-reportModel';
import {
  DashboardSalesService, DealerSales, ModelSales, MonthlySales, SaleSource, VehicleTypeSales
} from '../../core/services/dashboard-sales.service';
import { DashboardFilter, monthStart } from './dashboard-filter';
import { DateRange, fmtRange, isoDate } from './dashboard-kit';

/** Report pages each dashboard element drills into (existing routes). */
export const DASHBOARD_LINKS = {
  totalSale: '/total-sale-dealer-wise',
  vehicleSale: '/vehicle-sale-report',
  historicalSale: '/Historical_Vehicle_Sale_Report',
  modelStock: '/model-wise-current-stock',
  proforma: '/comparison-report'
} as const;

const C = {
  blue: '#405189', green: '#0ab39c', amber: '#f7b84b', purple: '#6559cc',
  pink: '#f672a7', teal: '#299cdb', orange: '#f1963b', sky: '#3577f1', grey: '#a5b4cb',
  axis: '#64748b', grid: '#eef2f7', font: 'Inter, sans-serif'
};
const PALETTE = [C.blue, C.green, C.amber, C.purple, C.pink, C.teal, C.orange, C.sky];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DashboardFilter],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('trendChart') trendChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('modelChart') modelChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('typeChart') typeChartEl?: ElementRef<HTMLDivElement>;

  readonly links = DASHBOARD_LINKS;
  /** Selected range (yyyy-MM-dd) - default this month (1st - today). */
  from = monthStart();
  to = isoDate(new Date());

  loading = false;
  lastUpdated: Date | null = null;

  // ---- KPI data
  sale: TotalSaleReportDealerWiseResponse | null = null;
  monthSale: TotalSaleReportDealerWiseResponse | null = null;
  proforma: ComparisonReportPagedResponse | null = null;
  modelStock: ModelWiseStockPivotResponse | null = null;
  historicalUnits: number | null = null;
  failed = { sale: false, monthSale: false, proforma: false, stock: false };

  // ---- charts: each with its own Current / Historical switch
  trendSource: SaleSource = 'current';
  modelSource: SaleSource = 'current';
  dealerSource: SaleSource = 'current';
  typeSource: SaleSource = 'current';
  readonly sourceOptions: { value: SaleSource; label: string }[] = [
    { value: 'current', label: 'Current Vehicle Sale' },
    { value: 'historical', label: 'Historical Vehicle Sale' }
  ];

  monthly: MonthlySales | null = null;
  models: ModelSales[] = [];
  dealers: DealerSales[] = [];
  vtype: VehicleTypeSales | null = null;
  chartLoading = { trend: false, model: false, dealer: false, type: false };
  chartFailed = { trend: false, model: false, dealer: false, type: false };

  private charts: Record<string, ApexCharts | undefined> = {};
  private viewReady = false;

  constructor(
    private report: ReportService,
    private sales: DashboardSalesService,
    private router: Router,
    private zone: NgZone
  ) { }

  ngOnInit(): void { this.load(); }

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.renderAll();
  }

  ngOnDestroy(): void {
    Object.values(this.charts).forEach(c => c?.destroy());
    this.charts = {};
  }

  // ---------------------------------------------------------------- period
  onRange(r: DateRange): void {
    this.from = r.from;
    this.to = r.to;
    this.load();
  }

  get periodLabel(): string { return fmtRange(this.from, this.to); }
  get rangeParams(): Record<string, string> { return { fromDate: this.from, toDate: this.to }; }
  /** the trend compares the year of the "To" date with the year before */
  get trendYear(): number { return Number(this.to.slice(0, 4)) || new Date().getFullYear(); }

  // ---------------------------------------------------------------- data
  load(): void {
    this.loading = true;
    this.failed = { sale: false, monthSale: false, proforma: false, stock: false };
    this.sale = this.monthSale = this.proforma = null;
    this.modelStock = null;
    this.historicalUnits = null;
    const month = this.monthRange;
    let pending = 4;
    const done = () => { if (--pending === 0) { this.loading = false; this.lastUpdated = new Date(); } };

    this.report.getTotalSaleReportDealerWise({ fromDate: this.from, toDate: this.to })
      .pipe(catchError(() => { this.failed.sale = true; return of(null); }))
      .subscribe(r => { this.sale = r; done(); });
    this.report.getTotalSaleReportDealerWise({ fromDate: month.from, toDate: month.to })
      .pipe(catchError(() => { this.failed.monthSale = true; return of(null); }))
      .subscribe(r => { this.monthSale = r; done(); });
    this.report.getComparisonReport({ fromDate: this.from, toDate: this.to, pageIndex: 1, pageSize: 1 })
      .pipe(catchError(() => { this.failed.proforma = true; return of(null); }))
      .subscribe(r => { this.proforma = r; done(); });
    // 02.12.2026 stock count follows the dashboard dates (vehicles inwarded in the range and not yet invoiced)
    this.report.getModelWiseStockCountReport({ fromDate: this.from, toDate: this.to })
      .pipe(catchError(() => { this.failed.stock = true; return of(null); }))
      .subscribe(r => { this.modelStock = r; done(); });
    this.sales.historicalCount(this.from, this.to).pipe(catchError(() => of(null)))
      .subscribe(r => this.historicalUnits = r ? r.units : null);

    this.loadTrend();
    this.loadModels();
    this.loadDealers();
    this.loadType();
  }

  loadTrend(): void {
    this.chartLoading.trend = true; this.chartFailed.trend = false;
    this.sales.monthly(this.trendSource, this.trendYear)
      .pipe(catchError(() => { this.chartFailed.trend = true; return of(null); }))
      .subscribe(r => { this.monthly = r; this.chartLoading.trend = false; this.later(() => this.renderTrend()); });
  }

  loadModels(): void {
    this.chartLoading.model = true; this.chartFailed.model = false;
    this.sales.byModel(this.modelSource, this.from, this.to, 8)
      .pipe(catchError(() => { this.chartFailed.model = true; return of([] as ModelSales[]); }))
      .subscribe(r => { this.models = r || []; this.chartLoading.model = false; this.later(() => this.renderModels()); });
  }

  loadDealers(): void {
    this.chartLoading.dealer = true; this.chartFailed.dealer = false;
    this.sales.topDealers(this.dealerSource, this.from, this.to, 8)
      .pipe(catchError(() => { this.chartFailed.dealer = true; return of([] as DealerSales[]); }))
      .subscribe(r => { this.dealers = r || []; this.chartLoading.dealer = false; });
  }

  loadType(): void {
    this.chartLoading.type = true; this.chartFailed.type = false;
    this.sales.vehicleType(this.typeSource, this.from, this.to)
      .pipe(catchError(() => { this.chartFailed.type = true; return of(null); }))
      .subscribe(r => { this.vtype = r; this.chartLoading.type = false; this.later(() => this.renderType()); });
  }

  /** wait one tick so @if blocks render their chart containers */
  private later(fn: () => void): void { setTimeout(() => this.zone.runOutsideAngular(fn)); }

  // ---------------------------------------------------------------- KPIs
  get unitsSold(): number | null { return this.sale ? this.sale.grandTotal?.totalUnitsSold ?? 0 : null; }
  get salesValue(): number | null { return this.sale ? this.sale.grandTotal?.totalFinalAmount ?? 0 : null; }
  get stockUnits(): number | null { return this.modelStock ? this.modelStock.grandTotal ?? 0 : null; }
  get modelCount(): number { return this.modelStock?.modelNames?.length ?? 0; }

  /** 1st of this month - today (local dates) */
  get monthRange(): DateRange { return { from: monthStart(), to: isoDate(new Date()) }; }
  get monthLabel(): string { return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
  get monthUnits(): number | null { return this.monthSale ? this.monthSale.grandTotal?.totalUnitsSold ?? 0 : null; }
  get monthValue(): number | null { return this.monthSale ? this.monthSale.grandTotal?.totalFinalAmount ?? 0 : null; }
  get proformaCount(): number | null { return this.proforma ? this.proforma.totalWithPerforma ?? 0 : null; }
  get proformaBilled(): number { return this.proforma?.totalSaleBillCreated ?? 0; }
  get proformaPending(): number { return Math.max(0, (this.proformaCount ?? 0) - this.proformaBilled); }
  get greeting(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }
  get today(): Date { return new Date(); }

  // ---------------------------------------------------------------- KPI clicks
  private goTo(path: string, params?: Record<string, string>): void {
    this.zone.run(() => this.router.navigate([path], params ? { queryParams: params } : undefined));
  }

  /** Units Sold / Current Month cards: Historical sale register or current DMS sale report, with the dashboard dates */
  private askSaleSource(currentPath: string): void {
    const hist = this.historicalUnits !== null ? ` (${this.num(this.historicalUnits)})` : '';
    Swal.fire({
      title: 'Open vehicle sale data',
      html: `Period <b>${this.periodLabel}</b>.<br>Which sale data do you want to open?`,
      icon: 'question',
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: `Historical Vehicle Sale${hist}`,
      denyButtonText: 'Current Vehicle Sale',
      cancelButtonText: 'Cancel',
      confirmButtonColor: C.purple,
      denyButtonColor: C.blue
    }).then(r => {
      if (r.isConfirmed) this.goTo(this.links.historicalSale, this.rangeParams);
      else if (r.isDenied) this.goTo(currentPath, this.rangeParams);
    });
  }

  openUnitsSold(): void { this.askSaleSource(this.links.vehicleSale); }
  // 02.12.2026 KPI 2 opens Total Sale (dealer-wise) directly with the dashboard dates - no Historical / Current popup
  openMonthSold(): void { this.goTo(this.links.totalSale, this.rangeParams); }
  openProforma(): void { this.goTo(this.links.proforma, { ...this.rangeParams, performa: 'yes' }); }
  openStock(): void { this.goTo(this.links.modelStock, this.rangeParams); }

  /** report page of a chart's selected source */
  sourceLink(source: SaleSource): string { return source === 'historical' ? this.links.historicalSale : this.links.vehicleSale; }

  openDealer(d: DealerSales): void {
    const params = { ...this.rangeParams, dealerCode: d.dealerCode };
    this.goTo(this.dealerSource === 'historical' ? this.links.historicalSale : this.links.totalSale, params);
  }

  // ---------------------------------------------------------------- charts
  private replace(key: string, el: HTMLElement | undefined, options: any | null): void {
    this.charts[key]?.destroy();
    this.charts[key] = undefined;
    if (!el || !options) return;
    const c = new ApexCharts(el, options);
    c.render();
    this.charts[key] = c;
  }

  private chartBase(type: 'bar' | 'donut', height: number, onClick?: (series: number, index: number) => void): any {
    return {
      type, height, fontFamily: C.font,
      toolbar: { show: false }, zoom: { enabled: false },
      animations: { enabled: true, speed: 400 },
      events: onClick ? { dataPointSelection: (_e: any, _c: any, cfg: any) => onClick(cfg.seriesIndex, cfg.dataPointIndex) } : {},
      parentHeightOffset: 0
    };
  }

  private renderAll(): void {
    if (!this.viewReady) return;
    this.zone.runOutsideAngular(() => { this.renderTrend(); this.renderModels(); this.renderType(); });
  }

  get hasTrend(): boolean { return !!this.monthly && [...this.monthly.months, ...this.monthly.previousMonths].some(v => v > 0); }
  get trendTotal(): number { return this.monthly?.months.reduce((a, b) => a + b, 0) ?? 0; }
  get trendPrevTotal(): number { return this.monthly?.previousMonths.reduce((a, b) => a + b, 0) ?? 0; }
  get trendGrowth(): number | null {
    const p = this.trendPrevTotal;
    return p > 0 ? Math.round(((this.trendTotal - p) / p) * 1000) / 10 : null;
  }

  /** Jan-Dec units: last year vs this year; a bar opens that month in the source report */
  private renderTrend(): void {
    if (!this.viewReady) return;
    const m = this.monthly;
    if (!m || !this.hasTrend) { this.replace('trend', this.trendChartEl?.nativeElement, null); return; }
    // 03.12.2026 two bars in EVERY month (last year | this year). A month with 0 units gets a thin stub bar so
    // both bars are always visible; labels and tooltip always show the real figure (0 stays 0).
    const real = [m.previousMonths, m.months];
    const max = Math.max(1, ...m.previousMonths, ...m.months);
    const stub = max * 0.02;
    const shown = real.map(arr => arr.map(v => (v > 0 ? v : stub)));
    const realOf = (s: number, i: number) => real[s]?.[i] ?? 0;
    this.replace('trend', this.trendChartEl?.nativeElement, {
      chart: this.chartBase('bar', 340, (s, i) => {
        const y = s === 0 ? m.previousYear : m.year;
        this.goTo(this.sourceLink(this.trendSource), { fromDate: isoDate(new Date(y, i, 1)), toDate: isoDate(new Date(y, i + 1, 0)) });
      }),
      series: [
        { name: String(m.previousYear), data: shown[0] },
        { name: String(m.year), data: shown[1] }
      ],
      colors: ['#94a3b8', C.blue],
      plotOptions: { bar: { columnWidth: '78%', borderRadius: 3, borderRadiusApplication: 'end', dataLabels: { position: 'top' } } },
      dataLabels: { enabled: true, offsetY: -18, style: { fontSize: '10px', fontWeight: 600, colors: ['#475569'] },
                    formatter: (_v: number, o: any) => this.num(realOf(o.seriesIndex, o.dataPointIndex)) },
      stroke: { show: true, width: 2, colors: ['transparent'] },
      xaxis: { categories: MONTHS, labels: { style: { colors: C.axis, fontSize: '12px' } }, axisBorder: { color: C.grid }, axisTicks: { show: false } },
      yaxis: { labels: { style: { colors: C.axis }, formatter: (v: number) => this.num(v) }, min: 0, forceNiceScale: true },
      grid: { borderColor: C.grid, strokeDashArray: 4 },
      legend: { position: 'top', horizontalAlign: 'center', fontSize: '13px', markers: { size: 7, shape: 'circle' }, itemMargin: { horizontal: 12 } },
      tooltip: { shared: true, intersect: false,
                 y: { formatter: (_v: number, o: any) => `${this.num(realOf(o.seriesIndex, o.dataPointIndex))} units` } }
    });
  }

  /** horizontal bars: units by model in the period */
  private renderModels(): void {
    if (!this.viewReady) return;
    const rows = this.models;
    this.replace('model', this.modelChartEl?.nativeElement, !rows.length ? null : {
      chart: this.chartBase('bar', 330, () => this.goTo(this.sourceLink(this.modelSource), this.rangeParams)),
      series: [{ name: 'Units Sold', data: rows.map(x => x.units) }],
      colors: PALETTE,
      plotOptions: { bar: { horizontal: true, distributed: true, barHeight: '55%', borderRadius: 4, borderRadiusApplication: 'end' } },
      dataLabels: { enabled: true, textAnchor: 'start', offsetX: 6, style: { fontSize: '12px', fontWeight: 600, colors: ['#334155'] },
                    formatter: (v: number) => this.num(v) },
      xaxis: { categories: rows.map(x => x.model), labels: { style: { colors: C.axis }, formatter: (v: string) => this.num(Number(v)) },
               axisBorder: { show: false }, axisTicks: { show: false } },
      yaxis: { labels: { style: { colors: C.axis, fontSize: '12px' }, maxWidth: 140 } },
      grid: { borderColor: C.grid, strokeDashArray: 4, xaxis: { lines: { show: true } }, yaxis: { lines: { show: false } } },
      legend: { show: false },
      tooltip: { y: { formatter: (v: number) => `${this.num(v)} units` } }
    });
  }

  /** 03.12.2026 current = B2B / B2C; historical = Sale Type split (historical sales have no B2B / B2C) */
  get typeGroups(): { label: string; units: number }[] {
    const t = this.vtype;
    if (!t) return [];
    if (t.groups?.length) return t.groups.filter(g => g.units > 0);
    return [{ label: 'B2B', units: t.b2b ?? 0 }, { label: 'B2C', units: t.b2c ?? 0 }].filter(g => g.units > 0);
  }
  get typeTotal(): number { return this.typeGroups.reduce((s, g) => s + g.units, 0); }
  get typeSubtitle(): string { return this.typeSource === 'historical' ? 'Sale Type' : 'B2B / B2C'; }

  /** donut: B2B vs B2C units */
  private renderType(): void {
    if (!this.viewReady) return;
    const g = this.typeGroups;
    const total = this.typeTotal;
    this.replace('type', this.typeChartEl?.nativeElement, total <= 0 ? null : {
      chart: this.chartBase('donut', 270, () => this.goTo(this.sourceLink(this.typeSource), this.rangeParams)),
      series: g.map(x => x.units),
      labels: g.map(x => x.label),
      colors: [C.purple, C.green, C.amber, C.teal, C.pink, C.orange, C.sky],
      stroke: { width: 3, colors: ['#fff'] },
      dataLabels: { enabled: true, formatter: (v: number) => `${Math.round(v)}%` },
      legend: { position: 'bottom', fontSize: '13px', markers: { size: 7, shape: 'circle' } },
      plotOptions: { pie: { donut: { size: '68%', labels: {
        show: true,
        value: { fontSize: '22px', fontWeight: 700, color: '#0f172a', formatter: (v: string) => this.num(Number(v)) },
        total: { show: true, label: 'Units', color: C.axis, formatter: () => this.num(total) }
      } } } },
      tooltip: { y: { formatter: (v: number) => `${this.num(v)} units` } }
    });
  }

  // ---------------------------------------------------------------- format
  num(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) return '—';
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v);
  }

  inr(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(v)) return '—';
    const abs = Math.abs(v);
    if (abs >= 1e7) return `₹${(v / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `₹${(v / 1e5).toFixed(2)} L`;
    return `₹${this.num(v)}`;
  }

  get anyFailed(): boolean { return Object.values(this.failed).some(Boolean); }
}
