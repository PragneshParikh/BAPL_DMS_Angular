// src\app\components\dashboard\jobcard-type-dashboard\jobcard-type-dashboard.ts
// 19.12.2026 two separate dashboards under Dashboard > Job Card Dashboard:
//   /b2c-jobcard-dashboard  B2C job cards (/job-card) with their Material Transfers and Repair Bills (DMS database)
//   /b2b-jobcard-dashboard  B2B job cards (/b2bjobcards) with MaterialTransferDocs and RepairBillDocs (JobCardScanner database)
// One template; the two components only differ in type, title and the pages they open.
import { AfterViewInit, Component, Directive, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { DashboardBase, COLORS, PALETTE, barChart, donutChart, hBarChart, radialChart, trendChart, pct, bucketParams, inrShort } from '../dashboard-kit';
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
  @ViewChild('stype') stypeEl?: ElementRef<HTMLDivElement>;
  @ViewChild('rbStatus') rbStatusEl?: ElementRef<HTMLDivElement>;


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
  /** 24.12.2026 job cards of one Service Head (B2B) / Service Type (B2C) in the dashboard dates */
  openGroup(name: string): void {
    this.go(this.jcLinks.jobCards, { ...this.rangeParams, [this.type === 'b2c' ? 'serviceType' : 'serviceHead']: name });
  }
  /** 24.12.2026 "Others (N)" bar: a list of every name inside it with its count; click one to open its job cards */
  private openOthers(rest: { label: string; count: number }[]): void {
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    const items = rest.map((x, i) => `<button type="button" class="jcd-oth" data-i="${i}">
        <span>${esc(x.label)}</span><b>${this.num(x.count)}</b></button>`).join('');
    Swal.fire({
      title: `Others (${rest.length}) · ${this.num(rest.reduce((a, x) => a + x.count, 0))} jobs`,
      html: `<style>.jcd-oth-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 14px;text-align:left;max-height:60vh;overflow:auto}
               .jcd-oth{display:flex;justify-content:space-between;gap:8px;border:0;background:none;padding:5px 6px;border-radius:4px;font-size:13px;color:#405189;cursor:pointer;text-align:left}
               .jcd-oth:hover{background:#eef2ff} .jcd-oth span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}</style>
             <div class="small text-muted mb-2">Click a ${this.type === 'b2c' ? 'service type' : 'service head'} to open its job cards</div>
             <div class="jcd-oth-grid">${items}</div>`,
      width: 760, showConfirmButton: false, showCloseButton: true,
      didOpen: (popup) => popup.querySelectorAll<HTMLButtonElement>('.jcd-oth').forEach(b => b.addEventListener('click', () => {
        const row = rest[Number(b.dataset['i'])];
        Swal.close();
        if (row) this.zone.run(() => this.openGroup(row.label));
      }))
    });
  }
  openMt(): void { this.go(this.jcLinks.materialTransfer, this.rangeParams); }
  /** B2C: Material Transfer list; B2B: the B2B job cards themselves (MT done, no RB yet) */
  openMtPending(): void { this.go(this.type === 'b2b' ? this.jcLinks.jobCards : this.jcLinks.materialTransfer, { ...this.rangeParams, status: 'mtPending' }); }
  openRb(): void { this.go(this.jcLinks.repairBill, this.rangeParams); }
  /** 24.12.2026 Proforma card: repair bills still at proforma (B2C status "Performa created") */
  openProforma(): void {
    // B2B job cards' proforma bills made in the DMS repair bill screen are listed in /repair-bill-list
    // 24.12.2026 B2B: JobCardScanner proforma bills are in /b2b-repair-bill-list; go to the DMS list only when ALL are DMS bills
    const jcs = this.d?.rbProformaJcs ?? 0;
    const link = this.type === 'b2b' && this.d?.proformaInDms && jcs === 0 ? '/repair-bill-list' : this.jcLinks.repairBill;
    this.go(link, { ...this.rangeParams, status: this.d?.proformaStatus || 'Performa created' });
  }
  /** 24.12.2026 B2B: where the Proforma count comes from, when both kinds of bills exist */
  get proformaSplit(): string {
    const j = this.d?.rbProformaJcs ?? 0, m = this.d?.rbProformaDms ?? 0;
    return this.type === 'b2b' && j > 0 && m > 0 ? ` (B2B bills ${this.num(j)} · DMS bills ${this.num(m)})` : '';
  }
  /** 24.12.2026 counter bills of the same dates */
  openCounterBill(params: Record<string, string> = this.rangeParams): void { this.go('/counter-bill', params); }

  /** 24.12.2026 Job Card Complaints: one row per Job Type > Service Head > Service Type > Service Location
   *  combination (these depend on each other on the job card), with its complaint count */
  get complaintCombos() { return this.d?.complaintCombos ?? []; }
  get complaintMax(): number { return Math.max(1, ...this.complaintCombos.map(c => c.count)); }

  /** 24.12.2026 Job Cards by Service Head (replaces the Job Card Complaints table) */
  // 24.12.2026 B2C shows job cards by Service Type; B2B keeps Service Head
  get serviceTypes() { return (this.type === 'b2c' ? this.d?.jobCardsByServiceType : this.d?.jobCardsByServiceHead) ?? []; }
  get serviceTypeTitle(): string { return this.type === 'b2c' ? 'Service Type' : 'Service Head'; }
  get serviceTypeTotal(): number { return this.serviceTypes.reduce((a, x) => a + x.count, 0); }


  // ---------------------------------------------------------------- charts
  /** 24.12.2026 count on each vertical bar: above it, or inside it (vertical, white) when there are many bars */
  private withCounts(opt: any, inside: boolean, data: number[]): void {
    const top = Math.max(1, ...data);
    opt.plotOptions.bar.dataLabels = inside ? { position: 'center', orientation: 'vertical' } : { position: 'top' };
    opt.dataLabels = inside
      ? { enabled: true, style: { fontSize: '11px', fontWeight: 700, colors: ['#fff'] }, formatter: (v: number) => (v >= top * 0.15 ? this.num(v) : '') }
      : { enabled: true, offsetY: -20, style: { fontSize: '12px', fontWeight: 700, colors: ['#334155'] }, formatter: (v: number) => (v ? this.num(v) : '') };
    // room for the count above the tallest bar, on a round axis (e.g. 10,000 not 9,051)
    if (!inside) opt.yaxis = { ...opt.yaxis, forceNiceScale: false, max: this.niceMax(top * 1.15), tickAmount: 5 };
  }

  /** chart category on short lines (ApexCharts draws an array as stacked lines); the last line gets "…" if cut */
  private wrap(text: string, width: number, maxLines: number): string[] {
    const words = (text || '').replace(/\s+/g, ' ').trim().split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (!cur) cur = w;
      else if ((cur + ' ' + w).length <= width) cur += ' ' + w;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    const out = lines.slice(0, maxLines).map(l => (l.length > width + 2 ? l.slice(0, width) + '…' : l));
    if (lines.length > maxLines) out[maxLines - 1] = out[maxLines - 1].replace(/…?$/, '…');
    return out;
  }

  /** round axis top: 1 / 2 / 2.5 / 5 x 10^n */
  private niceMax(v: number): number {
    const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v))));
    for (const f of [1, 2, 2.5, 5, 10]) if (f * p >= v) return f * p;
    return 10 * p;
  }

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

    // 24.12.2026 Repair Bill Value & Counter Bill: a clicked day opens that list for the day
    this.draw(this.rbTrendEl?.nativeElement, trendChart(labels,
      { name: 'Repair Bill Value', data: d.daily.map(x => x.rbValue), money: true },
      { name: 'Counter Bill Value', data: d.daily.map(x => x.cbValue ?? 0), money: true },
      { height: 300, onClick: (s, i) => s === 1 ? this.openCounterBill(day(i)) : this.go(this.jcLinks.repairBill, day(i)) }),
      this.hasBills || (d.cbBills ?? 0) > 0);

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
    // 24.12.2026 value written at the end of each bar (short ₹), axis gets headroom so it is never cut,
    //   names on one line ("…" past 24 characters), full name in the tooltip
    const gData = g.map(x => groupMoney ? x.value : x.count);
    const gOpt = hBarChart(g.map(x => x.label.length > 24 ? x.label.slice(0, 23).trimEnd() + '…' : x.label), gData,
      { name: groupMoney ? 'Bill Value' : 'Job Cards', money: groupMoney, unit: groupMoney ? undefined : 'jobs', height: 280,
        color: COLORS.indigo, onClick: groupMoney ? rb : jobs });
    gOpt.plotOptions.bar.dataLabels = { position: 'top' };
    gOpt.dataLabels = { enabled: true, offsetX: 30, textAnchor: 'start',
                        style: { fontSize: '11px', fontWeight: 700, colors: ['#334155'] },
                        formatter: (v: number) => groupMoney ? inrShort(v) : this.num(v) };
    gOpt.xaxis = { ...gOpt.xaxis, min: 0, max: Math.max(1, ...gData) * 1.3 };
    gOpt.yaxis = { labels: { style: { colors: '#64748b', fontSize: '11px' }, maxWidth: 150 } };
    gOpt.tooltip = { x: { formatter: (_v: any, o: any) => g[o?.dataPointIndex]?.label ?? '' },
                     y: { formatter: (v: number) => groupMoney ? this.inr(v) : `${this.num(v)} jobs` } };
    this.draw(this.groupsEl?.nativeElement, gOpt, g.length > 0);

    // 24.12.2026 Job Cards by Service Head — VERTICAL bars, count on each bar
    //   (few types: count above the bar; many types: count written up the inside of the bar, so labels never overlap)
    // 24.12.2026 44 heads made hair-thin bars and unreadable labels: top 12 heads + "Others" (the rest added up),
    // names wrapped on 2-3 short lines under each bar (no slanted overlap), full name in the tooltip
    const all = this.serviceTypes;
    const TOP = 12;
    const st = all.length > TOP + 1
      ? [...all.slice(0, TOP), { label: `Others (${all.length - TOP})`, count: all.slice(TOP).reduce((a, x) => a + x.count, 0), value: 0 }]
      : all;
    // 24.12.2026 names overlapped under vertical bars: now HORIZONTAL bars — each service head on its own row
    //   on the left (one line, never overlaps, cut with "…" past 28 characters, full name in the tooltip),
    //   count at the end of each bar; the chart grows with the number of rows
    const short = (s: string) => (s.length > 28 ? s.slice(0, 27).trimEnd() + '…' : s);
    const stCounts = st.map(x => x.count);
    const stOpt = hBarChart(st.map(x => short(x.label)), stCounts,
      { name: 'Job Cards', unit: 'jobs', distributed: true, height: Math.max(260, st.length * 30 + 60),
        // 24.12.2026 a bar opens the job cards of that name; "Others" opens the list of names inside it
        onClick: (_s, i) => {
          if (i < 0 || !st[i]) return;
          if (rest.length && i === st.length - 1) this.zone.run(() => this.openOthers(rest)); else this.openGroup(st[i].label);
        } });
    stOpt.plotOptions.bar.barHeight = '68%';
    stOpt.plotOptions.bar.dataLabels = { position: 'top' };
    stOpt.dataLabels = { enabled: true, offsetX: 26, textAnchor: 'start',
                         style: { fontSize: '11px', fontWeight: 700, colors: ['#334155'] }, formatter: (v: number) => this.num(v) };
    // 24.12.2026 min 0: with only max set the axis started at a negative number (-1,781)
    stOpt.xaxis = { ...stOpt.xaxis, min: 0, max: Math.ceil(Math.max(1, ...stCounts) * 1.15) };
    stOpt.yaxis = { labels: { style: { colors: '#64748b', fontSize: '11px' }, maxWidth: 190, align: 'left' } };
    stOpt.grid = { ...stOpt.grid, padding: { ...(stOpt.grid?.padding ?? {}), right: 30 } };
    // 24.12.2026 hovering "Others (N)" lists every name inside it with its count (2 columns); other bars: full name + count
    const rest = all.length > TOP + 1 ? all.slice(TOP) : [];
    const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
    stOpt.tooltip = {
      custom: ({ dataPointIndex }: any) => {
        const row = st[dataPointIndex];
        if (!row) return '';
        const head = `<div style="padding:6px 10px;font-weight:700;border-bottom:1px solid #e2e8f0">${esc(row.label)} · ${this.num(row.count)} jobs</div>`;
        if (!rest.length || dataPointIndex !== st.length - 1) return head;
        const items = rest.map(x => `<div style="display:flex;justify-content:space-between;gap:10px;white-space:nowrap">
            <span style="overflow:hidden;text-overflow:ellipsis;max-width:190px">${esc(x.label)}</span><b>${this.num(x.count)}</b></div>`).join('');
        return head + `<div style="padding:6px 10px;display:grid;grid-template-columns:repeat(2,minmax(150px,1fr));column-gap:18px;row-gap:2px;font-size:11px;max-width:520px">${items}</div>`;
      }
    };
    this.draw(this.stypeEl?.nativeElement, stOpt, st.length > 0);

    // 24.12.2026 Repair Bill Status as a bar graph (bills per status; value in the tooltip and the list below)
    const rs = d.rbByStatus ?? [];
    const rsOpt = barChart(rs.map(x => x.label), [{ name: 'Repair Bills', data: rs.map(x => x.count) }],
      { unit: 'bills', height: 300, distributed: true, rotate: false, onClick: rb });
    this.withCounts(rsOpt, false, rs.map(x => x.count));
    rsOpt.tooltip = { y: { formatter: (v: number, o: any) => `${this.num(v)} bills · ${this.inr(rs[o?.dataPointIndex]?.value ?? 0)}` } };
    this.draw(this.rbStatusEl?.nativeElement, rsOpt, rs.length > 0);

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
