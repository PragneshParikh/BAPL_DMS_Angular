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
import { forkJoin, of, Subscription } from 'rxjs';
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
import { DashboardFilter } from './dashboard-filter';
import { AccountAnalytics } from './account-analytics/account-analytics';
import { SupportAnalytics } from './support-analytics/support-analytics';
import { getDefaultDateRange } from '../../shared/date-range';
import { MenuService } from '../../core/services/menu-service';
import { StorageService } from '../../core/services/storage';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { PrefixService } from '../../core/services/prefix';
import { BillingTypeOptions, ModuleTypes } from '../../constant';
import { DashboardWorkshopService, JobMonthly, JobSource, WorkshopSummary } from '../../core/services/dashboard-workshop.service';
import { DateRange, fmtRange, isoDate, periodRange } from './dashboard-kit';

/** 19.12.2026 job card pages the WorkShop overview opens */
const WS_LINKS = {
  historical: '/historical-zero-hours-job-data',
  b2c: '/job-card',
  b2b: '/b2bjobcards',
  materialTransfer: '/material-transfer'
};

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
interface YearStats { total: number; avg: number; peakMonth: string; peak: number; lastLabel: string; lastChange: number | null; prevPct: number; curPct: number; }
type JobDoneView = 'original' | 'trend' | 'cumulative' | 'change';
type TrendView = 'original' | 'trend' | 'cumulative' | 'change' | 'mix' | 'data';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DashboardFilter, AccountAnalytics, SupportAnalytics],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('trendChart') trendChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('modelChart') modelChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('topModelChart') topModelChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('typeChart') typeChartEl?: ElementRef<HTMLDivElement>;
  @ViewChild('jobCmpChart') jobCmpEl?: ElementRef<HTMLDivElement>;
  @ViewChild('jobDoneChart') jobDoneEl?: ElementRef<HTMLDivElement>;

  readonly links = DASHBOARD_LINKS;
  /** Selected range (yyyy-MM-dd) - default this month (1st - today). */
  private readonly defaultDateRange = getDefaultDateRange();
  from = this.defaultDateRange.fromDate;
  to = this.defaultDateRange.toDate;

  loading = false;
  lastUpdated: Date | null = null;

  // ---- KPI data
  sale: TotalSaleReportDealerWiseResponse | null = null;
  monthSale: TotalSaleReportDealerWiseResponse | null = null;
  proforma: ComparisonReportPagedResponse | null = null;
  modelStock: ModelWiseStockPivotResponse | null = null;
  historicalUnits: number | null = null;
  failed = { sale: false, monthSale: false, proforma: false, stock: false, quarterSale: false };
  /** 24.12.2026 Quarterly Sale KPI: sales of the current financial-year quarter (Apr-Jun, Jul-Sep, Oct-Dec, Jan-Mar) to today */
  quarterSale: TotalSaleReportDealerWiseResponse | null = null;
  /** 24.12.2026 Top Model Sale chart (vertical bars) */
  topModelSource: SaleSource = 'current';
  topModels: ModelSales[] = [];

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
  /** 24.12.2026 Sale by Model: units of the same models in the same dates one year earlier (aligned with models) */
  modelsPrev: number[] = [];
  modelPrevRange = { from: '', to: '' };
  /** 24.12.2026 Sale by Model has its OWN months (not the dashboard dates):
   *  From month = the "previous" bar, To month = the "current" bar. Default: same month last year vs this month.
   *  Picking a From month sets To month to the same month one year later (not after this month). */
  readonly thisMonth = isoDate(new Date()).slice(0, 7);
  modelFromMonth = this.monthShift(this.thisMonth, -12);
  modelToMonth = this.thisMonth;
  private monthShift(ym: string, months: number): string {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + months, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  /** whole month (1st - last day, not after today) */
  private wholeMonth(ym: string): { from: string; to: string } {
    const [y, m] = ym.split('-').map(Number);
    const today = isoDate(new Date());
    const to = isoDate(new Date(y, m, 0));
    return { from: isoDate(new Date(y, m - 1, 1)), to: to > today ? today : to };
  }
  /** current bar = To month */
  get modelRange(): { from: string; to: string } { return this.wholeMonth(this.modelToMonth); }
  get modelRangeParams(): Record<string, string> { const r = this.modelRange; return { fromDate: r.from, toDate: r.to }; }
  pickModelMonth(which: 'from' | 'to', v: string): void {
    if (!v) return;
    if (which === 'from') {
      this.modelFromMonth = v;
      const next = this.monthShift(v, 12);
      this.modelToMonth = next > this.thisMonth ? this.thisMonth : next;
    } else {
      this.modelToMonth = v < this.modelFromMonth ? this.modelFromMonth : v;
    }
    this.loadModels();
  }
  dealers: DealerSales[] = [];
  vtype: VehicleTypeSales | null = null;
  chartLoading = { trend: false, model: false, topModel: false, dealer: false, type: false };
  chartFailed = { trend: false, model: false, topModel: false, dealer: false, type: false };

  private charts: Record<string, ApexCharts | undefined> = {};
  private viewReady = false;

  constructor(
    private report: ReportService,
    private sales: DashboardSalesService,
    private router: Router,
    private zone: NgZone,
    private menuService: MenuService,
    private storage: StorageService,
    private workshopApi: DashboardWorkshopService,
    private prefixService: PrefixService,
    private menuAccess: MenuAccessService
  ) { }

  // ---------------------------------------------------------------- 19.12.2026 ShowRoom / WorkShop tab
  /** WorkShop tab selected in the top bar: the overview shows job cards instead of vehicle sales */
  isWorkshop = false;
  /** 24.12.2026 Account tab selected in the top bar: Overview shows the Account Dashboard instead of vehicle sales */
  isAccount = false;
  /** 24.12.2026 Support tab: Overview shows the Support Dashboard (tickets) */
  isSupport = false;
  /** Account / Support: another dashboard component fills the page */
  get otherModule(): boolean { return this.isAccount || this.isSupport; }
  private moduleSub?: Subscription;
  ws: WorkshopSummary | null = null;
  wsLoading = false;
  wsFailed = false;
  wsMonthLabel = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  ngOnInit(): void {
    this.checkPrefixSetup();
    this.isWorkshop = this.isWorkshopModule(this.storage.getSelectedModule());
    this.isAccount = this.isAccountModule(this.storage.getSelectedModule());
    this.isSupport = this.isSupportModule(this.storage.getSelectedModule());
    this.moduleSub = this.menuService.activeModule$.subscribe(m => {
      const w = this.isWorkshopModule(m);
      const a = this.isAccountModule(m);
      const s = this.isSupportModule(m);
      if (w === this.isWorkshop && a === this.isAccount && s === this.isSupport) return;
      const wasOther = this.otherModule;
      this.isWorkshop = w;
      this.isAccount = a;
      this.isSupport = s;
      if (a || s) return;   // the Account / Support Dashboard loads its own figures
      if (wasOther) {
        // the sales / workshop blocks were not on the page: their charts must be drawn again
        Object.keys(this.charts).forEach(k => { this.charts[k]?.destroy(); this.charts[k] = undefined; });
      }
      this.load();
      if (!w) {
        ['jobCmp', 'jobDone'].forEach(k => { this.charts[k]?.destroy(); this.charts[k] = undefined; });
        this.later(() => this.renderAll());   // sales charts were hidden - draw them again at full width
      }
    });
    this.load();
  }

  private checkPrefixSetup(): void {
    const user = this.storage.getUser();
    const roles = [
      this.storage.getRole(),
      ...(Array.isArray(user?.roles) ? user.roles : []),
      ...(Array.isArray(user?.employeeRoles) ? user.employeeRoles : [])
    ]
      .filter((role): role is string => typeof role === 'string')
      .map(role => role.toLowerCase().replace(/[^a-z]/g, ''));

    if (this.storage.isEmployeeLogin() ||
      roles.some(role => role === 'admin' || role === 'superadmin')) return;

    const dealerCodes = this.storage.getAllDealerCodes();
    const dealerCode = this.storage.getDealerCode().trim();
    if (!dealerCodes.length || !dealerCode) {
      if (sessionStorage.getItem('prefixSetupPromptDismissed') !== 'unassigned') {
        void Swal.fire({
          icon: 'info',
          title: 'Dealer Assignment Required',
          text: 'This account is not linked to a dealer yet. Please contact your administrator to complete dealer assignment before configuring prefixes.',
          confirmButtonText: 'OK'
        }).then(() => sessionStorage.setItem('prefixSetupPromptDismissed', 'unassigned'));
      }
      return;
    }

    if (sessionStorage.getItem('prefixSetupPromptDismissed') === dealerCode) return;

    this.prefixService.getByDealerCode(encodeURIComponent(dealerCode)).subscribe({
      next: (response: unknown) => {
        if (!Array.isArray(response)) {
          console.error('Unexpected response while checking dealer prefix setup.');
          void Swal.fire({
            icon: 'warning',
            title: 'Prefix Setup Unavailable',
            text: 'Could not verify prefix setup. Please try again later.'
          });
          return;
        }

        const sequences = response.flatMap((prefix: unknown) => {
          if (!prefix || typeof prefix !== 'object') return [];
          const sequenceName = 'sequenceName' in prefix && typeof prefix.sequenceName === 'string'
            ? prefix.sequenceName
            : 'SequenceName' in prefix && typeof prefix.SequenceName === 'string'
              ? prefix.SequenceName
              : '';
          if (!sequenceName) return [];

          const isActive = ('isActive' in prefix && prefix.isActive === true) ||
            ('IsActive' in prefix && prefix.IsActive === true);
          const rawBillingType = 'billingType' in prefix
            ? prefix.billingType
            : 'BillingType' in prefix
              ? prefix.BillingType
              : null;
          const billingType = typeof rawBillingType === 'number' ? rawBillingType : null;

          return [{ sequenceName, isActive, billingType }];
        });
        const dealerManagedModules = ModuleTypes.filter(module => !module.isAdmin);
        const missingPages = [...new Set(dealerManagedModules.flatMap(module => {
          const moduleSequences = sequences.filter(sequence =>
            sequence.sequenceName.toLowerCase() === module.name.toLowerCase() && sequence.isActive
          );

          if (module.name.toLowerCase() === 'sale_bill') {
            return BillingTypeOptions
              .filter(billingType => !moduleSequences.some(sequence => sequence.billingType === billingType.id))
              .map(() => module.moduleName);
          }

          return moduleSequences.length ? [] : [module.moduleName];
        }))];

        if (missingPages.length) {
          void this.showPrefixSetupPrompt(dealerCode, missingPages);
        }
      },
      error: (error: unknown) => {
        console.error('Failed to check dealer prefix setup:', error);
        void Swal.fire({
          icon: 'warning',
          title: 'Prefix Setup Unavailable',
          text: 'Could not verify prefix setup. Please try again later.'
        });
      }
    });
  }

  private async showPrefixSetupPrompt(dealerCode: string, missingPages: string[]): Promise<void> {
    const missingPageItems = missingPages
      .map(page => `<li>${page}</li>`)
      .join('');

    const result = await Swal.fire({
      icon: 'warning',
      title: 'Prefix Setup Incomplete',
      html: `<ul style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 24px;text-align:left;margin:0;padding-left:24px">${missingPageItems}</ul>`,
      confirmButtonText: 'Configure Prefix',
      showCancelButton: true,
      cancelButtonText: 'Continue for now',
      allowOutsideClick: false,
      allowEscapeKey: false,
      width: '640px'
    });

    if (result.isConfirmed) {
      await this.router.navigate(['/prefix']);
      return;
    }

    sessionStorage.setItem('prefixSetupPromptDismissed', dealerCode);
  }

  private isSupportModule(m: string | null | undefined): boolean {
    return (m || '').replace(/\s+/g, '').toLowerCase() === 'support';
  }

  private isAccountModule(m: string | null | undefined): boolean {
    return (m || '').replace(/\s+/g, '').toLowerCase() === 'account';
  }

  private isWorkshopModule(m: string | null | undefined): boolean {
    return (m || '').replace(/\s+/g, '').toLowerCase() === 'workshop';
  }

  loadWorkshop(): void {
    this.wsLoading = true;
    this.wsFailed = false;
    this.workshopApi.summary(this.from, this.to)
      .pipe(catchError(() => { this.wsFailed = true; return of(null); }))
      .subscribe(r => { this.ws = r; this.wsLoading = false; this.lastUpdated = new Date(); });
    this.loadJobMonthly();
  }

  // ---------------------------------------------------------------- 19.12.2026 WorkShop job charts
  readonly jobSourceOptions: { value: JobSource; label: string }[] = [
    { value: 'all', label: 'All Jobs (Historical + Current)' },
    { value: 'current', label: 'Current Jobs (B2C + B2B)' },
    { value: 'historical', label: 'Historical Jobs' }
  ];
  readonly jobDoneViews = [
    { key: 'original' as JobDoneView, label: 'Original', icon: 'ri-bar-chart-horizontal-line' },
    { key: 'trend' as JobDoneView, label: 'Trend', icon: 'ri-line-chart-line' },
    { key: 'cumulative' as JobDoneView, label: 'Cumulative', icon: 'ri-bar-chart-2-line' },
    { key: 'change' as JobDoneView, label: 'Change %', icon: 'ri-arrow-left-right-line' }
  ];
  jobSource: JobSource = 'all';
  jobMonthly: JobMonthly | null = null;
  jobLoading = false;
  jobFailed = false;
  jobView: TrendView = 'original';
  jobDoneView: JobDoneView = 'original';

  loadJobMonthly(): void {
    this.jobLoading = true;
    this.jobFailed = false;
    this.workshopApi.monthly(this.trendFyStart, this.jobSource)
      .pipe(catchError(() => { this.jobFailed = true; return of(null); }))
      .subscribe(r => { this.jobMonthly = r; this.jobLoading = false; this.later(() => this.renderJobCharts()); });
  }
  setJobView(v: TrendView): void { this.jobView = v; this.later(() => this.renderJobCharts()); }
  setJobDoneView(v: JobDoneView): void { this.jobDoneView = v; this.later(() => this.renderJobCharts()); }

  private get jobAsSales(): MonthlySales | null {
    const j = this.jobMonthly;
    return j ? { source: 'current', year: j.year, months: j.months, previousYear: j.previousYear, previousMonths: j.previousMonths } : null;
  }
  get hasJobs(): boolean { const j = this.jobMonthly; return !!j && [...j.months, ...j.previousMonths].some(v => v > 0); }
  get jobStats(): YearStats | null { return this.statsOf(this.jobAsSales); }
  /** Monthwise Jobs Done: current financial year only */
  get jobDoneStats(): { total: number; avg: number; peakMonth: string; peak: number; lastLabel: string; lastChange: number | null } | null {
    const m = this.jobAsSales;
    if (!m) return null;
    const c = m.months;
    const total = c.reduce((a, b) => a + (b || 0), 0);
    if (!total) return null;
    let peakI = 0;
    c.forEach((v, i) => { if (v > c[peakI]) peakI = i; });
    const li = this.fyMonthCount(m) - 1;
    return {
      total, avg: Math.round(total / 12), peakMonth: FY_MONTHS[peakI], peak: c[peakI],
      lastLabel: li > 0 ? `${FY_MONTHS[li]} vs ${FY_MONTHS[li - 1]}` : FY_MONTHS[li],
      lastChange: li > 0 && c[li - 1] > 0 ? Math.round(((c[li] - c[li - 1]) / c[li - 1]) * 1000) / 10 : null
    };
  }

  private openJobMonth(fyStart: number, i: number): void {
    if (i < 0) return;
    const y = i < 9 ? fyStart : fyStart + 1, mo = (i + 3) % 12;
    const params = { fromDate: isoDate(new Date(y, mo, 1)), toDate: isoDate(new Date(y, mo + 1, 0)) };
    if (this.jobSource === 'historical') { this.goTo(WS_LINKS.historical, params); return; }
    // B2C + B2B (and historical when "All Jobs") are added together in the graphs - ask which list to open
    this.askJobList(params, this.jobSource === 'all', `Open ${FY_MONTHS[i]} ${y} job cards`);
  }

  private renderJobCharts(): void {
    if (!this.viewReady || !this.isWorkshop) return;
    const m = this.jobAsSales;
    const ok = !!m && this.hasJobs;
    this.replace('jobCmp', this.jobCmpEl?.nativeElement, ok ? this.yearChart(m!, this.jobView, 'jobs', 'Jobs Count',
      (s, i) => this.openJobMonth(s === 0 ? m!.previousYear : m!.year, i), 'video') : null);
    this.replace('jobDone', this.jobDoneEl?.nativeElement, ok ? this.jobDoneChart(m!) : null);
  }

  /** current FY month by month: bars with the count on top (Original), Trend, Cumulative, Change % */
  private jobDoneChart(m: MonthlySales): any {
    const BAR = '#4338ca', UP = '#16a34a', DOWN = '#c81e1e';
    const n = this.fyMonthCount(m);
    const name = `Jobs Done (${this.fyLabel(m.year)})`;
    const open = (_s: number, i: number) => this.openJobMonth(m.year, i);
    const base = (type: string, onClick?: (s: number, i: number) => void) => ({
      ...this.chartBase('bar', 320, onClick), type,
      events: onClick ? {
        markerClick: (_e: any, _c: any, o: any) => onClick(o.seriesIndex, o.dataPointIndex),
        dataPointSelection: (_e: any, _c: any, o: any) => onClick(o.seriesIndex, o.dataPointIndex)
      } : {}
    });
    const xaxis = (cats: string[]) => ({ categories: cats, labels: { style: { colors: C.axis, fontSize: '12px' } }, axisBorder: { color: C.grid }, axisTicks: { show: false }, tooltip: { enabled: false } });
    const yNum = { min: 0, forceNiceScale: true, labels: { style: { colors: C.axis }, formatter: (v: number) => this.short(v) },
                   title: { text: 'Jobs Count', style: { color: C.axis, fontWeight: 500 } } };
    const grid = { borderColor: C.grid, strokeDashArray: 4 };
    const jobs = (v: number) => `${this.num(v)} jobs`;
    switch (this.jobDoneView) {
      case 'trend':
        return { chart: base('line', open), series: [{ name, data: m.months }], colors: [BAR], stroke: { width: 2.5, curve: 'smooth' },
                 markers: { size: 3, strokeWidth: 0, hover: { size: 6 } }, xaxis: xaxis(FY_MONTHS), yaxis: yNum, grid,
                 legend: { show: false }, dataLabels: { enabled: false }, tooltip: { y: { formatter: jobs } } };
      case 'cumulative': {
        let t = 0;
        const run = m.months.map((v, i) => (i < n ? (t += v || 0) : null));
        return { chart: base('area', open), series: [{ name: `${name} (to date)`, data: run }], colors: [BAR],
                 stroke: { width: 2.5, curve: 'straight' }, fill: { type: 'solid', opacity: 0.12 }, markers: { size: 3.5, strokeWidth: 0 },
                 xaxis: xaxis(FY_MONTHS), yaxis: yNum, grid, legend: { show: false }, dataLabels: { enabled: false }, tooltip: { y: { formatter: jobs } } };
      }
      case 'change': {
        const c = m.months, cats: string[] = [], data: (number | null)[] = [], labels: string[] = [];
        for (let i = 1; i < n; i++) {
          cats.push(FY_MONTHS[i]); labels.push(`${FY_MONTHS[i]} vs ${FY_MONTHS[i - 1]}`);
          data.push(c[i - 1] > 0 ? Math.round(((c[i] - c[i - 1]) / c[i - 1]) * 1000) / 10 : null);
        }
        return { chart: base('bar'), series: [{ name: 'Change %', data }],
                 plotOptions: { bar: { columnWidth: '42%', borderRadius: 3, colors: { ranges: [{ from: -100000, to: -0.0001, color: DOWN }, { from: 0, to: 100000, color: UP }] }, dataLabels: { position: 'top' } } },
                 colors: [UP], dataLabels: { enabled: true, offsetY: -18, style: { fontSize: '11px', fontWeight: 600, colors: ['#475569'] },
                                             formatter: (v: number | null) => (v === null || v === undefined ? '' : `${v}%`) },
                 xaxis: xaxis(cats), yaxis: { ...this.pctRange(data), labels: { style: { colors: C.axis }, formatter: (v: number) => `${Math.round(v)}%` } },
                 grid, legend: { show: false },
                 tooltip: { custom: ({ dataPointIndex: i }: any) => `<div class="db-tip"><span>${labels[i]}:</span> <b>${data[i] === null ? 'n/a (0 last month)' : data[i] + '%'}</b></div>` } };
      }
      default:
        // 24.12.2026 the count is written INSIDE each bar, vertically (white): side-by-side months with 5-digit counts
        // (19,669 / 20,146 / 20,058) overlapped when written horizontally on top. A bar too short for its number
        // (under ~18% of the tallest) gets no label - its count is in the tooltip. No "0" labels on empty months.
        {
          const top = Math.max(1, ...m.months.map(v => v || 0));
          return { chart: base('bar', open), series: [{ name, data: m.months }], colors: [BAR],
                   plotOptions: { bar: { columnWidth: '58%', borderRadius: 3, borderRadiusApplication: 'end',
                                         dataLabels: { position: 'center', orientation: 'vertical' } } },
                   dataLabels: { enabled: true, offsetY: 0, style: { fontSize: '11px', fontWeight: 600, colors: ['#ffffff'] },
                                 formatter: (v: number) => (v && v >= top * 0.18 ? this.num(v) : '') },
                   xaxis: xaxis(FY_MONTHS), yaxis: { ...yNum, forceNiceScale: false, max: this.headroom(m.months) }, grid,
                   legend: { show: false }, tooltip: { y: { formatter: jobs } } };
        }
    }
  }

  get wsMonthTotal(): number | null {
    return this.ws ? (this.ws.currentMonth?.b2c ?? 0) + (this.ws.currentMonth?.b2b ?? 0) : null;
  }

  /** KPI 1: Historical (Zero Hours Job Data) / B2C (/job-card) / B2B (/b2bjobcards) */
  openWsTotal(): void {
    Swal.fire({
      title: 'Open job cards',
      html: `Period <b>${this.periodLabel}</b>.<br>Which job cards do you want to open?`,
      icon: 'question',
      showDenyButton: true,
      showCancelButton: true,
      showCloseButton: true,
      confirmButtonText: 'Historical Job Cards',
      denyButtonText: 'B2C Job Cards',
      cancelButtonText: 'B2B Job Cards',
      confirmButtonColor: C.purple,
      denyButtonColor: C.blue,
      cancelButtonColor: C.green
    }).then(r => {
      if (r.isConfirmed) this.goTo(WS_LINKS.historical, this.rangeParams);
      else if (r.isDenied) this.goTo(WS_LINKS.b2c, this.rangeParams);
      else if (r.dismiss === Swal.DismissReason.cancel) this.goTo(WS_LINKS.b2b, this.rangeParams);
    });
  }
  /** 19.12.2026 the WorkShop figures combine B2C + B2B, so ask which list to open before leaving */
  askJobList(params: Record<string, string>, withHistorical = false, title = 'Open job cards'): void {
    const f = (v: string) => v.split('-').reverse().join('.');
    Swal.fire({
      title,
      html: `Period <b>${f(params['fromDate'])} – ${f(params['toDate'])}</b>.<br>This figure includes B2C and B2B job cards. Which list do you want to open?`,
      icon: 'question',
      showDenyButton: true,
      showCancelButton: withHistorical,
      showCloseButton: true,
      confirmButtonText: 'B2C Job Cards',
      denyButtonText: 'B2B Job Cards',
      cancelButtonText: 'Historical Job Cards',
      confirmButtonColor: C.blue,
      denyButtonColor: C.green,
      cancelButtonColor: C.purple
    }).then(r => {
      if (r.isConfirmed) this.goTo(WS_LINKS.b2c, params);
      else if (r.isDenied) this.goTo(WS_LINKS.b2b, params);
      else if (withHistorical && r.dismiss === Swal.DismissReason.cancel) this.goTo(WS_LINKS.historical, params);
    });
  }
  openWsMonth(): void {
    const dateRange = getDefaultDateRange();
    this.askJobList({ fromDate: dateRange.fromDate, toDate: dateRange.toDate }, false, 'Open this month\'s job cards');
  }
  openWsList(): void { this.askJobList(this.rangeParams); }
  /** 19.12.2026 Open / Closed cards: the list shows only those job cards (same rules as the count) */
  openWsStatus(status: 'open' | 'closed'): void {
    this.askJobList({ ...this.rangeParams, status }, false, status === 'open' ? 'Open job cards' : 'Closed job cards');
  }
  /** dashboard dates (+ status) for a Job Card Status table cell */
  wsq(status?: string): Record<string, string> { return status ? { ...this.rangeParams, status } : this.rangeParams; }
  readonly wsLinks = WS_LINKS;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.renderAll();
  }

  ngOnDestroy(): void {
    this.moduleSub?.unsubscribe();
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
    if (this.otherModule) return;   // 24.12.2026 Account / Support tab: their own dashboard loads its data
    if (this.isWorkshop) { this.loadWorkshop(); return; }
    this.loading = true;
    this.failed = { sale: false, monthSale: false, proforma: false, stock: false, quarterSale: false };
    this.sale = this.monthSale = this.proforma = this.quarterSale = null;
    this.modelStock = null;
    this.historicalUnits = null;
    const month = this.monthRange;
    let pending = 5;
    // 02.01.2027 the charts start only when the KPI figures are back: all 14 reports at once (for SuperAdmin over every
    // dealer) overloaded the database and ran into timeouts
    const seq = ++this.loadSeq;
    const done = () => {
      if (--pending !== 0) return;
      this.loading = false; this.lastUpdated = new Date();
      if (seq !== this.loadSeq) return;   // a newer load (dates / module changed) has taken over
      this.loadTrend();
      this.loadModels();
      this.loadTopModels();
      this.loadDealers();
      this.loadType();
    };

    this.report.getTotalSaleReportDealerWise({ fromDate: this.from, toDate: this.to })
      .pipe(catchError(() => { this.failed.sale = true; return of(null); }))
      .subscribe(r => { this.sale = r; done(); });
    this.report.getTotalSaleReportDealerWise({ fromDate: month.from, toDate: month.to })
      .pipe(catchError(() => { this.failed.monthSale = true; return of(null); }))
      .subscribe(r => { this.monthSale = r; done(); });
    const quarter = this.quarterRange;
    this.report.getTotalSaleReportDealerWise({ fromDate: quarter.from, toDate: quarter.to })
      .pipe(catchError(() => { this.failed.quarterSale = true; return of(null); }))
      .subscribe(r => { this.quarterSale = r; done(); });
    if (this.menuAccess.canView(90)) {
      this.report.getComparisonReport(
        { fromDate: this.from, toDate: this.to, pageIndex: 1, pageSize: 1 },
        90
      )
        .pipe(catchError(() => { this.failed.proforma = true; return of(null); }))
        .subscribe(r => { this.proforma = r; done(); });
    } else {
      done();
    }
    // 02.12.2026 stock count follows the dashboard dates (vehicles inwarded in the range and not yet invoiced)
    this.report.getModelWiseStockCountReport({ fromDate: this.from, toDate: this.to })
      .pipe(catchError(() => { this.failed.stock = true; return of(null); }))
      .subscribe(r => { this.modelStock = r; done(); });
    this.sales.historicalCount(this.from, this.to).pipe(catchError(() => of(null)))
      .subscribe(r => this.historicalUnits = r ? r.units : null);
  }
  private loadSeq = 0;

  loadTrend(): void {
    this.chartLoading.trend = true; this.chartFailed.trend = false;
    this.sales.monthly(this.trendSource, this.trendFyStart, true)
      .pipe(catchError(() => { this.chartFailed.trend = true; return of(null); }))
      .subscribe(r => { this.monthly = r; this.chartLoading.trend = false; this.later(() => this.renderTrend()); });
  }

  /** 24.12.2026 model name on up to 2 short lines under its bars ("…" if longer) */
  private modelLines(name: string): string[] {
    const words = (name || '').split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > 11) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
    }
    if (cur) lines.push(cur);
    return lines.length > 2 ? [lines[0], (lines[1] + ' ' + lines.slice(2).join(' ')).slice(0, 10).trimEnd() + '…'] : lines;
  }

  /** 24.12.2026 same date one year earlier (29 Feb -> 28 Feb) */
  private yearBack(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    const last = new Date(y - 1, m, 0).getDate();
    return `${y - 1}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
  }

  /** 24.12.2026 Sale by Model: top 8 models of the To month (current bar) + the same models in the From month (previous bar) */
  loadModels(): void {
    this.chartLoading.model = true; this.chartFailed.model = false;
    const r = this.modelRange;
    this.modelPrevRange = this.wholeMonth(this.modelFromMonth);
    forkJoin({
      cur: this.sales.byModel(this.modelSource, r.from, r.to, 8)
        .pipe(catchError(() => { this.chartFailed.model = true; return of([] as ModelSales[]); })),
      prev: this.sales.byModel(this.modelSource, this.modelPrevRange.from, this.modelPrevRange.to, 200)
        .pipe(catchError(() => of([] as ModelSales[])))
    }).subscribe(({ cur, prev }) => {
      this.models = cur || [];
      const byName = new Map((prev || []).map(p => [(p.model || '').trim().toUpperCase(), p.units]));
      this.modelsPrev = this.models.map(m => byName.get((m.model || '').trim().toUpperCase()) ?? 0);
      this.chartLoading.model = false;
      this.later(() => this.renderModels());
    });
  }

  /** 24.12.2026 Top Model Sale: top 10 models by units in the dashboard dates */
  loadTopModels(): void {
    this.chartLoading.topModel = true; this.chartFailed.topModel = false;
    this.sales.byModel(this.topModelSource, this.from, this.to, 10)
      .pipe(catchError(() => { this.chartFailed.topModel = true; return of([] as ModelSales[]); }))
      .subscribe(r => { this.topModels = r || []; this.chartLoading.topModel = false; this.later(() => this.renderTopModels()); });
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
  get monthRange(): DateRange {
    const dateRange = getDefaultDateRange();
    return { from: dateRange.fromDate, to: dateRange.toDate };
  }
  get monthLabel(): string { return new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
  get monthUnits(): number | null { return this.monthSale ? this.monthSale.grandTotal?.totalUnitsSold ?? 0 : null; }
  get monthValue(): number | null { return this.monthSale ? this.monthSale.grandTotal?.totalFinalAmount ?? 0 : null; }

  /** 24.12.2026 current financial-year quarter: 1st day of the quarter - today */
  get quarterRange(): DateRange { return periodRange('qtd'); }
  get quarterLabel(): string {
    const now = new Date(), m = now.getMonth();
    const q = m >= 3 ? Math.floor((m - 3) / 3) + 1 : 4;
    const fy = m >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    const names = ['Apr–Jun', 'Jul–Sep', 'Oct–Dec', 'Jan–Mar'];
    return `Q${q} ${this.fyLabel(fy)} (${names[q - 1]})`;
  }
  get quarterUnits(): number | null { return this.quarterSale ? this.quarterSale.grandTotal?.totalUnitsSold ?? 0 : null; }
  get quarterValue(): number | null { return this.quarterSale ? this.quarterSale.grandTotal?.totalFinalAmount ?? 0 : null; }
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
  openQuarterSold(): void { const q = this.quarterRange; this.goTo(this.links.totalSale, { fromDate: q.from, toDate: q.to }); }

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
    this.zone.runOutsideAngular(() => { this.renderTrend(); this.renderModels(); this.renderTopModels(); this.renderType(); });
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
  /** 24.12.2026 Secondary Sales only: extra "Data" tab after Mix = the Original figures as a table */
  readonly salesViews: { key: TrendView; label: string; icon: string }[] = [
    ...this.trendViews, { key: 'data', label: 'Data', icon: 'ri-table-line' }
  ];
  trendView: TrendView = 'original';
  setTrendView(v: TrendView): void { this.trendView = v; this.later(() => this.renderTrend()); }

  /** 24.12.2026 Data tab rows: month, previous FY, current FY, change, change % (months not reached yet are left blank) */
  get trendRows(): { i: number; month: string; prev: number; cur: number | null; diff: number | null; pct: number | null }[] {
    const m = this.monthly;
    if (!m) return [];
    const shown = this.fyMonthCount(m);
    return FY_MONTHS.map((month, i) => {
      const prev = m.previousMonths[i] || 0;
      const cur = i < shown ? (m.months[i] || 0) : null;
      const diff = cur === null ? null : cur - prev;
      const pct = cur === null || !prev ? null : Math.round(((cur - prev) / prev) * 1000) / 10;
      return { i, month, prev, cur, diff, pct };
    });
  }
  get trendTotals(): { prev: number; cur: number; diff: number; pct: number | null } {
    const rows = this.trendRows;
    const prev = rows.reduce((a, r) => a + r.prev, 0);
    const cur = rows.reduce((a, r) => a + (r.cur ?? 0), 0);
    return { prev, cur, diff: cur - prev, pct: prev ? Math.round(((cur - prev) / prev) * 1000) / 10 : null };
  }
  /** 24.12.2026 Data tab: click a count to open that month's sale report (s = 0 previous FY, 1 current FY) */
  openTrendMonth(s: number, i: number): void {
    const m = this.monthly;
    if (!m) return;
    const start = s === 0 ? m.previousYear : m.year;
    const y = i < 9 ? start : start + 1, mo = (i + 3) % 12;
    this.goTo(this.sourceLink(this.trendSource), { fromDate: isoDate(new Date(y, mo, 1)), toDate: isoDate(new Date(y, mo + 1, 0)) });
  }

  /** months shown: all 12, or up to this month when it is the running financial year (Apr = 1) */
  private fyMonthCount(m: MonthlySales | null): number {
    if (!m) return 12;
    const now = new Date();
    const curFy = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return m.year === curFy ? ((now.getMonth() - 3 + 12) % 12) + 1 : 12;
  }
  /** per month, both years together */
  private combinedOf(m: MonthlySales): number[] {
    return FY_MONTHS.map((_, i) => (m.previousMonths[i] || 0) + (m.months[i] || 0));
  }
  get trendStats(): YearStats | null { return this.hasTrend ? this.statsOf(this.monthly) : null; }

  /** TOTAL / AVG / PEAK / <month> vs <month> / MIX for a previous-vs-current FY series */
  private statsOf(m: MonthlySales | null): YearStats | null {
    if (!m) return null;
    const c = this.combinedOf(m);
    const total = c.reduce((a, b) => a + b, 0);
    if (!total) return null;
    let peakI = 0;
    c.forEach((v, i) => { if (v > c[peakI]) peakI = i; });
    const li = this.fyMonthCount(m) - 1;
    const lastChange = li > 0 && c[li - 1] > 0 ? Math.round(((c[li] - c[li - 1]) / c[li - 1]) * 1000) / 10 : null;
    const prevT = m.previousMonths.reduce((a, b) => a + (b || 0), 0);
    const prevPct = Math.round((prevT / total) * 100);
    return {
      total, avg: Math.round(total / 12), peakMonth: FY_MONTHS[peakI], peak: c[peakI],
      lastLabel: li > 0 ? `${FY_MONTHS[li]} vs ${FY_MONTHS[li - 1]}` : FY_MONTHS[li],
      lastChange, prevPct, curPct: 100 - prevPct
    };
  }

  private renderTrend(): void {
    if (!this.viewReady) return;
    const m = this.monthly;
    const el = this.trendChartEl?.nativeElement;
    if (!m || !this.hasTrend || this.trendView === 'data') { this.replace('trend', el, null); return; }
    const openMonth = (s: number, i: number) => {
      if (i < 0) return;
      const start = s === 0 ? m.previousYear : m.year;
      const y = i < 9 ? start : start + 1, mo = (i + 3) % 12;
      this.goTo(this.sourceLink(this.trendSource), { fromDate: isoDate(new Date(y, mo, 1)), toDate: isoDate(new Date(y, mo + 1, 0)) });
    };
    this.replace('trend', el, this.yearChart(m, this.trendView, 'units', 'Secondary Sales', openMonth));
  }

  /** Previous vs current financial year (Apr..Mar): Original / Trend / Cumulative / Change % / Mix */
  private yearChart(m: MonthlySales, view: TrendView, unitWord: string, yTitle: string, openMonth?: (s: number, i: number) => void,
                    style: 'sales' | 'video' = 'sales'): any {
    // sales: previous FY red, current FY green. video (19.12.2026 job comparison, as in the reference video):
    // previous blue, current orange, plain "Previous Year" / "Current Year" names, cumulative runs the whole year
    const video = style === 'video';
    const PREV = video ? '#3f3fc4' : '#dc2626', CUR = video ? '#e4572e' : '#16a34a', UP = '#16a34a', DOWN = '#c81e1e';
    const prevName = video ? 'Previous Year' : `Previous Year (${this.fyLabel(m.previousYear)})`;
    const curName = video ? 'Current Year' : `Current Year (${this.fyLabel(m.year)})`;
    const lakh = (v: number) => (Math.abs(v) >= 1e5 ? `${Math.round(v / 1e4) / 10} L` : this.short(v));
    // vertical grey band on the hovered month (Trend / Cumulative)
    const band = { show: true, width: 'barWidth', position: 'back', fill: { type: 'solid', color: '#e5e7eb' }, stroke: { width: 0 } };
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
    const units = (v: number) => `${this.num(v)} ${unitWord}`;
    let opt: any;

    switch (view) {
      case 'original':
        // 24.12.2026 two bars a month (previous FY, current FY) - Secondary Sales and Job Comparison
        {
          const n = this.fyMonthCount(m);
          opt = {
            chart: base('bar', openMonth),
            series: [{ name: prevName, data: m.previousMonths }, { name: curName, data: m.months.map((v, i) => (i < n ? v : null)) }],
            colors: [PREV, CUR],
            plotOptions: { bar: { columnWidth: '62%', borderRadius: 3, borderRadiusApplication: 'end' } },
            stroke: { show: true, width: 2, colors: ['transparent'] },
            dataLabels: { enabled: false },
            xaxis: xaxis(FY_MONTHS),
            yaxis: { ...yNum, title: { text: yTitle, style: { color: C.axis, fontWeight: 500 } } },
            grid, legend: { ...legend, position: 'bottom', markers: { size: 6, shape: 'square' } },
            tooltip: { shared: true, intersect: false, y: { formatter: units } }
          };
          break;
        }
      case 'trend':
        opt = {
          chart: base('line', openMonth),
          series: [{ name: prevName, data: m.previousMonths }, { name: curName, data: m.months }],
          colors: [PREV, CUR], stroke: { width: 2.5, curve: 'smooth' }, markers: { size: video ? 3 : 0, strokeWidth: 0, hover: { size: 6 } },
          xaxis: { ...xaxis(FY_MONTHS), crosshairs: band }, yaxis: yNum, grid, legend, dataLabels: { enabled: false },
          tooltip: { shared: true, intersect: false, y: { formatter: units } }
        };
        break;
      case 'cumulative': {
        const run = (a: number[]) => { let t = 0; return a.map(v => (t += v || 0)); };
        const n = this.fyMonthCount(m);
        const cur = video ? run(m.months) : run(m.months).map((v, i) => (i < n ? v : null));
        opt = {
          chart: base('area', openMonth),
          series: [{ name: `${prevName} (to date)`, data: run(m.previousMonths) }, { name: `${curName} (to date)`, data: cur }],
          colors: [PREV, CUR], stroke: { width: 2.5, curve: 'straight' },
          fill: { type: 'solid', opacity: [0.12, 0.12] }, markers: { size: 3.5, strokeWidth: 0, hover: { size: 6 } },
          xaxis: { ...xaxis(FY_MONTHS), crosshairs: band },
          yaxis: { ...yNum, labels: { style: { colors: C.axis }, formatter: (v: number) => lakh(v) } }, grid, legend, dataLabels: { enabled: false },
          tooltip: { shared: true, intersect: false, y: { formatter: units } }
        };
        break;
      }
      case 'change': {
        const c = this.combinedOf(m);
        const n = this.fyMonthCount(m);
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
          yaxis: { ...this.pctRange(data), labels: { style: { colors: C.axis }, formatter: (v: number) => `${Math.round(v)}%` } },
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
    return opt;
  }

  /** 3,25,000 -> 3.25 L (stats line totals) */
  lakhs(v: number | null | undefined): string {
    if (v === null || v === undefined) return '—';
    return Math.abs(v) >= 1e5 ? `${(v / 1e5).toFixed(2)} L` : this.num(v);
  }

  /** 24.12.2026 y-axis top with ~20% space above the tallest bar, rounded to a tidy number, so the value label fits */
  private headroom(vals: (number | null | undefined)[]): number | undefined {
    const peak = Math.max(0, ...vals.map(v => Number(v) || 0));
    if (!peak) return undefined;
    const raw = peak * 1.2;
    const step = Math.pow(10, Math.floor(Math.log10(raw)));
    const nice = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(f => f * step >= raw)! * step;
    return Math.ceil(nice);
  }

  /** 24.12.2026 Change % charts: space above / below the bars for their % labels */
  private pctRange(data: (number | null)[]): { min?: number; max?: number; forceNiceScale: boolean } {
    const vals = data.filter((v): v is number => v !== null && v !== undefined);
    if (!vals.length) return { forceNiceScale: true };
    const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
    const pad = Math.max(10, (hi - lo) * 0.2);
    return { forceNiceScale: false, max: hi > 0 ? Math.ceil((hi + pad) / 10) * 10 : 10, min: lo < 0 ? Math.floor((lo - pad) / 10) * 10 : 0 };
  }

  /** 1,200 -> 1.2K for axis labels */
  private short(v: number): string {
    const a = Math.abs(v);
    if (a >= 1e5) return `${Math.round(v / 1e3)}K`;
    if (a >= 1e3) return `${Math.round(v / 100) / 10}K`;
    return this.num(Math.round(v));
  }

  /** 24.12.2026 model names along the bottom (x axis), 2 upright bars per model: same dates last year (grey) vs this year
   *  (colour), count above each bar (no "0" labels), names wrapped on 2 short lines */
  private renderModels(): void {
    if (!this.viewReady) return;
    const rows = this.models;
    const cur = rows.map(x => x.units);
    const prev = this.modelsPrev.length === rows.length ? this.modelsPrev : rows.map(() => 0);
    const thisLbl = `Current (${fmtRange(this.modelRange.from, this.modelRange.to)})`;
    const prevLbl = `Previous (${fmtRange(this.modelPrevRange.from, this.modelPrevRange.to)})`;
    this.replace('model', this.modelChartEl?.nativeElement, !rows.length ? null : {
      chart: this.chartBase('bar', 430, () => this.goTo(this.sourceLink(this.modelSource), this.modelRangeParams)),
      series: [{ name: prevLbl, data: prev }, { name: thisLbl, data: cur }],
      colors: ['#94a3b8', PALETTE[0]],
      plotOptions: { bar: { horizontal: false, columnWidth: rows.length > 6 ? '72%' : '55%', borderRadius: 3, borderRadiusApplication: 'end',
                            dataLabels: { position: 'top' } } },
      dataLabels: { enabled: true, offsetY: -18,
                    style: { fontSize: '10px', fontWeight: 600, colors: ['#334155'] },
                    formatter: (v: number) => (v ? this.num(v) : '') },
      // 24.12.2026 names ran into each other: up to 4 models -> wrapped on 2 lines under the bars;
      // 5 or more -> slanted (-40°), cut at 16 characters with "…" - slanted names never overlap. Full name in the tooltip.
      xaxis: { categories: rows.length <= 4 ? rows.map(x => this.modelLines(x.model))
                                            : rows.map(x => (x.model || '').length > 16 ? x.model.slice(0, 15).trimEnd() + '…' : x.model),
               labels: { style: { colors: C.axis, fontSize: '11px' }, rotate: rows.length <= 4 ? 0 : -40, rotateAlways: rows.length > 4,
                         trim: false, hideOverlappingLabels: false, maxHeight: 110 },
               axisBorder: { color: C.grid }, axisTicks: { show: false } },
      yaxis: { min: 0, max: this.headroom([...cur, ...prev]), forceNiceScale: false, tickAmount: 5,
               labels: { style: { colors: C.axis }, formatter: (v: number) => this.short(v) },
               title: { text: 'Units Sold', style: { color: C.axis, fontWeight: 500 } } },
      grid: { borderColor: C.grid, strokeDashArray: 4 },
      legend: { show: true, position: 'top', horizontalAlign: 'center', fontSize: '12px' },
      tooltip: { shared: true, intersect: false,
                 x: { formatter: (_v: any, o: any) => rows[o?.dataPointIndex]?.model ?? '' },
                 y: { formatter: (v: number) => `${this.num(v)} units` } }
    });
  }

  /** 24.12.2026 Top Model Sale: vertical bars, model names on the x axis, units sold on the y axis */
  private renderTopModels(): void {
    if (!this.viewReady) return;
    const rows = this.topModels;
    // 24.12.2026 many models: counts written up the inside of each bar (no overlap); few models: count above the bar
    const many = rows.length > 5;
    const yMax = this.headroom(rows.map(x => x.units)) ?? 5;
    this.replace('topModel', this.topModelChartEl?.nativeElement, !rows.length ? null : {
      // 24.12.2026 taller, so its x axis lines up with the Secondary Sales chart next to it
      chart: this.chartBase('bar', 320, () => this.goTo(this.sourceLink(this.topModelSource), this.rangeParams)),
      series: [{ name: 'Units Sold', data: rows.map(x => x.units) }],
      colors: PALETTE,
      plotOptions: { bar: { distributed: true, columnWidth: many ? '70%' : (rows.length <= 2 ? '28%' : '45%'), borderRadius: 4,
                            borderRadiusApplication: 'end',
                            dataLabels: many ? { position: 'center', orientation: 'vertical' } : { position: 'top' } } },
      dataLabels: many
        ? { enabled: true, style: { fontSize: '11px', fontWeight: 700, colors: ['#fff'] }, formatter: (v: number) => this.num(v) }
        : { enabled: true, offsetY: -20, style: { fontSize: '12px', fontWeight: 700, colors: ['#334155'] }, formatter: (v: number) => this.num(v) },
      xaxis: { categories: rows.map(x => x.model),
               labels: { style: { colors: C.axis, fontSize: '11px' }, rotate: -45, rotateAlways: many, hideOverlappingLabels: false, trim: true, maxHeight: 90 },
               axisBorder: { color: C.grid }, axisTicks: { show: false } },
      yaxis: { min: 0, max: yMax, forceNiceScale: false, tickAmount: Math.min(5, Math.max(1, Math.round(yMax))),
               labels: { style: { colors: C.axis }, formatter: (v: number) => this.short(v) },
               title: { text: 'Units Sold', style: { color: C.axis, fontWeight: 500 } } },
      grid: { borderColor: C.grid, strokeDashArray: 4 },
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
