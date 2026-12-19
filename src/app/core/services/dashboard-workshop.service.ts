// src\app\core\services\dashboard-workshop.service.ts
// 19.12.2026 job-card figures for the Workshop dashboards (API: DashboardWorkshopController)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MonthlySales } from './dashboard-sales.service';

export type JobSource = 'all' | 'current' | 'historical';
export interface JobMonthly extends Omit<MonthlySales, 'source'> { source: JobSource; b2bError?: string | null; }

export interface JcCounts { total: number; open: number; closed: number; mtPending: number; }

export interface WorkshopSummary {
  fromDate: string;
  toDate: string;
  /** historical job cards (Zero Hours Job Data) in the range */
  historical: number;
  /** historical split (Job Category containing "B2B" = B2B, rest = B2C) */
  historicalB2b: number;
  historicalB2c: number;
  /** B2C job cards (/job-card) */
  b2c: JcCounts;
  /** B2B job cards (/b2bjobcards); null when the JobCardScanner database is not reachable */
  b2b: JcCounts | null;
  b2bError?: string | null;
  /** this calendar month, whatever the range */
  currentMonth: { b2c: number; b2b: number | null };
  total: number;
  open: number;
  closed: number;
  /** job cards with a Material Transfer and no repair bill yet */
  mtPending: number;
}

@Injectable({ providedIn: 'root' })
export class DashboardWorkshopService {
  private readonly base = `${environment.apiUrl}/dashboard-workshop`;
  constructor(private http: HttpClient) {}

  summary(fromDate: string, toDate: string, dealerCode?: string): Observable<WorkshopSummary> {
    let p = new HttpParams().set('fromDate', fromDate).set('toDate', toDate);
    if (dealerCode) p = p.set('dealerCode', dealerCode);
    return this.http.get<WorkshopSummary>(`${this.base}/summary`, { params: p });
  }

  /** job cards per month of financial year fy (Apr..Mar) and the FY before; source all = historical + B2C + B2B */
  monthly(fy: number, source: JobSource, dealerCode?: string): Observable<JobMonthly> {
    let p = new HttpParams().set('fy', String(fy)).set('source', source);
    if (dealerCode) p = p.set('dealerCode', dealerCode);
    return this.http.get<JobMonthly>(`${this.base}/monthly`, { params: p });
  }
}
