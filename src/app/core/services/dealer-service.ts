import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class DealerService {
  protected baseUrl = environment.apiUrl;

  constructor(private httpClient: HttpClient) { }

  getAllDealers(): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/DealerMaster`);
  }

  getDealerByPaged(
    searchTerm: string | null = null,
    pageIndex: number,
    pageSize: number,
    dealer: string | null = null,
    filters: { status?: string | null; city?: string | null; state?: string | null } = {}
  ): Observable<any> {

    let params = new HttpParams()
      .set('pageIndex', pageIndex)
      .set('pageSize', pageSize);

    if (searchTerm) {
      params = params.set('searchTerm', searchTerm);
    }

    if (dealer) {
      params = params.set('dealerCode', dealer);
    }

    // 26.11.2026 Dealer Master filters
    if (filters.status) params = params.set('status', filters.status);
    if (filters.city) params = params.set('city', filters.city);
    if (filters.state) params = params.set('state', filters.state);

    return this.httpClient.get(`${this.baseUrl}/DealerMaster/paged`, { params });
  }

  /** 26.11.2026 - every dealer with code, name, city, state, isActive (Dealer Master filter dropdowns) */
  getDealerFilterOptions(dealerCode?: string | null): Observable<any> {
    let params = new HttpParams();
    if (dealerCode) params = params.set('dealerCode', dealerCode);
    return this.httpClient.get<any>(`${this.baseUrl}/DealerMaster/filter-options`, { params });
  }

  downloadDealerExcel() {
    return this.httpClient.get(
      `${this.baseUrl}/DealerMaster/download`,
      { responseType: 'blob' }
    );
  }

  // Posts as multipart/form-data — do not set a Content-Type header manually here,
  // the browser needs to set its own boundary for FormData to be parsed correctly.
  importDealerExcel(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);

    return this.httpClient.post(`${this.baseUrl}/DealerMaster/import`, formData);
  }

  updateTradeCertificate(dealerCode: string, tradeCertificate: string) {
    return this.httpClient.put(
      `${this.baseUrl}/DealerMaster/updateTradeCertificate?dealerCode=${dealerCode}`,
      JSON.stringify(tradeCertificate),
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }

  updateErpPartyCode(dealerCode: string, erpPartyCode: string | null): Observable<any> {
    return this.httpClient.put(
      `${this.baseUrl}/DealerMaster/${encodeURIComponent(dealerCode)}/erp-party-code`,
      { erpPartyCode }
    );
  }

  searchErpPartyCodes(
    dealerName: string,
    mobile?: string | null,
    email?: string | null
  ): Observable<{ partyCode: string; partyName: string; mobile?: string | null; email?: string | null }[]> {
    let params = new HttpParams().set('dealerName', dealerName);
    if (mobile) params = params.set('mobile', mobile);
    if (email) params = params.set('email', email);
    return this.httpClient.get<{ partyCode: string; partyName: string; mobile?: string | null; email?: string | null }[]>(
      `${this.baseUrl}/erp-master-sync/party-codes`,
      { params }
    );
  }

  getByDealerCode(dealerCode: string | null): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/DealerMaster/GetByDealerCode/${dealerCode}`);
  }

  getDealerDropdown(dealerCode?: string | null): Observable<any> {
    let params = new HttpParams();
    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    return this.httpClient.get<any>(`${this.baseUrl}/DealerMaster/getDealerDropdown`, { params });
  }
}