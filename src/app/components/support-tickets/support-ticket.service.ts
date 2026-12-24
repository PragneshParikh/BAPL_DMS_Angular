import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  SupportTicket,
  SupportTicketPage,
  SupportTicketLookup,
  SupportTicketAssignmentOptions,
  SupportTicketAgent,
  SupportTicketDealerOption,
  SupportTicketActivityType,
  CreateSupportTicketResponse,
  UpdateSupportTicketResponse,
  SupportTicketCategoryMaster,
  CreateDealerChallanRequest,
  DealerChallanPartOption,
  DealerChallanVehicle,
  SupportTicketNotificationItem,
  ApplicationPermissionOption,
  ApplicationPermissionRequest
} from './support-ticket.model';

@Injectable({ providedIn: 'root' })
export class SupportTicketService {
  private readonly baseUrl = `${environment.apiUrl}/supporttickets`;
  private readonly ticketMarkedReadSubject = new Subject<string>();
  readonly ticketMarkedRead$ = this.ticketMarkedReadSubject.asObservable();

  constructor(private http: HttpClient) {}

  getLookups(): Observable<SupportTicketLookup> {
    return this.http.get<SupportTicketLookup>(`${this.baseUrl}/lookups`);
  }

  getCategoryMaster(): Observable<SupportTicketCategoryMaster[]> {
    return this.http.get<SupportTicketCategoryMaster[]>(`${this.baseUrl}/categories`);
  }

  createCategory(name: string, isActive: boolean): Observable<SupportTicketCategoryMaster> {
    return this.http.post<SupportTicketCategoryMaster>(`${this.baseUrl}/categories`, { name, isActive });
  }

  updateCategory(id: number, name: string, isActive: boolean): Observable<SupportTicketCategoryMaster> {
    return this.http.put<SupportTicketCategoryMaster>(`${this.baseUrl}/categories/${id}`, { name, isActive });
  }

  createSubcategory(
    categoryId: number,
    name: string,
    teamName: string,
    isActive: boolean
  ): Observable<SupportTicketCategoryMaster> {
    return this.http.post<SupportTicketCategoryMaster>(
      `${this.baseUrl}/categories/${categoryId}/subcategories`,
      { name, teamName, isActive }
    );
  }

  updateSubcategory(
    id: number,
    name: string,
    teamName: string,
    isActive: boolean
  ): Observable<SupportTicketCategoryMaster> {
    return this.http.put<SupportTicketCategoryMaster>(
      `${this.baseUrl}/subcategories/${id}`,
      { name, teamName, isActive }
    );
  }

  getDealerOptions(): Observable<SupportTicketDealerOption[]> {
    return this.http.get<SupportTicketDealerOption[]>(`${this.baseUrl}/dealer-options`);
  }

