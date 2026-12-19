// src\app\core\services\dashboard-sales.service.ts
// 02.12.2026 - Overview dashboard sales charts (API: DashboardSalesController). source = 'current' | 'historical'.
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type SaleSource = 'current' | 'historical';
export interface MonthlySales { source: SaleSource; fy?: boolean; year: number; months: number[]; previousYear: number; previousMonths: number[]; }
export interface ModelSales { model: string; units: number; }
export interface DealerSales { dealerCode: string; dealerName: string | null; dealerCity: string | null; units: number; amount: number; }
/** 03.12.2026 groups: current = B2B / B2C, historical = Sale Type (historical sales have no B2B / B2C) */
export interface VehicleTypeGroup { label: string; units: number; }
export interface VehicleTypeSales { source: SaleSource; b2b: number; b2c: number; groups?: VehicleTypeGroup[]; }

@Injectable({ providedIn: 'root' })
export class DashboardSalesService {
  private readonly base = `${environment.apiUrl}/dashboard-sales`;
  constructor(private http: HttpClient) { }

  private p(o: Record<string, string | number | null | undefined>): HttpParams {
    let p = new HttpParams();
    Object.entries(o).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v)); });
    return p;
  }

  /** 19.12.2026 fy = true: year is the financial-year start and months run Apr..Mar */
  monthly(source: SaleSource, year: number, fy = false): Observable<MonthlySales> {
    return this.http.get<MonthlySales>(`${this.base}/monthly`, { params: this.p({ source, year, fy: fy ? 'true' : '' }) });
  }
  byModel(source: SaleSource, fromDate: string, toDate: string, top = 8): Observable<ModelSales[]> {
    return this.http.get<ModelSales[]>(`${this.base}/by-model`, { params: this.p({ source, fromDate, toDate, top }) });
  }
  topDealers(source: SaleSource, fromDate: string, toDate: string, top = 8): Observable<DealerSales[]> {
    return this.http.get<DealerSales[]>(`${this.base}/top-dealers`, { params: this.p({ source, fromDate, toDate, top }) });
  }
  vehicleType(source: SaleSource, fromDate: string, toDate: string): Observable<VehicleTypeSales> {
    return this.http.get<VehicleTypeSales>(`${this.base}/vehicle-type`, { params: this.p({ source, fromDate, toDate }) });
  }
  historicalCount(fromDate: string, toDate: string): Observable<{ units: number }> {
    return this.http.get<{ units: number }>(`${this.base}/historical-count`, { params: this.p({ fromDate, toDate }) });
  }
}
