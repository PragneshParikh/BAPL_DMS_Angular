import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Observable } from 'rxjs';

export interface PartsPoApprovalItem {
  itemCode: string;
  qty?: number | null;
  rate?: number | null;
  lineAmount?: number | null;
  itemDescription?: string | null;
}

export interface PartsPoApprovalOrder {
  poNumber: string;
  poDate?: string | null;
  customerCode?: string | null;
  totalAmount?: number | null;
  transactionType?: string | null;
  locationName?: string | null;
  ledgerName?: string | null;
  approvalStatus?: string | null;
  approvalReason?: string | null;
  items: PartsPoApprovalItem[];
}

export interface PartsPoApprovalPage {
  data: PartsPoApprovalOrder[];
  totalRecords: number;
}

@Injectable({
  providedIn: 'root',
})
export class PurchaseService {
  protected baseUrl = environment.apiUrl;
  protected erpBaseUrl = environment.ERPApiUrl;
  private newVehiclePORequested = false;

  constructor(private httpClient: HttpClient) { }

  requestNewVehiclePO(): void {
    this.newVehiclePORequested = true;
  }

  consumeNewVehiclePORequest(): boolean {
    const requested = this.newVehiclePORequested;
    this.newVehiclePORequested = false;
    return requested;
  }

  getPOList(orderType: string, dealerCode?: string, pageIndex?: number, pageSize?: number, poFilterForm?: any, locationCode?: string): Observable<any[]> {
    let params = new HttpParams();

    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    if (locationCode) {
      params = params.set('locationCode', locationCode);
    }

    if (poFilterForm.dateFrom) {
      params = params.set('dateFrom', poFilterForm.dateFrom);
      params = params.set('dateTo', poFilterForm.dateTo);
    }

    if (poFilterForm.purchaseNo) {
      params = params.set('purchaseNo', poFilterForm.purchaseNo);
    }
    if (poFilterForm.isSubmitted) {
      params = params.set('isSubmitted', poFilterForm.isSubmitted);
    }

    params = params.set('pageIndex', pageIndex);
    params = params.set('pageSize', pageSize);
    params = params.set('orderType', orderType);

    return this.httpClient.get<any[]>(`${this.baseUrl}/PurchaseOrder/Polist`, { params });
  }

  getPartsPoApprovals(
    pageIndex: number,
    pageSize: number,
    status: string,
    filters: { fromDate?: string; toDate?: string; search?: string } = {}
  ): Observable<PartsPoApprovalPage> {
    let params = new HttpParams()
      .set('pageIndex', pageIndex)
      .set('pageSize', pageSize)
      .set('status', status);
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.search) params = params.set('search', filters.search);
    return this.httpClient.get<PartsPoApprovalPage>(`${this.baseUrl}/PurchaseOrder/approvals`, { params });
  }

  decidePartsPoApproval(
    poNumber: string,
    status: 'Approved' | 'Rejected',
    reason?: string
  ): Observable<void> {
    return this.httpClient.put<void>(
      `${this.baseUrl}/PurchaseOrder/approvals/decision`,
      { poNumber, status, reason }
    );
  }

  downloadPurchaseOrderExcel(filters: any): Observable<Blob> {
    return this.httpClient.get(`${this.baseUrl}/PurchaseOrder/DownloadPurchaseOrderExcel`, {
      params: filters,
      responseType: 'blob'
    });
  }

  createPurchaseOrder(poModel: any): Observable<any> {
    return this.httpClient.post<any>(`${this.baseUrl}/PurchaseOrder/create`, poModel);
  }

  sendToERP(poModel: any): Observable<any> {
    // return this.httpClient.post<any>(`${this.erpBaseUrl}/BAPLSOHeader`, JSON.stringify(poModel), {
    //   headers: { 'Content-Type': 'application/json' },
    // });
    return this.httpClient.post(`${this.baseUrl}/PurchaseOrder/SendToERP`, poModel);
  }

  getPOByNumber(poNumber: string): Observable<any> {
    const params = new HttpParams().set('code', poNumber);
    return this.httpClient.get<any>(`${this.baseUrl}/PurchaseOrder/list`, { params });
  }

  updatePO(poModel: any): Observable<any> {
    return this.httpClient.put<any>(`${this.baseUrl}/PurchaseOrder/update`, poModel);
  }

  updatePOStatus(poNumber: string, status: boolean, saleOrderNo: string, consigneeCode: string): Observable<any> {
    return this.httpClient.put<any>(`${this.baseUrl}/PurchaseOrder/updatePOStatus`, { poNumber, status, saleOrderNo, consigneeCode });
  }

  deletePOItems(poNumber: string): Observable<any> {
    return this.httpClient.delete<any>(`${this.baseUrl}/PurchaseOrder/items/${poNumber}`);
  }

  getSubsidyValue(): Observable<number> {
    return this.httpClient.get<number>(`${this.baseUrl}/PurchaseOrder/subsidy`);
  }

  // createPartsPurchaseOrder(poModel: any): Observable<any> {
  //   return this.httpClient.post<any>(`${this.baseUrl}/PurchaseOrder/parts/create`, poModel);
  // }

  // getPartsPOList(): Observable<any> {
  //   return this.httpClient.get<any>(`${this.baseUrl}/PurchaseOrder/parts/Polist`);
  // }
  getItemDetailsByItemCode(itemCode: string, dealerCode: string): Observable<any> {
    const params = new HttpParams()
      .set('itemCode', itemCode)
      .set('dealerCode', dealerCode);

    return this.httpClient.get<any>(`${this.baseUrl}/PurchaseOrder/GetItemDetailsByItemCode`, { params });
  }
}