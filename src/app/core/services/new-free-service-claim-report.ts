import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class NewFreeServiceClaimReportService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/free-service-claim`;

  getSavedClaimReport(filter: {
    dealerCode?: string;
    locationCode?: string;
    claimNo?: string;
    chassisNo?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    pageIndex: number;
    pageSize: number;
  }): Observable<any> {
    let params = new HttpParams()
      .set('pageIndex', String(filter.pageIndex))
      .set('pageSize', String(filter.pageSize));

    if (filter.dealerCode?.trim()) params = params.set('dealerCode', filter.dealerCode.trim());
    if (filter.locationCode?.trim()) params = params.set('locationCode', filter.locationCode.trim());
    if (filter.claimNo?.trim()) params = params.set('claimNo', filter.claimNo.trim());
    if (filter.chassisNo?.trim()) params = params.set('chassisNo', filter.chassisNo.trim());
    if (filter.status?.trim()) params = params.set('status', filter.status.trim());
    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);

    return this.http.get(`${this.baseUrl}/GetSavedClaimReport`, { params });
  }

  exportSavedClaimReport(filter: {
    dealerCode?: string;
    locationCode?: string;
    claimNo?: string;
    chassisNo?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<Blob> {
    let params = new HttpParams();

    if (filter.dealerCode?.trim()) params = params.set('dealerCode', filter.dealerCode.trim());
    if (filter.locationCode?.trim()) params = params.set('locationCode', filter.locationCode.trim());
    if (filter.claimNo?.trim()) params = params.set('claimNo', filter.claimNo.trim());
    if (filter.chassisNo?.trim()) params = params.set('chassisNo', filter.chassisNo.trim());
    if (filter.status?.trim()) params = params.set('status', filter.status.trim());
    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);

    return this.http.get(`${this.baseUrl}/ExportSavedClaimReport`, {
      params,
      responseType: 'blob'
    });
  }
}