  getTickets(
    page = 1,
    pageSize = 100,
    filters: { dealerCode?: string; fromDate?: string; toDate?: string; search?: string; subcategory?: string } = {}
  ): Observable<SupportTicketPage> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (filters.dealerCode) params = params.set('dealerCode', filters.dealerCode);
    if (filters.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters.toDate) params = params.set('toDate', filters.toDate);
    if (filters.search) params = params.set('search', filters.search);
    if (filters.subcategory) params = params.set('subcategory', filters.subcategory);
    return this.http.get<SupportTicketPage>(this.baseUrl, { params });
  }

  getTicketById(ticketId: string): Observable<SupportTicket> {
    return this.http.get<SupportTicket>(`${this.baseUrl}/${ticketId}`);
  }

  getDealerChallanDealers(): Observable<SupportTicketDealerOption[]> {
    return this.http.get<SupportTicketDealerOption[]>(`${this.baseUrl}/dc-info/dealers`);
  }

  getDealerChallanChassis(dealerCode: string, search: string): Observable<{ chassisNo: string }[]> {
    let params = new HttpParams().set('dealerCode', dealerCode);
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<{ chassisNo: string }[]>(`${this.baseUrl}/dc-info/chassis`, { params });
  }

  getDealerChallanVehicle(dealerCode: string, chassisNo: string): Observable<DealerChallanVehicle> {
    const params = new HttpParams().set('dealerCode', dealerCode).set('chassisNo', chassisNo);
    return this.http.get<DealerChallanVehicle>(`${this.baseUrl}/dc-info/vehicle`, { params });
  }

  getDealerChallanParts(search: string): Observable<DealerChallanPartOption[]> {
    const params = new HttpParams().set('search', search.trim());
    return this.http.get<DealerChallanPartOption[]>(`${this.baseUrl}/dc-info/parts`, { params });
  }

  createDealerChallan(request: CreateDealerChallanRequest): Observable<CreateSupportTicketResponse> {
    return this.http.post<CreateSupportTicketResponse>(`${this.baseUrl}/dc-info`, request);
  }

  updateTicketDetails(
    ticketId: string,
    details: { contactPersonName: string; contactPersonMobile: string; remarks: string }
  ): Observable<SupportTicket> {
    return this.http.put<SupportTicket>(`${this.baseUrl}/${ticketId}`, details);
  }

  getNotifications(): Observable<SupportTicketNotificationItem[]> {
    return this.http.get<SupportTicketNotificationItem[]>(`${this.baseUrl}/notifications`);
  }

  getApplicationPermissionOptions(): Observable<ApplicationPermissionOption[]> {
    return this.http.get<ApplicationPermissionOption[]>(`${environment.apiUrl}/application-permissions/options`);
  }

  getMyApplicationPermissionRequests(): Observable<ApplicationPermissionRequest[]> {
    return this.http.get<ApplicationPermissionRequest[]>(`${environment.apiUrl}/application-permissions/my`);
  }

  getApplicationPermissionInbox(): Observable<ApplicationPermissionRequest[]> {
    return this.http.get<ApplicationPermissionRequest[]>(`${environment.apiUrl}/application-permissions/inbox`);
  }

  requestApplicationPermission(
    subMenuId: number,
    permission: number,
    reason: string
  ): Observable<ApplicationPermissionRequest> {
    return this.http.post<ApplicationPermissionRequest>(
      `${environment.apiUrl}/application-permissions`,
      { subMenuId, permission, reason }
    );
  }

  decideApplicationPermission(
    requestId: string,
    decision: 'Approved' | 'Rejected',
    note: string | null
  ): Observable<ApplicationPermissionRequest> {
    return this.http.post<ApplicationPermissionRequest>(
      `${environment.apiUrl}/application-permissions/${requestId}/decision`,
      { decision, note }
    );
  }

  getAssignmentOptions(ticketId: string): Observable<SupportTicketAssignmentOptions> {
    return this.http.get<SupportTicketAssignmentOptions>(
      `${this.baseUrl}/${ticketId}/assignment-options`
    );
  }

  getActivityRecipients(ticketId: string, supportQuestion = false): Observable<SupportTicketAgent[]> {
    const params = new HttpParams().set('supportQuestion', supportQuestion);
    return this.http.get<SupportTicketAgent[]>(
      `${this.baseUrl}/${ticketId}/activity-recipients`,
      { params }
    );
  }

  addActivity(
    ticketId: string,
    activityType: SupportTicketActivityType,
    message: string,
    recipientUserIds: string[],
    files: File[] = []
  ): Observable<UpdateSupportTicketResponse> {
    const formData = new FormData();
    formData.append('activityType', activityType);
    formData.append('message', message);
    recipientUserIds.forEach(userId => formData.append('recipientUserIds', userId));
    files.forEach(file => formData.append('files', file, file.name));
    return this.http.post<UpdateSupportTicketResponse>(
      `${this.baseUrl}/${ticketId}/activity`,
      formData
    );
  }

  createTicket(formData: FormData): Observable<CreateSupportTicketResponse> {
    return this.http.post<CreateSupportTicketResponse>(this.baseUrl, formData);
  }

  assignTicket(ticketId: string, userId: string | null): Observable<UpdateSupportTicketResponse> {
    return this.http.patch<UpdateSupportTicketResponse>(`${this.baseUrl}/${ticketId}/assignment`, { userId });
  }

  requestApproval(ticketId: string, reason: string): Observable<UpdateSupportTicketResponse> {
    return this.http.post<UpdateSupportTicketResponse>(
      `${this.baseUrl}/${ticketId}/approval`,
      { reason }
    );
  }

  decideApproval(
    ticketId: string,
    decision: 'Approved' | 'Rejected',
    note: string | null,
    assignedUserId: string | null = null
  ): Observable<UpdateSupportTicketResponse> {
    return this.http.patch<UpdateSupportTicketResponse>(
      `${this.baseUrl}/${ticketId}/approval`,
      { decision, note, assignedUserId }
    );
  }

  updateStatus(ticketId: string, status: string, note: string | null): Observable<UpdateSupportTicketResponse> {
    return this.http.patch<UpdateSupportTicketResponse>(`${this.baseUrl}/${ticketId}/status`, { status, note });
  }

  reopenTicket(ticketId: string, reason: string): Observable<UpdateSupportTicketResponse> {
    return this.http.post<UpdateSupportTicketResponse>(`${this.baseUrl}/${ticketId}/reopen`, { reason });
  }

  closeTicket(ticketId: string, note: string | null): Observable<UpdateSupportTicketResponse> {
    return this.http.post<UpdateSupportTicketResponse>(`${this.baseUrl}/${ticketId}/close`, { note });
  }

  markRead(ticketId: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/${ticketId}/read`, {}).pipe(
      tap(() => this.ticketMarkedReadSubject.next(ticketId))
    );
  }

  downloadAttachment(ticketId: string, attachmentId: string): Observable<Blob> {
    return this.http.get(
      `${this.baseUrl}/${ticketId}/attachments/${attachmentId}`,
      { responseType: 'blob' }
    );
  }

}
