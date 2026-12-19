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
const FY_MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
type TrendView = 'original' | 'trend' | 'cumulative' | 'change' | 'mix';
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
  /** 19.12.2026 the chart runs on the financial year (01.04 - 31.03) that holds the "To" date */
  get trendFyStart(): number {
    const [y, mo] = this.to.split('-').map(Number);
    if (!y) { const n = new Date(); return n.getMonth() >= 3 ? n.getFullYear() : n.getFullYear() - 1; }
    return mo >= 4 ? y : y - 1;
  }
  fyLabel(start: number): string { return `FY ${start}-${String(start + 1).slice(2)}`; }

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
    this.sales.monthly(this.trendSource, this.trendFyStart, true)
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

  // ---------------------------------------------------------------- Previous Vs. Current Year Secondary Sales
  // 19.12.2026 design as in the reference video: views Original / Trend / Cumulative / Change % / Mix and a stats line
  // (TOTAL, AVG / PERIOD, PEAK, <month> VS <month>, MIX). No "Data" tab.
  readonly trendViews: { key: TrendView; label: string; icon: string }[] = [
    { key: 'original', label: 'Original', icon: 'ri-bar-chart-horizontal-line' },
    { key: 'trend', label: 'Trend', icon: 'ri-line-chart-line' },
    { key: 'cumulative', label: 'Cumulative', icon: 'ri-bar-chart-2-line' },
    { key: 'change', label: 'Change %', icon: 'ri-arrow-left-right-line' },
    { key: 'mix', label: 'Mix', icon: 'ri-list-ordered-2' }
  ];
  trendView: TrendView = 'original';
  setTrendView(v: TrendView): void { this.trendView = v; this.later(() => this.renderTrend()); }

  /** months shown: all 12, or up to this month when it is the running financial year (Apr = 1) */
  private get trendMonthCount(): number {
    const m = this.monthly;
    if (!m) return 12;
    const now = new Date();
    const curFy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return m.year === curFy ? ((now.getMonth() - 3 + 12) % 12) + 1 : 12;
  }
  /** units per month, both years together */
  private get combined(): number[] {
    const m = this.monthly;
    return m ? FY_MONTHS.map((_, i) => (m.previousMonths[i] || 0) + (m.months[i] || 0)) : [];
  }
  get trendStats(): { total: number; avg: number; peakMonth: string; peak: number; lastLabel: string; lastChange: number | null; prevPct: number; curPct: number } | null {
    const m = this.monthly;
    if (!m || !this.hasTrend) return null;
    const c = this.combined;
    const total = c.reduce((a, b) => a + b, 0);
    let peakI = 0;
    c.forEach((v, i) => { if (v > c[peakI]) peakI = i; });
    const n = this.trendMonthCount;
    const li = n - 1;
    const lastChange = li > 0 && c[li - 1] > 0 ? Math.round(((c[li] - c[li - 1]) / c[li - 1]) * 1000) / 10 : null;
    const prevT = this.trendPrevTotal;
    const prevPct = total ? Math.round((prevT / total) * 100) : 0;
    return {
      total, avg: Math.round(total / 12), peakMonth: FY_MONTHS[peakI], peak: c[peakI],
      lastLabel: li > 0 ? `${FY_MONTHS[li]} vs ${FY_MONTHS[li - 1]}` : FY_MONTHS[li],
      lastChange, prevPct, curPct: total ? 100 - prevPct : 0
    };
  }

  private renderTrend(): void {
    if (!this.viewReady) return;
    const m = this.monthly;
    const el = this.trendChartEl?.nativeElement;
    if (!m || !this.hasTrend) { this.replace('trend', el, null); return; }
    // 19.12.2026 previous FY red, current FY green; months Apr..Mar
    const PREV = '#dc2626', CUR = '#16a34a', UP = '#16a34a', DOWN = '#c81e1e';
    const prevName = `Previous Year (${this.fyLabel(m.previousYear)})`, curName = `Current Year (${this.fyLabel(m.year)})`;
    const openMonth = (s: number, i: number) => {
      if (i < 0) return;
      const start = s === 0 ? m.previousYear : m.year;
      const y = i < 9 ? start : start + 1, mo = (i + 3) % 12;
      this.goTo(this.sourceLink(this.trendSource), { fromDate: isoDate(new Date(y, mo, 1)), toDate: isoDate(new Date(y, mo + 1, 0)) });
    };
    const base = (type: string, onClick?: (s: number, i: number) => void) => ({
      ...this.chartBase('bar', 320, onClick),
      type,
      events: onClick ? {
        markerClick: (_e: any, _c: any, o: any) => onClick(o.seriesIndex, o.dataPointIndex),
        dataPointSelection: (_e: any, _c: any, o: any) => onClick(o.seriesIndex, o.dataPointIndex)
      } : {}
    });
    const xaxis = (cats: string[]) => ({ categories: cats, labels: { style: { colors: C.axis, fontSize: '12px' } }, axisBorder: { color: C.grid }, axisTicks: { show: false }, tooltip: { enabled: false } });
    const yNum = { min: 0, forceNiceScale: true, labels: { style: { colors: C.axis }, formatter: (v: number) => this.short(v) } };
    const grid = { borderColor: C.grid, strokeDashArray: 4 };
    const legend = { position: 'top', horizontalAlign: 'center', fontSize: '13px', markers: { size: 6, shape: 'circle' }, itemMargin: { horizontal: 14 } };
    const units = (v: number) => `${this.num(v)} units`;
    let opt: any;

    switch (this.trendView) {
      case 'original':
        opt = {
          chart: base('line', openMonth),
          series: [{ name: prevName, data: m.previousMonths }, { name: curName, data: m.months }],
          colors: [PREV, CUR], stroke: { width: 2.5, curve: 'straight' },
          markers: { size: 4, strokeWidth: 0, hover: { size: 6 } },
          xaxis: xaxis(FY_MONTHS),
          yaxis: { ...yNum, title: { text: 'Secondary Sales', style: { color: C.axis, fontWeight: 500 } } },
          grid, legend: { ...legend, position: 'bottom' }, dataLabels: { enabled: false },
          tooltip: { shared: false, intersect: true, y: { formatter: units } }
        };
        break;
      case 'trend':
        opt = {
          chart: base('line', openMonth),
          series: [{ name: prevName, data: m.previousMonths }, { name: curName, data: m.months }],
          colors: [PREV, CUR], stroke: { width: 2.5, curve: 'smooth' }, markers: { size: 0, hover: { size: 6 } },
          xaxis: xaxis(FY_MONTHS), yaxis: yNum, grid, legend, dataLabels: { enabled: false },
          tooltip: { shared: true, intersect: false, y: { formatter: units } }
        };
        break;
      case 'cumulative': {
        const run = (a: number[]) => { let t = 0; return a.map(v => (t += v || 0)); };
        const n = this.trendMonthCount;
        const cur = run(m.months).map((v, i) => (i < n ? v : null));
        opt = {
          chart: base('area', openMonth),
          series: [{ name: `${prevName} (to date)`, data: run(m.previousMonths) }, { name: `${curName} (to date)`, data: cur }],
          colors: [PREV, CUR], stroke: { width: 2.5, curve: 'straight' },
          fill: { type: 'solid', opacity: [0.12, 0.12] }, markers: { size: 3.5, strokeWidth: 0, hover: { size: 6 } },
          xaxis: xaxis(FY_MONTHS), yaxis: yNum, grid, legend, dataLabels: { enabled: false },
          tooltip: { shared: true, intersect: false, y: { formatter: units } }
        };
        break;
      }
      case 'change': {
        const c = this.combined;
        const n = this.trendMonthCount;
        const cats: string[] = [], data: (number | null)[] = [], labels: string[] = [];
        for (let i = 1; i < n; i++) {
          cats.push(FY_MONTHS[i]);
          labels.push(`${FY_MONTHS[i]} vs ${FY_MONTHS[i - 1]}`);
          data.push(c[i - 1] > 0 ? Math.round(((c[i] - c[i - 1]) / c[i - 1]) * 1000) / 10 : null);
        }
        opt = {
          chart: base('bar'),
          series: [{ name: 'Change %', data }],
          plotOptions: { bar: { columnWidth: '42%', borderRadius: 3, colors: { ranges: [{ from: -100000, to: -0.0001, color: DOWN }, { from: 0, to: 100000, color: UP }] }, dataLabels: { position: 'top' } } },
          colors: [UP],
          dataLabels: { enabled: true, offsetY: -18, style: { fontSize: '11px', fontWeight: 600, colors: ['#475569'] },
                        formatter: (v: number | null) => (v === null || v === undefined ? '' : `${v}%`) },
          xaxis: xaxis(cats),
          yaxis: { forceNiceScale: true, labels: { style: { colors: C.axis }, formatter: (v: number) => `${Math.round(v)}%` } },
          grid, legend: { show: false },
          tooltip: { custom: ({ dataPointIndex: i }: any) => {
            const v = data[i];
            return `<div class="db-tip"><span>${labels[i]}:</span> <b>${v === null ? 'n/a (0 last month)' : v + '%'}</b></div>`;
          } }
        };
        break;
      }
      case 'mix': {
        const prevSh: number[] = [], curSh: number[] = [];
        FY_MONTHS.forEach((_, i) => {
          const p = m.previousMonths[i] || 0, cu = m.months[i] || 0, t = p + cu;
          prevSh.push(t ? Math.round((p / t) * 10000) / 100 : 0);
          curSh.push(t ? Math.round((cu / t) * 10000) / 100 : 0);
        });
        opt = {
          chart: { ...base('bar', openMonth), stacked: true, stackType: '100%' },
          series: [{ name: prevName, data: prevSh }, { name: curName, data: curSh }],
          colors: [PREV, CUR],
          plotOptions: { bar: { columnWidth: '55%' } },
          xaxis: xaxis(FY_MONTHS),
          yaxis: { max: 100, labels: { style: { colors: C.axis }, formatter: (v: number) => `${Math.round(v)}%` } },
          grid, legend: { ...legend, markers: { size: 6, shape: 'square' } }, dataLabels: { enabled: false },
          tooltip: { shared: true, intersect: false, y: { formatter: (v: number, o: any) => {
            const raw = o.seriesIndex === 0 ? m.previousMonths[o.dataPointIndex] : m.months[o.dataPointIndex];
            return `${v}% (${this.num(raw || 0)})`;
          } } }
        };
        break;
      }
    }
    this.replace('trend', el, opt);
  }

  /** 1,200 -> 1.2K for axis labels */
  private short(v: number): string {
    const a = Math.abs(v);
    if (a >= 1e5) return `${Math.round(v / 1e3)}K`;
    if (a >= 1e3) return `${Math.round(v / 100) / 10}K`;
    return this.num(Math.round(v));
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
