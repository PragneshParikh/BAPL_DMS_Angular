import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class EmployeeMasterService {

  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) { }

  // =========================================
  // GET ALL EMPLOYEES
  // =========================================

  getEmployees(): Observable<any[]> {
    return this.http.get<any[]>(`${this.apiUrl}/Employee`);
  }

  getEmployeesPaged(pageIndex: number, pageSize: number, dealerCode: string | null, searchTerm: string | null): Observable<any> {
    let params = new HttpParams()
      .set('pageIndex', String(pageIndex))
      .set('pageSize', String(pageSize));
    if (dealerCode) params = params.set('dealerCode', dealerCode);
    if (searchTerm) params = params.set('searchTerm', searchTerm);
    return this.http.get<any>(`${this.apiUrl}/Employee/paged`, { params });
  }

  // =========================================
  // GET EMPLOYEE BY ID
  // =========================================
  getEmployeeById(id: number) {
    return this.http.get<any>(`${environment.apiUrl}/Employee/GetById/${id}`);
  }

  // =========================================
  // INSERT EMPLOYEE
  // =========================================
  saveEmployee(employeeObj: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/Employee`, employeeObj);
  }

  // =========================================
  // UPDATE EMPLOYEE
  // =========================================
  updateEmployee(employeeObj: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/Employee`, employeeObj);
  }

  // =========================================
  // DELETE EMPLOYEE
  // =========================================

  deleteEmployee(id: number): Observable<any> {
    return this.http.delete<any>(
      `${this.apiUrl}/${id}`
    );
  }

  // =========================================
  // GET STATES
  // =========================================

  getStates(): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.apiUrl}/state`
    );
  }

  // =========================================
  // GET CITIES
  // =========================================

  getCities(): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.apiUrl}/city`
    );
  }

  getEmployeesByDesignation(dealerCode?: string, designation?: string): Observable<any[]> {
    let params = new HttpParams();
    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    if (designation) {
      params = params.set('designation', designation);
    }
    return this.http.get<any[]>(
      `${this.apiUrl}/Employee/employeeByDesignation`,
      { params }
    );
  }

  getLocationByDealerCode(dealerCode: string) {
    return this.http.get<any[]>(
      `${environment.apiUrl}/LocationMaster/GetLocationByDealerCode/${dealerCode}`
    );
  }

  // =========================================
  // EXCEL EXPORT
  // =========================================

  downloadEmployeeExcel(dealerCode?: string | null): Observable<Blob> {
    let params = new HttpParams();
    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    return this.http.get(`${this.apiUrl}/Employee/download`, {
      params,
      responseType: 'blob'
    });
  }

  getMenuPreview(roleNames: string[]) {
    return this.http.get<any>(`${this.apiUrl}/Employee/menu-preview`, {
      params: { roleNames: roleNames.join(',') }
    });
  }

  // =========================================
  // LOCATION LOGIN — authenticate by Location Login ID + Password
  // =========================================
  locationLogin(payload: { locationLoginId: string; password: string; locationCode?: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/auth/location-login`, payload);
  }
}