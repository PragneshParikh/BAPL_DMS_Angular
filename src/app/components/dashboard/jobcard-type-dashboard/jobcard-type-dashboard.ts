// src\app\components\dashboard\jobcard-type-dashboard\jobcard-type-dashboard.ts
// 19.12.2026 two separate dashboards under Dashboard > Job Card Dashboard:
//   /b2c-jobcard-dashboard  B2C job cards (/job-card) with their Material Transfers and Repair Bills (DMS database)
//   /b2b-jobcard-dashboard  B2B job cards (/b2bjobcards) with MaterialTransferDocs and RepairBillDocs (JobCardScanner database)
// One template; the two components only differ in type, title and the pages they open.
import { AfterViewInit, Component, Directive, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { DashboardBase, COLORS, PALETTE, barChart, donutChart, hBarChart, radialChart, trendChart, pct, bucketParams } from '../dashboard-kit';
import { DashboardFilter } from '../dashboard-filter';
import { DashboardJobCardService, JcBillRow, JcDashboard, JcDashType } from '../../../core/services/dashboard-jobcard.service';

interface JcLinks { jobCards: string; materialTransfer: string; repairBill: string; other: string; }
type JcStatus = 'open' | 'closed' | 'mtPending';

@Directive()
export abstract class JobCardTypeDashboardBase extends DashboardBase implements OnInit, AfterViewInit {
  @ViewChild('trend') trendEl?: ElementRef<HTMLDivElement>;
  @ViewChild('closure') closureEl?: ElementRef<HTMLDivElement>;
  @ViewChild('rbTrend') rbTrendEl?: ElementRef<HTMLDivElement>;
  @ViewChild('split') splitEl?: ElementRef<HTMLDivElement>;
  @ViewChild('mtIssue') mtIssueEl?: ElementRef<HTMLDivElement>;
  @ViewChild('rbType') rbTypeEl?: ElementRef<HTMLDivElement>;
  @ViewChild('groups') groupsEl?: ElementRef<HTMLDivElement>;

  abstract readonly type: JcDashType;
  abstract readonly title: string;
  abstract readonly otherTitle: string;
  abstract readonly jcLinks: JcLinks;

  loading = false;
  error = '';
  d: JcDashboard | null = null;
  private viewReady = false;
  private sub?: Subscription;

  protected constructor(private api: DashboardJobCardService, zone: NgZone, router: Router) {
    super(zone, router);
  }

  ngOnInit(): void { this.load(); }
  ngAfterViewInit(): void { this.viewReady = true; this.render(); }

  load(): void {
    this.sub?.unsubscribe();
    this.loading = true;
    this.error = '';
    this.sub = this.api.get(this.type, this.from, this.to).subscribe({
      next: r => { this.d = r; this.loading = false; setTimeout(() => this.render()); },
      error: e => {
        this.d = null;
        this.loading = false;
        this.error = e?.error?.message || 'Dashboard data could not be loaded. Click Refresh to retry.';
        setTimeout(() => this.render());
      }
    });
  }

  // ---------------------------------------------------------------- figures
  get closurePct(): number { return this.d ? pct(this.d.closed, this.d.jobCards) : 0; }
  get avgBill(): number { return this.d && this.d.rbBills > 0 ? this.d.rbValue / this.d.rbBills : 0; }
  get partsPct(): number { return this.d ? pct(this.d.partsValue, this.d.partsValue + this.d.labourValue) : 0; }
  get hasJobs(): boolean { return !!this.d && this.d.jobCards > 0; }
  get hasBills(): boolean { return !!this.d && this.d.rbBills > 0; }
  get hasMt(): boolean { return !!this.d && this.d.mtDocs > 0; }

  billDate(b: JcBillRow): string { return b.date ? b.date.split('-').reverse().join('.') : '—'; }
  statusClass(s: string | null): string {
    const v = (s ?? '').toLowerCase();
    if (v === 'billed') return 'bg-success-subtle text-success';
    if (v.includes('cancel')) return 'bg-danger-subtle text-danger';
    return 'bg-warning-subtle text-warning';
  }

  // 19.12.2026 every count opens its list with the dashboard dates; Open / Closed / MT pending show only those job cards
  openJobCards(status?: JcStatus): void { this.go(this.jcLinks.jobCards, status ? { ...this.rangeParams, status } : this.rangeParams); }
  openMt(): void { this.go(this.jcLinks.materialTransfer, this.rangeParams); }
  /** B2C: Material Transfer list; B2B: the B2B job cards themselves (MT done, no RB yet) */
  openMtPending(): void { this.go(this.type === 'b2b' ? this.jcLinks.jobCards : this.jcLinks.materialTransfer, { ...this.rangeParams, status: 'mtPending' }); }
  openRb(): void { this.go(this.jcLinks.repairBill, this.rangeParams); }

  // ---------------------------------------------------------------- charts
  private label(key: string): string {
    const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const [y, mo, dd] = key.split('-');
    return dd ? `${dd} ${m[Number(mo) - 1]}` : `${m[Number(mo) - 1]} ${y.slice(2)}`;
  }

  private render(): void {
    if (!this.viewReady) return;
    this.resetCharts();
    const d = this.d;
    if (!d) return;
    const labels = d.daily.map(x => this.label(x.date));
    const jobs = () => this.openJobCards();
    const mt = () => this.openMt();
    const rb = () => this.openRb();

    // 21.12.2026 a clicked day / month opens its list for just that day / month
    const day = (i: number) => bucketParams(d.daily[i]?.date, this.from, this.to);
    this.draw(this.trendEl?.nativeElement, trendChart(labels,
      { name: 'Job Cards Opened', data: d.daily.map(x => x.opened) },
      { name: this.type === 'b2c' ? 'Repair Bills Billed' : 'Job Cards Closed', data: d.daily.map(x => x.closed) },
      { height: 300, onClick: (s, i) => this.go(s === 1 && this.type === 'b2c' ? this.jcLinks.repairBill : this.jcLinks.jobCards, day(i)) }),
      this.hasJobs || this.hasBills);

    this.draw(this.closureEl?.nativeElement, radialChart(this.closurePct, 'Closed', { height: 280, color: COLORS.green, onClick: jobs }), this.hasJobs);

    this.draw(this.rbTrendEl?.nativeElement, trendChart(labels,
      { name: 'Repair Bill Value', data: d.daily.map(x => x.rbValue), money: true },
      { name: 'Repair Bills', data: d.daily.map(x => x.rbBills) },
      { height: 300, onClick: (_s, i) => this.go(this.jcLinks.repairBill, day(i)) }), this.hasBills);

    this.draw(this.splitEl?.nativeElement, donutChart(['Parts', 'Labour'], [d.partsValue, d.labourValue],
      { centreLabel: 'Bill Value', money: true, height: 280, colors: [COLORS.blue, COLORS.amber], onClick: rb }),
      d.partsValue + d.labourValue > 0);

    this.draw(this.mtIssueEl?.nativeElement, donutChart(d.mtByIssueType.map(x => x.label), d.mtByIssueType.map(x => x.value),
      { centreLabel: 'MT Value', money: true, height: 280, colors: PALETTE, onClick: mt }), d.mtByIssueType.length > 0);

    this.draw(this.rbTypeEl?.nativeElement, barChart(d.rbByBillType.map(x => x.label),
      [{ name: 'Bill Value', data: d.rbByBillType.map(x => x.value) }],
      { money: true, height: 280, distributed: true, rotate: false, onClick: rb }), d.rbByBillType.length > 0);

    const g = d.topGroups;
    const groupMoney = this.type === 'b2b';
    this.draw(this.groupsEl?.nativeElement, hBarChart(g.map(x => x.label), g.map(x => groupMoney ? x.value : x.count),
      { name: groupMoney ? 'Bill Value' : 'Job Cards', money: groupMoney, unit: groupMoney ? undefined : 'jobs', height: 280,
        color: COLORS.indigo, onClick: groupMoney ? rb : jobs }), g.length > 0);
  }
}

@Component({
  selector: 'app-b2c-jobcard-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, DashboardFilter],
  templateUrl: './jobcard-type-dashboard.html',
  styleUrl: './jobcard-type-dashboard.scss'
})
export class B2cJobCardDashboard extends JobCardTypeDashboardBase {
  readonly type: JcDashType = 'b2c';
  readonly title = 'B2C Job Card Dashboard';
  readonly otherTitle = 'B2B Dashboard';
  readonly jcLinks: JcLinks = { jobCards: '/job-card', materialTransfer: '/material-transfer', repairBill: '/repair-bill-list', other: '/b2b-jobcard-dashboard' };
  constructor(api: DashboardJobCardService, zone: NgZone, router: Router) { super(api, zone, router); }
}

@Component({
  selector: 'app-b2b-jobcard-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, DashboardFilter],
  templateUrl: './jobcard-type-dashboard.html',
  styleUrl: './jobcard-type-dashboard.scss'
})
export class B2bJobCardDashboard extends JobCardTypeDashboardBase {
  readonly type: JcDashType = 'b2b';
  readonly title = 'B2B Job Card Dashboard';
  readonly otherTitle = 'B2C Dashboard';
  // B2B Material Transfers and Repair Bills: read-only lists from the JobCardScanner database
  readonly jcLinks: JcLinks = { jobCards: '/b2bjobcards', materialTransfer: '/b2b-material-transfer', repairBill: '/b2b-repair-bill-list', other: '/b2c-jobcard-dashboard' };
  constructor(api: DashboardJobCardService, zone: NgZone, router: Router) { super(api, zone, router); }
}
