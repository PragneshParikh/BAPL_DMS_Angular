// src\app\core\services\dashboard-jobcard.service.ts
// 19.12.2026 data for the separate B2C / B2B Job Card dashboards (API: DashboardJobCardController)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type JcDashType = 'b2c' | 'b2b';
export interface JcLabelValue { label: string; count: number; value: number; }
/** 24.12.2026 complaints of one Job Type > Service Head > Service Type > Service Location combination */
export interface JcComplaintCombo { jobType: string; serviceHead: string; serviceType: string; location: string; count: number; }
export interface JcDayRow { date: string; opened: number; closed: number; mt: number; rbBills: number; rbValue: number; cbBills: number; cbValue: number; }
export interface JcBillRow {
  billNo: string; date: string | null; party: string | null; jobCard: string | null;
  billType: string | null; status: string | null; amount: number; dealerCode: string | null;
}

export interface JcDashboard {
  type: JcDashType;
  fromDate: string;
  toDate: string;
  jobCards: number;
  open: number;
  closed: number;
  /** job cards with a Material Transfer and no Repair Bill yet */
  mtPending: number;
  mtDocs: number;
  mtJobCards: number;
  mtValue: number;
  rbBills: number;
  rbBilled: number;
  rbValue: number;
  rbTaxable: number;
  partsValue: number;
  labourValue: number;
  /** 24.12.2026 repair bills still at proforma and the status text the repair bill list filters on */
  rbProforma: number;
  rbProformaValue: number;
  proformaStatus: string;
  /** B2B: proforma bills made in the DMS repair bill screen (open /repair-bill-list) */
  proformaInDms?: boolean;
  /** 24.12.2026 counter bills (/counter-bill), same dealers and dates */
  cbBills: number;
  cbValue: number;
  /** 24.12.2026 complaints on the period's job cards */
  complaints: number;
  complaintsByJobType: JcLabelValue[];
  complaintsByServiceHead: JcLabelValue[];
  complaintsByServiceType: JcLabelValue[];
  complaintsByLocation: JcLabelValue[];
  complaintCombos?: JcComplaintCombo[];
  /** 24.12.2026 job cards created in the period by Service Head (count = job cards, value = closed ones) */
  jobCardsByServiceHead?: JcLabelValue[];
  /** 24.12.2026 B2C only */
  jobCardsByServiceType?: JcLabelValue[];
  /** 24.12.2026 B2B Proforma split (job cards): JobCardScanner bills / DMS bills */
  rbProformaJcs?: number;
  rbProformaDms?: number;
  mtByIssueType: JcLabelValue[];
  rbByBillType: JcLabelValue[];
  rbByStatus: JcLabelValue[];
  /** B2C: job cards by Service Head; B2B: repair bills by customer */
  topGroups: JcLabelValue[];
  topGroupsTitle: string;
  /** one row per day (yyyy-MM-dd), or per month (yyyy-MM) for ranges over ~3 months */
  daily: JcDayRow[];
  recentBills: JcBillRow[];
}

@Injectable({ providedIn: 'root' })
export class DashboardJobCardService {
  private readonly base = `${environment.apiUrl}/dashboard-jobcard`;
  constructor(private http: HttpClient) {}

  /** 19.12.2026 ids of the B2C job cards behind a dashboard count (status open | closed | mtPending; empty = all) */
  b2cIds(fromDate: string, toDate: string, status?: string | null, serviceType?: string | null): Observable<{ ids: number[] }> {
    let p = new HttpParams().set('fromDate', fromDate).set('toDate', toDate);
    if (status) p = p.set('status', status);
    if (serviceType) p = p.set('serviceType', serviceType);   // 24.12.2026
    return this.http.get<{ ids: number[] }>(`${this.base}/b2c-ids`, { params: p });
  }

  get(type: JcDashType, fromDate: string, toDate: string, dealerCode?: string): Observable<JcDashboard> {
    let p = new HttpParams().set('fromDate', fromDate).set('toDate', toDate);
    if (dealerCode) p = p.set('dealerCode', dealerCode);
    return this.http.get<JcDashboard>(`${this.base}/${type}`, { params: p });
  }
}
