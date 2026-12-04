import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class HistoricalDealerInvoiceReportService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/DealerInvoiceReport`;

  getList(paramsObj: {
    dealerCode?: string;
    locationCode?: string;
    reportType?: string;
    searchText?: string;
    fromDate?: string;
    toDate?: string;
    pageIndex: number;
    pageSize: number;
  }): Observable<any> {
    let params = new HttpParams()
      .set('pageIndex', String(paramsObj.pageIndex))
      .set('pageSize', String(paramsObj.pageSize));

    if (paramsObj.dealerCode?.trim()) params = params.set('dealerCode', paramsObj.dealerCode.trim());
    if (paramsObj.locationCode?.trim()) params = params.set('locationCode', paramsObj.locationCode.trim());
    if (paramsObj.reportType?.trim()) params = params.set('reportType', paramsObj.reportType.trim());
    if (paramsObj.searchText?.trim()) params = params.set('searchText', paramsObj.searchText.trim());
    if (paramsObj.fromDate) params = params.set('fromDate', paramsObj.fromDate);
    if (paramsObj.toDate) params = params.set('toDate', paramsObj.toDate);

    return this.http.get(`${this.baseUrl}/GetList`, { params });
  }

  importFile(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post(`${this.baseUrl}/ImportExcel`, formData);
  }

  exportExcel(paramsObj: {
    dealerCode?: string;
    locationCode?: string;
    reportType?: string;
    searchText?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<Blob> {
    let params = new HttpParams();

    if (paramsObj.dealerCode?.trim()) params = params.set('dealerCode', paramsObj.dealerCode.trim());
    if (paramsObj.locationCode?.trim()) params = params.set('locationCode', paramsObj.locationCode.trim());
    if (paramsObj.reportType?.trim()) params = params.set('reportType', paramsObj.reportType.trim());
    if (paramsObj.searchText?.trim()) params = params.set('searchText', paramsObj.searchText.trim());
    if (paramsObj.fromDate) params = params.set('fromDate', paramsObj.fromDate);
    if (paramsObj.toDate) params = params.set('toDate', paramsObj.toDate);

    return this.http.get(`${this.baseUrl}/ExportExcel`, {
      params,
      responseType: 'blob'
    });
  }
}