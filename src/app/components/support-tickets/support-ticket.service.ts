import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  SupportTicket,
  SupportTicketPage,
  SupportTicketLookup,
  SupportTicketAssignmentOptions,
  CreateSupportTicketResponse,
  UpdateSupportTicketResponse,
  SupportTicketCategoryMaster,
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

  getTickets(page = 1, pageSize = 100): Observable<SupportTicketPage> {
    return this.http.get<SupportTicketPage>(this.baseUrl, { params: { page, pageSize } });
  }

  getTicketById(ticketId: string): Observable<SupportTicket> {
    return this.http.get<SupportTicket>(`${this.baseUrl}/${ticketId}`);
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
    note: string | null
  ): Observable<UpdateSupportTicketResponse> {
    return this.http.patch<UpdateSupportTicketResponse>(
      `${this.baseUrl}/${ticketId}/approval`,
      { decision, note }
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
