// src/app/core/services/historical-ebw-report-service.ts
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class HistoricalEbwReportService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/historical-ebw-report`;

  private params(f: object) {
    let p = new HttpParams();
    Object.entries(f).forEach(([k, v]) => { if (v) p = p.set(k, v); });
    return p;
  }
  list(f: object) {
    return this.http.get<{ data: any[]; totalRecords: number }>(`${this.url}/list`, { params: this.params(f) });
  }
  export(f: object) {
    return this.http.get(`${this.url}/export`, { params: this.params(f), responseType: 'blob' });
  }
  import(file: File) {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<{ message: string }>(`${this.url}/import`, body);
  }
  dealers() { return this.http.get<any>(`${environment.apiUrl}/DealerMaster/getDealerDropdown`); }
}