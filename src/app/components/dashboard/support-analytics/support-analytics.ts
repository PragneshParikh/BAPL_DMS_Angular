// src\app\components\dashboard\support-analytics\support-analytics.ts
// 24.12.2026 Support overview (Overview page when the Support tab is selected in the top bar).
// Tickets from GET supporttickets (SupportTicketService.getTickets) for the selected dates; every figure is counted
// from those tickets - nothing is hard-coded. A ticket row / chart opens the Support Tickets page.
import { AfterViewInit, Component, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { SupportTicketService } from '../../support-tickets/support-ticket.service';
import { SupportTicket } from '../../support-tickets/support-ticket.model';
import { DashboardBase, buildBuckets, toIsoDay, groupSum, pct, hBarChart, trendChart, donutChart, COLORS } from '../dashboard-kit';
import { DashboardFilter } from '../dashboard-filter';

/** statuses that mean the ticket is finished (same list the Support Tickets page uses) */
const DONE = ['Resolved', 'Completed', 'Rejected', 'Closed'];
/** open longer than this (days) = over TAT (same rule as the Support Tickets page) */
const TAT_DAYS = 3;
/** tickets read for the overview */
const MAX_TICKETS = 1000;

@Component({
  selector: 'app-support-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DashboardFilter],
  templateUrl: './support-analytics.html'
})
export class SupportAnalytics extends DashboardBase implements OnInit, AfterViewInit {
  @ViewChild('trend') trendEl?: ElementRef<HTMLDivElement>;
  @ViewChild('byStatus') statusEl?: ElementRef<HTMLDivElement>;
  @ViewChild('byCategory') categoryEl?: ElementRef<HTMLDivElement>;
  @ViewChild('byTeam') teamEl?: ElementRef<HTMLDivElement>;

  readonly ticketsLink = '/support/tickets';
  loading = false;
  failed = false;
  tickets: SupportTicket[] = [];
  totalCount = 0;
  search = '';
  private viewReady = false;

  constructor(private api: SupportTicketService, zone: NgZone, router: Router) { super(zone, router); }

  ngOnInit(): void { this.load(); }
  ngAfterViewInit(): void { this.viewReady = true; this.render(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.api.getTickets(1, MAX_TICKETS, { fromDate: this.from, toDate: this.to })
      .pipe(catchError(() => { this.failed = true; return of(null); }))
      .subscribe(res => {
        this.tickets = res?.items ?? [];
        this.totalCount = res?.totalCount ?? this.tickets.length;
        this.loading = false;
        this.lastUpdated = new Date();
        setTimeout(() => this.render());
      });
  }
  lastUpdated: Date | null = null;

  /** the API has more tickets than were read */
  get partial(): boolean { return this.totalCount > this.tickets.length; }

  // ---------------------------------------------------------------- KPIs
  isDone(t: SupportTicket): boolean { return DONE.includes(t.status); }
  ageDays(t: SupportTicket): number {
    const start = new Date(t.createdAt).getTime();
    const end = this.isDone(t) ? new Date(t.updatedAt).getTime() : Date.now();
    return Math.max(0, Math.floor((end - start) / 86400000));
  }
  get openTickets(): SupportTicket[] { return this.tickets.filter(t => !this.isDone(t)); }
  get doneTickets(): SupportTicket[] { return this.tickets.filter(t => this.isDone(t)); }
  get overTat(): number { return this.openTickets.filter(t => this.ageDays(t) > TAT_DAYS).length; }
  get highOpen(): number { return this.openTickets.filter(t => t.priority === 'High').length; }
  get unassigned(): number { return this.openTickets.filter(t => !t.assignedUser).length; }
  get unread(): number { return this.tickets.filter(t => t.hasUnreadUpdates).length; }
  get resolvedPct(): number { return pct(this.doneTickets.length, this.tickets.length); }
  /** average days from created to last update, for finished tickets */
  get avgCloseDays(): number | null {
    const d = this.doneTickets;
    return d.length ? Math.round((d.reduce((a, t) => a + this.ageDays(t), 0) / d.length) * 10) / 10 : null;
  }
  readonly tatDays = TAT_DAYS;

  // ---------------------------------------------------------------- table: open tickets, oldest first
  get openList(): SupportTicket[] {
    const q = this.search.trim().toLowerCase();
    return this.openTickets
      .filter(t => !q || [t.ticketNumber, t.dealerName, t.dealerCode, t.category, t.subcategory, t.teamName, t.status, t.assignedUser?.displayName]
        .some(v => (v ?? '').toString().toLowerCase().includes(q)))
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''))
      .slice(0, 15);
  }
  day(v: string | null | undefined): string { const d = toIsoDay(v ?? null); return d ? d.split('-').reverse().join('.') : '—'; }
  priorityClass(p: string): string { return p === 'High' ? 'bg-danger' : p === 'Medium' ? 'bg-warning text-dark' : 'bg-secondary'; }
  openTicket(t?: SupportTicket): void { this.go(this.ticketsLink, t ? { ticketId: t.id } : undefined as any); }

  // ---------------------------------------------------------------- charts
  private render(): void {
    if (!this.viewReady) return;
    this.resetCharts();
    if (!this.tickets.length) return;
    const click = () => this.openTicket();

    // tickets raised vs finished per day / month
    const b = buildBuckets(this.from, this.to);
    const idx = new Map(b.keys.map((k, i) => [k, i]));
    const raised = new Array(b.keys.length).fill(0);
    const done = new Array(b.keys.length).fill(0);
    const slot = (d: string | null) => d ? idx.get(b.monthly ? d.slice(0, 7) : d) : undefined;
    for (const t of this.tickets) {
      const i = slot(toIsoDay(t.createdAt)); if (i !== undefined) raised[i]++;
      if (this.isDone(t)) { const j = slot(toIsoDay(t.updatedAt)); if (j !== undefined) done[j]++; }
    }
    this.draw(this.trendEl?.nativeElement, trendChart(b.labels,
      { name: 'Tickets Raised', data: raised }, { name: 'Tickets Finished', data: done }, { height: 300, onClick: click }));

    const st = groupSum(this.tickets, t => t.status, () => 1, 8);
    this.draw(this.statusEl?.nativeElement, donutChart(st.map(s => s.label), st.map(s => s.value),
      { centreLabel: 'Tickets', height: 300, onClick: click }));

    const cat = groupSum(this.tickets, t => t.subcategory ? `${t.category} › ${t.subcategory}` : t.category, () => 1, 8);
    this.draw(this.categoryEl?.nativeElement, hBarChart(cat.map(c => c.label), cat.map(c => c.value),
      { name: 'Tickets', unit: 'tickets', height: 300, color: COLORS.indigo, onClick: click }));

    const team = groupSum(this.openTickets, t => t.teamName || 'Not assigned', () => 1, 8);
    this.draw(this.teamEl?.nativeElement, hBarChart(team.map(c => c.label), team.map(c => c.value),
      { name: 'Open tickets', unit: 'tickets', height: 300, color: COLORS.amber, onClick: click }), team.length > 0);
  }
}
