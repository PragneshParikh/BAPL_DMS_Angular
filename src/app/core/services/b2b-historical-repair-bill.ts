import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface B2BRepairBillFilter {
  fromDate: string;
  toDate: string;
  dealerId?: string;
  searchText?: string;
  pageIndex: number;
  pageSize: number;
}

export interface B2BRepairBillDocRow {
  id: string;
  billNumber: string;
  dealerId: string;
  jobCardId: string | null;
  customerId: string | null;
  vehicleId: string | null;
  partyName: string;
  regNo: string | null;
  chassisNo: string | null;
  location: string | null;
  billType: string | null;
  issueType: string | null;
  status: string;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  remarks: string | null;
  createdById: string | null;
  createdAt: string;
  billDate: string;
  insuranceCompanyName: string | null;
  insuranceDescription: string | null;
  surveyorName: string | null;
  surveyorContactNumber: string | null;
  policyNo: string | null;
  insuranceValidTill: string | null;
  zeroDepreciation: boolean;
  totalDiscount: number;
  amountReceived: number;
  isDeleted: boolean;
  updatedById: string | null;
  updatedAt: string | null;
}

export interface B2BRepairBillDocItemRow {
  id: string;
  repairBillDocId: string;
  itemType: string;
  itemCode: string;
  itemDescription: string;
  hsnCode: string | null;
  qty: number;
  rate: number;
  cgstPct: number;
  sgstPct: number;
  igstPct: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
  discountType: string | null;
  discountValue: number;
  issueType: string | null;
  extendedBatteryWarrantySchemeId: string | null;
  isUnderExtendedWarranty: boolean | null;
}

export interface B2BRepairBillDetailsResponse {
  items: B2BRepairBillDocItemRow[];
}

export interface B2BRepairBillListResponse {
  totalRecords: number;
  pageIndex: number;
  pageSize: number;
  data: B2BRepairBillDocRow[];
}

@Injectable({ providedIn: 'root' })
export class B2bHistoricalRepairBillService {
  private readonly baseUrl = `${environment.apiUrl}/b2b-historical-repair-bill`;

  constructor(private http: HttpClient) {}

  list(filter: B2BRepairBillFilter): Observable<B2BRepairBillListResponse> {
    let params = new HttpParams()
      .set('pageIndex', String(filter.pageIndex))
      .set('pageSize', String(filter.pageSize));

    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);
    if (filter.dealerId?.trim()) params = params.set('dealerId', filter.dealerId.trim());
    if (filter.searchText?.trim()) params = params.set('searchText', filter.searchText.trim());

    return this.http.get<B2BRepairBillListResponse>(`${this.baseUrl}/list`, { params });
  }

  details(docIds: string[]): Observable<B2BRepairBillDetailsResponse> {
    return this.http.post<B2BRepairBillDetailsResponse>(
      `${this.baseUrl}/details-by-bills`,
      docIds
    );
  }

  exportExcel(filter: {
    fromDate: string;
    toDate: string;
    dealerId?: string;
    searchText?: string;
  }): Observable<any[]> {
    let params = new HttpParams();
    if (filter.fromDate) params = params.set('fromDate', filter.fromDate);
    if (filter.toDate) params = params.set('toDate', filter.toDate);
    if (filter.dealerId?.trim()) params = params.set('dealerId', filter.dealerId.trim());
    if (filter.searchText?.trim()) params = params.set('searchText', filter.searchText.trim());

    return this.http.get<any[]>(`${this.baseUrl}/export-excel`, { params });
  }
}