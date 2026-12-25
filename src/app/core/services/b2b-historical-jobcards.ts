import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface B2BHistoricalJobReportRequest {
  dealerCode?: string;
  status?: string;
  searchText?: string;
  fromDate?: string;
  toDate?: string;
  pageIndex?: number;
  pageSize?: number;
}

export interface B2BHistoricalJobReportResponse {
  totalRecords: number;
  data: any[];
}

@Injectable({ providedIn: 'root' })
export class B2BHistoricalJobcardsService {
 private readonly baseUrl = `${environment.apiUrl}/B2BHistoricalJobCards`;

  constructor(private http: HttpClient) {}

  getList(req: B2BHistoricalJobReportRequest): Observable<B2BHistoricalJobReportResponse> {
    let params = new HttpParams()
      .set('pageIndex', String(req.pageIndex ?? 1))
      .set('pageSize', String(req.pageSize ?? 10));

    if (req.dealerCode?.trim()) params = params.set('dealerCode', req.dealerCode.trim());
    if (req.status?.trim() && req.status !== 'ALL') params = params.set('status', req.status.trim());
    if (req.searchText?.trim()) params = params.set('searchText', req.searchText.trim());
    if (req.fromDate) params = params.set('fromDate', req.fromDate);
    if (req.toDate) params = params.set('toDate', req.toDate);

    return this.http.get<B2BHistoricalJobReportResponse>(`${this.baseUrl}/GetList`, { params });
  }

  exportExcel(req: B2BHistoricalJobReportRequest): Observable<Blob> {
    let params = new HttpParams();

    if (req.dealerCode?.trim()) params = params.set('dealerCode', req.dealerCode.trim());
    if (req.status?.trim() && req.status !== 'ALL') params = params.set('status', req.status.trim());
    if (req.searchText?.trim()) params = params.set('searchText', req.searchText.trim());
    if (req.fromDate) params = params.set('fromDate', req.fromDate);
    if (req.toDate) params = params.set('toDate', req.toDate);

    return this.http.get(`${this.baseUrl}/ExportExcel`, {
      params,
      responseType: 'blob'
    });
  }

  importExcel(file: File): Observable<{ message: string }> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return this.http.post<{ message: string }>(`${this.baseUrl}/ImportExcel`, formData);
  }
}