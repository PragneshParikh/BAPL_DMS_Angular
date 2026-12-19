// src\app\components\b2b-docs\b2b-docs.service.ts
// 19.12.2026 B2B Repair Bills / Material Transfers (JobCardScanner database) - API: B2BDocsController (api/b2b-docs)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type B2BDocKind = 'repair-bills' | 'material-transfers';

export interface B2BDocFilter {
  fromDate?: string | null;
  toDate?: string | null;
  dealerCode?: string | null;
  search?: string | null;
  status?: string | null;
  pageIndex: number;
  pageSize: number;
}

export interface B2BDocPage {
  data: any[];
  totalRecords: number;
  totalAmount: number;
  totalTaxable?: number;
}

@Injectable({ providedIn: 'root' })
export class B2BDocsService {
  private readonly base = `${environment.apiUrl}/b2b-docs`;
  constructor(private http: HttpClient) {}

  private params(f: Partial<B2BDocFilter>): HttpParams {
    let p = new HttpParams();
    Object.entries(f).forEach(([k, v]) => {
      if (v !== null && v !== undefined && String(v).trim() !== '') p = p.set(k, String(v).trim());
    });
    return p;
  }

  list(kind: B2BDocKind, f: B2BDocFilter): Observable<B2BDocPage> {
    return this.http.get<B2BDocPage>(`${this.base}/${kind}`, { params: this.params(f) });
  }

  items(kind: B2BDocKind, id: string, dealerCode?: string | null): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/${kind}/${encodeURIComponent(id)}/items`, { params: this.params({ dealerCode }) });
  }

  /** status values in use (Billed, Draft, Cancelled, ...) */
  statuses(kind: B2BDocKind): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/${kind}/statuses`);
  }

  /** header + line items, one row per item */
  export(kind: B2BDocKind, f: B2BDocFilter): Observable<{ rows: any[]; limited: boolean }> {
    const { pageIndex, pageSize, ...rest } = f;
    return this.http.get<{ rows: any[]; limited: boolean }>(`${this.base}/${kind}/export`, { params: this.params(rest) });
  }
}
