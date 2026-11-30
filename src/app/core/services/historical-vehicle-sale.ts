// src\app\core\services\historical-vehicle-sale.ts
// 30.11.2026 - Historical > Vehicle Sale (dbo.DMS_VehicleSales, read-only). API: HistoricalVehicleSaleController.
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface HistoricalVehicleSaleFilter {
  fromDate: string;
  toDate: string;
  dealerCode: string;
  search?: string;
  pageIndex?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

/** grid row - keys are the DMS_VehicleSales column names */
export interface HistoricalVehicleSaleRow {
  Id: number;
  DealerCode: string | null;
  DealerName: string | null;
  InvoiceNo: string | null;
  InvoiceDate: string | null;
  Location: string | null;
  LocCode: string | null;
  SoldTo: string | null;
  CusMob: string | number | null;
  ChassisNo: string | null;
  MotorNo: string | null;
  ItemModel: string | null;
  OEMModel: string | null;
  ColorCode: string | null;
  SaleType: string | null;
  FinancedBy: string | null;
  NetAmount: number | null;
}

export interface HistoricalVehicleSaleResponse {
  totalRecords: number;
  totalNetAmount: number;
  pageIndex: number;
  pageSize: number;
  data: HistoricalVehicleSaleRow[];
}

@Injectable({ providedIn: 'root' })
export class HistoricalVehicleSaleService {
  private readonly baseUrl = `${environment.apiUrl}/historical-vehicle-sale`;

  constructor(private http: HttpClient) { }

  private params(f: HistoricalVehicleSaleFilter): HttpParams {
    let p = new HttpParams();
    if (f.fromDate) p = p.set('fromDate', f.fromDate);
    if (f.toDate) p = p.set('toDate', f.toDate);
    if (f.dealerCode) p = p.set('dealerCode', f.dealerCode);
    if (f.search?.trim()) p = p.set('search', f.search.trim());
    if (f.pageIndex) p = p.set('pageIndex', f.pageIndex);
    if (f.pageSize) p = p.set('pageSize', f.pageSize);
    if (f.sortBy) p = p.set('sortBy', f.sortBy);
    if (f.sortDir) p = p.set('sortDir', f.sortDir);
    return p;
  }

  list(f: HistoricalVehicleSaleFilter): Observable<HistoricalVehicleSaleResponse> {
    return this.http.get<HistoricalVehicleSaleResponse>(`${this.baseUrl}/list`, { params: this.params(f) });
  }

  /** every column of one sale (row click) */
  get(id: number): Observable<Record<string, any>> {
    return this.http.get<Record<string, any>>(`${this.baseUrl}/${id}`);
  }

  /** .xlsx built on the server (all columns, all matching rows) */
  export(f: HistoricalVehicleSaleFilter): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.baseUrl}/export`, { params: this.params({ ...f, pageIndex: undefined, pageSize: undefined }), responseType: 'blob', observe: 'response' });
  }

  /** readable message from an error (a blob body for the export) */
  static async errorText(err: any, fallback: string): Promise<string> {
    try {
      const body = err?.error;
      if (body instanceof Blob) { const t = await body.text(); try { return JSON.parse(t)?.message || t || fallback; } catch { return t || fallback; } }
      return (typeof body === 'string' ? body : body?.message) || err?.message || fallback;
    } catch { return fallback; }
  }
}
