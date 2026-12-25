import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface B2BMaterialTransferFilter {
  fromDate: string;
  toDate: string;
  dealerId?: string;
  itemDescription?: string;
  pageIndex: number;
  pageSize: number;
}

export interface B2BMaterialTransferDocRow {
  id: string;
  transferNumber: string | null;
  dealerId: string | null;
  jobCardId: string | null;
  location: string | null;
  transferType: string | null;
  issueType: string | null;
  partyName: string | null;
  status: string | null;
  totalAmount: number | null;
  remarks: string | null;
  createdById: string | null;
  createdAt: string | null;
  transferDate: string | null;
  technicianId: string | null;
  updatedAt: string | null;
}

export interface B2BMaterialTransferDocItemRow {
  id: string;
  materialTransferDocId: string;
  partId: string | null;
  itemCode: string | null;
  itemDescription: string | null;
  qty: number | null;
  rate: number | null;
  amount: number | null;
  rackNo: string | null;
  bin: string | null;
  serialNo: string | null;
  mrp: number | null;
  validDays: number | null;
  itemReceived: boolean | null;
  issueType: string | null;
  hsnCode: string | null;
  discountType: string | null;
  discountValue: number | null;
  itemType: string | null;
  technicianId: string | null;
}

export interface B2BMaterialTransferDetailsResponse {
  items: B2BMaterialTransferDocItemRow[];
}

export interface B2BMaterialTransferListResponse {
  totalRecords: number;
  pageIndex: number;
  pageSize: number;
  data: B2BMaterialTransferDocRow[];
}

@Injectable({ providedIn: 'root' })
export class B2bHistoricalMaterialTransferService {
  private readonly baseUrl = `${environment.apiUrl}/b2b-historical-material-transfer`;

  constructor(private http: HttpClient) {}

  list(filter: B2BMaterialTransferFilter): Observable<B2BMaterialTransferListResponse> {
    let params = new HttpParams()
      .set('pageIndex', String(filter.pageIndex))
      .set('pageSize', String(filter.pageSize));

    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);
    if (filter.dealerId?.trim()) params = params.set('dealerId', filter.dealerId.trim());
    if (filter.itemDescription?.trim()) {
      params = params.set('itemDescription', filter.itemDescription.trim());
    }

    return this.http.get<B2BMaterialTransferListResponse>(`${this.baseUrl}/list`, { params });
  }

  details(docIds: string[]): Observable<B2BMaterialTransferDetailsResponse> {
    return this.http.post<B2BMaterialTransferDetailsResponse>(
      `${this.baseUrl}/details-by-transfers`,
      docIds
    );
  }

  exportExcel(filter: {
    fromDate: string;
    toDate: string;
    dealerId?: string;
    itemDescription?: string;
  }): Observable<any[]> {
    let params = new HttpParams();
    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);
    if (filter.dealerId?.trim()) params = params.set('dealerId', filter.dealerId.trim());
    if (filter.itemDescription?.trim()) {
      params = params.set('itemDescription', filter.itemDescription.trim());
    }

    return this.http.get<any[]>(`${this.baseUrl}/export-excel`, { params });
  }
}