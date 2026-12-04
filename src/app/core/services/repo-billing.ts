import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class RepoBillingService {
  protected apiUrl = environment.apiUrl;

  constructor(private httpClient: HttpClient) { }

  getRepoBillingData(chassisNo: string | null, regNo: string | null): Observable<any> {
    let params = new HttpParams();
    if (regNo?.trim()) params = params.set('regNo', regNo.trim());
    if (chassisNo?.trim()) params = params.set('chassisNo', chassisNo.trim());

    return this.httpClient.get(`${this.apiUrl}/repo-billing/GetRepoBillingByChassis`, { params });
  }
}
