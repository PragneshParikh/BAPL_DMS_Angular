// src\app\shared\dashboard-drill.ts
// 19.12.2026 dashboard drill-down: a KPI card opens a list page with ?fromDate=yyyy-MM-dd&toDate=yyyy-MM-dd
// (the dashboard's date range) and, where the count is a subset, &status=open|closed|mtPending.
// List pages read it once, as a field initializer:   readonly drill = readDashboardDrill();
import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export type DrillStatus = 'open' | 'closed' | 'mtPending';

export interface DashboardDrill {
  /** yyyy-MM-dd, or null when the page was not opened from a dashboard */
  from: string | null;
  to: string | null;
  status: DrillStatus | null;
  /** any other query parameter */
  param(name: string): string | null;
}

export function readDashboardDrill(): DashboardDrill {
  const q = inject(ActivatedRoute).snapshot.queryParamMap;
  const day = (k: string) => { const v = q.get(k); return v && ISO_DAY.test(v) ? v : null; };
  const s = (q.get('status') || '').trim().toLowerCase();
  const status: DrillStatus | null = s === 'open' ? 'open' : s === 'closed' ? 'closed' : s === 'mtpending' ? 'mtPending' : null;
  return { from: day('fromDate'), to: day('toDate'), status, param: (name: string) => q.get(name) };
}

export function drillStatusLabel(s: DrillStatus | null): string {
  switch (s) {
    case 'open': return 'Open job cards';
    case 'closed': return 'Closed job cards';
    case 'mtPending': return 'Material Transfer done, Repair Bill pending';
    default: return '';
  }
}

/** DD.MM.YYYY */
export function drillDay(v: string | null): string { return v ? v.split('-').reverse().join('.') : ''; }
