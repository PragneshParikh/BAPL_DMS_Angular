import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateDcInfoRequest,
  CreateDcInfoChangeRequest,
  DcInfoDealerOption,
  DcInfoChangeRequest,
  DcInfoGlobalVehicle,
  DcInfoSuperAdminOption,
  DcInfoPartOption,
  DcInfoRequest,
  DcInfoVehicle
} from './dc-info.model';

@Injectable({ providedIn: 'root' })
export class DcInfoService {
  private readonly baseUrl = `${environment.apiUrl}/dc-info`;

  constructor(private readonly http: HttpClient) {}

  getDealers(): Observable<DcInfoDealerOption[]> {
    return this.http.get<DcInfoDealerOption[]>(`${this.baseUrl}/dealers`);
  }

  getChassis(dealerCode: string, search: string): Observable<{ chassisNo: string }[]> {
    let params = new HttpParams().set('dealerCode', dealerCode);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<{ chassisNo: string }[]>(`${this.baseUrl}/chassis`, { params });
  }

  getVehicle(dealerCode: string, chassisNo: string): Observable<DcInfoVehicle> {
    const params = new HttpParams().set('dealerCode', dealerCode).set('chassisNo', chassisNo);
    return this.http.get<DcInfoVehicle>(`${this.baseUrl}/vehicle`, { params });
  }

  getGlobalVehicle(chassisNo: string): Observable<DcInfoGlobalVehicle> {
    return this.http.get<DcInfoGlobalVehicle>(
      `${environment.apiUrl}/chassis/global/${encodeURIComponent(chassisNo)}`
    );
  }

  searchParts(search: string): Observable<DcInfoPartOption[]> {
    const params = new HttpParams().set('search', search.trim());
    return this.http.get<DcInfoPartOption[]>(`${this.baseUrl}/parts`, { params });
  }

  getSuperAdminAssignees(): Observable<DcInfoSuperAdminOption[]> {
    return this.http.get<DcInfoSuperAdminOption[]>(`${this.baseUrl}/super-admin-assignees`);
  }

  createRequest(request: CreateDcInfoRequest): Observable<DcInfoRequest> {
    return this.http.post<DcInfoRequest>(`${this.baseUrl}/requests`, request);
  }

  createChangeRequest(requestId: number, request: CreateDcInfoChangeRequest): Observable<void> {
    return this.http.post<void>(
      `${this.baseUrl}/requests/${requestId}/change-requests`,
      request
    );
  }

  getPendingChangeRequests(): Observable<DcInfoChangeRequest[]> {
    return this.http.get<DcInfoChangeRequest[]>(`${this.baseUrl}/change-requests`);
  }

  decideChangeRequest(
    id: number,
    status: 'Approved' | 'Rejected',
    parts?: Array<{ id?: number; partGroupId: number; partCode: string; quantity: number }>,
    remarks?: string
  ): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/change-requests/${id}/decision`, {
      status,
      parts,
      remarks
    });
  }

  getRequest(id: number): Observable<DcInfoRequest> {
    return this.http.get<DcInfoRequest>(`${this.baseUrl}/requests/${id}`);
  }

  updateRequest(id: number, request: CreateDcInfoRequest): Observable<DcInfoRequest> {
    return this.http.put<DcInfoRequest>(`${this.baseUrl}/requests/${id}`, request);
  }

  cancelRequest(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/requests/${id}`);
  }

  getMyRequests(filters: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    search?: string;
  }): Observable<DcInfoRequest[]> {
    return this.getRequests(`${this.baseUrl}/requests/mine`, filters);
  }

  getApprovals(filters: {
    fromDate?: string;
    toDate?: string;
    status?: string;
    search?: string;
  }): Observable<DcInfoRequest[]> {
    return this.getRequests(`${this.baseUrl}/approvals`, filters);
  }

  decide(id: number, status: 'Approved' | 'Rejected', remarks: string): Observable<DcInfoRequest> {
    return this.http.put<DcInfoRequest>(`${this.baseUrl}/approvals/${id}`, { status, remarks });
  }

  reviewRequest(
    id: number,
    parts: Array<{ id: number; partGroupId: number; partCode: string; quantity: number }>,
    remarks: string
  ): Observable<DcInfoRequest> {
    return this.http.put<DcInfoRequest>(`${this.baseUrl}/requests/${id}/super-admin-review`, {
      parts,
      remarks
    });
  }

  forwardToGeneralManager(id: number): Observable<DcInfoRequest> {
    return this.http.post<DcInfoRequest>(
      `${this.baseUrl}/requests/${id}/forward-to-general-manager`,
      {}
    );
  }

  deleteAsSuperAdmin(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/requests/${id}/super-admin`);
  }

  private getRequests(
    url: string,
    filters: { fromDate?: string; toDate?: string; status?: string; search?: string }
  ): Observable<DcInfoRequest[]> {
    let params = new HttpParams();
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.status && filters.status !== 'All') params = params.set('status', filters.status);
    if (filters.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<DcInfoRequest[]>(url, { params });
  }
}
