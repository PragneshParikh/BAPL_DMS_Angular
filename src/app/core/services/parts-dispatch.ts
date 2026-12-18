import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PartsDispatchReportFilter {
  dealerCode?: string;
  fromDate?: string;
  toDate?: string;
  invoiceNo?: string;
  partNo?: string;
  status?: string;
  saleStatus?: string;
  source?: string;
  search?: string;
  pageIndex?: number;
  pageSize?: number;
}

export interface PartsDispatchReportRow {
  srNo: number;
  id: number;
  invoiceDate?: string | null;
  invoiceNo?: string | null;
  dealerCode?: string | null;
  dealerName?: string | null;
  dealerCity?: string | null;
  dealerState?: string | null;
  locCode?: string | null;
  locationName?: string | null;
  partNo?: string | null;
  itemName?: string | null;
  itemHsnCode?: string | null;
  itemQty: number;
  itemRate: number;
  itemMrp: number;
  amount: number;
  gstPercent: number;
  partyName?: string | null;
  poNumber?: string | null;
  isAccepted?: boolean | null;
  receiptDate?: string | null;
  prefixNo?: string | null;
  documentNo?: string | null;
  source: string;
  isSold: boolean;
  createdDate?: string | null;
}

export interface PartsDispatchReportResponse {
  data: PartsDispatchReportRow[];
  totalRecords: number;
  pageIndex: number;
  pageSize: number;
  totalAccepted: number;
  totalPending: number;
  totalSold: number;
  totalUnsold: number;
  totalDealers: number;
  totalInvoices: number;
  totalQty: number;
  totalAmount: number;
}

@Injectable({
  providedIn: 'root'
})
export class PartsDispatch {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/parts-dispatch-data`;

  getReport(filter: PartsDispatchReportFilter): Observable<PartsDispatchReportResponse> {
    return this.http.post<PartsDispatchReportResponse>(`${this.baseUrl}/report`, filter);
  }
}