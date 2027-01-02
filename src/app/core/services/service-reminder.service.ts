import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ServiceReminderRow {
  dealerCode: string;
  dealerName: string;
  zone?: string | null;
  state?: string | null;
  city?: string | null;
  chassisNo: string;
  invoiceDate?: string | null;
  customerName?: string | null;
  mobileNo?: string | null;
  email?: string | null;
  address?: string | null;
  serviceHead?: string | null;
  serviceType?: string | null;
  sequence?: number | null;
  dueDate?: string | null;
  serviceDate?: string | null;
  status?: string | null;
  servicingDealer?: string | null;
  odoReading?: number | null;
  lastDmsServiceDate?: string | null;
}

export interface ServiceReminderPage {
  hasMore: boolean;
  page: number;
  pageSize: number;
  rows: ServiceReminderRow[];
}

export interface ServiceReminderDealer {
  dealerCode: string;
  dealerName: string;
}

@Injectable({ providedIn: 'root' })
export class ServiceReminderService {
  private readonly baseUrl = `${environment.apiUrl}/service-reminders`;

  constructor(private readonly http: HttpClient) {}

  private params(values: Record<string, string | number | null | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(values)) {
      if (value !== null && value !== undefined && value !== '') {
        params = params.set(key, String(value));
      }
    }
    return params;
  }

  getOld(
    fromDate: string, toDate: string, dealerCode: string, page: number, pageSize: number,
    chassisNo = '', status = ''
  ): Observable<ServiceReminderPage> {
    return this.http.get<ServiceReminderPage>(`${this.baseUrl}/old`, {
      params: this.params({ fromDate, toDate, dealerCode, page, pageSize, chassisNo, status })
    });
  }

  searchOldChassis(term: string, dealerCode = ''): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/old/chassis`, {
      params: this.params({ term, dealerCode })
    });
  }

  getNew(
    fromDate: string, toDate: string, dealerCode: string, page: number, pageSize: number,
    chassisNo = '', status = ''
  ): Observable<ServiceReminderPage> {
    return this.http.get<ServiceReminderPage>(`${this.baseUrl}/new`, {
      params: this.params({ fromDate, toDate, dealerCode, page, pageSize, chassisNo, status })
    });
  }

  getDealers(): Observable<ServiceReminderDealer[]> {
    return this.http.get<ServiceReminderDealer[]>(`${this.baseUrl}/dealers`);
  }

  importLegacy(file: File): Observable<{ processed: number; insertedOrUpdated: number }> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<{ processed: number; insertedOrUpdated: number }>(
      `${this.baseUrl}/legacy/import`, form
    );
  }
}
