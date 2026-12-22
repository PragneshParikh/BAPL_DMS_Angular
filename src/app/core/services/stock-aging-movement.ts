import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type MovementBucket = 'Fast' | 'Medium' | 'Slow';

export interface StockAgingMovementRow {
  dealerCode: string;
  dealerName?: string;
  locCode: string;
  locationName?: string;
  invoiceNo: string;
  partCode: string;
  partName: string;
  inwardDate: string;
  inwardQty: number;
  purchaseRate: number;
  sgst: number;
  cgst: number;
  igst: number;
  taxableAmount: number;
  netAmount: number;
  totalSoldQty: number;
  firstSaleDate?: string | null;
  lastSaleDate?: string | null;
  daysSinceInward: number;
  initialNoMovementDays?: number | null;
  daysSinceLastSale?: number | null;
  movementBucket: MovementBucket;
}

export interface StockAgingFilter {
  dealerCode?: string | null;
  locCode?: string | null;
  invoiceNo?: string;
  partCode?: string;
  fromDate?: string;
  toDate?: string;
  movementBucket?: '' | MovementBucket;
  asOnDate?: string;
}

@Injectable({ providedIn: 'root' })
export class StockAgingMovementService {
  private readonly http = inject(HttpClient);
  private readonly apiRoot = environment.apiUrl.replace(/\/+$/, '').replace(/\/api$/i, '');
  private readonly baseUrl = `${this.apiRoot}/api/Reports/PartsAgingMovement`;

  getReport(filter: StockAgingFilter): Observable<StockAgingMovementRow[]> {
    let params = new HttpParams();
    Object.entries(filter).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        params = params.set(key, String(value).trim());
      }
    });
    return this.http.get<StockAgingMovementRow[]>(this.baseUrl, { params });
  }
}