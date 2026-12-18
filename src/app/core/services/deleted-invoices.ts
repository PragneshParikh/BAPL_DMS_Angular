import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DeletedInvoicesReportFilter {
  moduleType?: string;
  //deletedFrom?: string;
  dealerCode?: string;
  invoiceNo?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  pageIndex?: number;
  pageSize?: number;
}

export interface DeletedInvoicesReportRow {
  srNo: number;
  id: number;
  moduleType: string;
  deletedFrom: string;
  invoiceNo: string;
  invoiceDate?: string | null;
  dealerCode?: string | null;
  dealerName?: string | null;
  locCode?: string | null;
  itemCount: number;
  totalAmount?: number | null;
  rawDetailsJson?: string | null;
  deletedBy?: string | null;
  deletedDate: string;
}

export interface DeletedInvoicesReportResponse {
  data: DeletedInvoicesReportRow[];
  totalRecords: number;
  pageIndex: number;
  pageSize: number;
  totalInvoices: number;
  totalItems: number;
  totalAmount: number;
}

@Injectable({
  providedIn: 'root'
})
export class DeletedInvoices {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/deleted-invoices-report`;

  getReport(filter: DeletedInvoicesReportFilter): Observable<DeletedInvoicesReportResponse> {
    return this.http.post<DeletedInvoicesReportResponse>(`${this.baseUrl}/report`, filter);
  }
}