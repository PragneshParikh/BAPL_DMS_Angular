// src\app\core\services\dealer-employee-rights.service.ts
// 25.12.2026 Employee Rights (/employee-rights) - API: DealerEmployeeRightsController (api/menu-rights/dealer-employee)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DeLocation { code: string; name: string; employees: number; }
export interface DeEmployee {
  employeeId: number; employeeCode: string; name: string; locationCode?: string | null; designation?: string | null;
  isActive: boolean; canLogin: boolean; hasOwnRights: boolean;
}
export interface DePage {
  subMenuId: number; menuName: string; pathName?: string | null; moduleName?: string | null;
  /** 02.01.2027 sub-page of this page (3rd level) - shown indented under it, like /role-menu-rights */
  parentSubMenuId?: number | null;
  /** actions the dealer has on this page - the most he can give */
  allowed: number;
  permission: number;
  extras: { bit: number; label: string }[];
}
export interface DeGroup { menuId: number; menuName: string; subMenus: DePage[]; }
export interface DeMatrix { employeeId: number; dealerCode: string; hasOwnRights: boolean; groups: DeGroup[]; }

@Injectable({ providedIn: 'root' })
export class DealerEmployeeRightsService {
  private base = `${environment.apiUrl}/menu-rights/dealer-employee`;
  constructor(private http: HttpClient) {}

  dealers(): Observable<any[]> { return this.http.get<any[]>(`${environment.apiUrl}/menu-rights/dealers`); }
  locations(dealerCode?: string | null): Observable<DeLocation[]> {
    return this.http.get<DeLocation[]>(`${this.base}/locations`, { params: this.p({ dealerCode }) });
  }
  employees(dealerCode: string | null | undefined, locationCode?: string | null): Observable<DeEmployee[]> {
    return this.http.get<DeEmployee[]>(`${this.base}/employees`, { params: this.p({ dealerCode, locationCode }) });
  }
  matrix(employeeId: number): Observable<DeMatrix> { return this.http.get<DeMatrix>(`${this.base}/${employeeId}`); }
  save(employeeIds: number[], rights: { menuId: number; subMenuId: number; permission: number }[]): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.base}/save`, { employeeIds, rights });
  }
  reset(employeeId: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.base}/${employeeId}`);
  }

  private p(o: Record<string, string | null | undefined>): HttpParams {
    let p = new HttpParams();
    Object.entries(o).forEach(([k, v]) => { if (v) p = p.set(k, v); });
    return p;
  }
}
