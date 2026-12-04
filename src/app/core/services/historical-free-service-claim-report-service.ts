import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FreeServiceClaimReportRow {
  id: number;
  companyName?: string;
  dealerCode?: string;
  claimNo?: string;
  claimDate?: string;
  invoiceNo?: string;
  invoiceDate?: string;
  supplierName?: string;
  location?: string;
  locCode?: string;
  jobNo?: number;
  jobDate?: string;
  partyName?: string;
  mobile?: number;
  regNo?: string;
  chassisNumber?: string;
  motorNo?: string;
  kms?: number;
  copnNo?: string;
  model?: string;
  jobHead?: string;
  jobType?: string;
  supervisor?: string;
  technician?: string;
  saleDate?: string;
  dayAfterSaleDate?: number;
  claimRate?: number;
  gstPercent?: number;
  gstAmount?: number;
  remarks?: string;
}

@Injectable({
  providedIn: 'root'
})
export class FreeServiceClaimReportService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/FreeServiceClaimReport`;

  getList(paramsObj: {
    dealerCode?: string;
    fromDate?: string;
    toDate?: string;
    chassisNumber?: string;
    search?: string;
    pageIndex: number;
    pageSize: number;
  }): Observable<any> {
    let params = new HttpParams()
      .set('pageNumber', String(paramsObj.pageIndex))
      .set('pageSize', String(paramsObj.pageSize));

    if (paramsObj.dealerCode?.trim()) params = params.set('dealerCode', paramsObj.dealerCode.trim());
    if (paramsObj.fromDate) params = params.set('fromDate', paramsObj.fromDate);
    if (paramsObj.toDate) params = params.set('toDate', paramsObj.toDate);
    if (paramsObj.chassisNumber?.trim()) params = params.set('chassisNumber', paramsObj.chassisNumber.trim());
    if (paramsObj.search?.trim()) params = params.set('search', paramsObj.search.trim());

    return this.http.get(`${this.baseUrl}/GetList`, { params });
  }

  importFile(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.baseUrl}/ImportExcel`, formData);
  }

  exportExcel(paramsObj: {
    dealerCode?: string;
    fromDate?: string;
    toDate?: string;
    chassisNumber?: string;
    search?: string;
  }): Observable<Blob> {
    let params = new HttpParams();

    if (paramsObj.dealerCode?.trim()) params = params.set('dealerCode', paramsObj.dealerCode.trim());
    if (paramsObj.fromDate) params = params.set('fromDate', paramsObj.fromDate);
    if (paramsObj.toDate) params = params.set('toDate', paramsObj.toDate);
    if (paramsObj.chassisNumber?.trim()) params = params.set('chassisNumber', paramsObj.chassisNumber.trim());
    if (paramsObj.search?.trim()) params = params.set('search', paramsObj.search.trim());

    return this.http.get(`${this.baseUrl}/ExportExcel`, {
      params,
      responseType: 'blob'
    });
  }
}