// src\app\core\services\role-menu-rights.service.ts
//
// Role-wise Menu Rights (table: RoleWiseMenuRights)
// ---------------------------------------------------------------------------
// API (DMS_BAPL MenuRightsController - same tree/save logic as the dealer
// "Menu Right" screen, keyed directly by RoleId):
//   GET  {apiUrl}/menu-rights/role/{roleId}  -> RoleMenuGroup[] (full MenuMaster
//        tree, grouped by MenuMaster.parentMenuId, permission 0 = not granted)
//   POST {apiUrl}/menu-rights/role/save      -> { success, message }
//        body { roleId, rights: [{ menuId, subMenuId, permission }] }
//        Server re-derives MenuId from MenuMaster and removes duplicate rows.
// Roles list: GET {apiUrl}/role (RoleService.getRoles)
//
// Permission bitmask: View=1, Create=2, Edit=4, Delete=8, Print=16, 25.12.2026: Export=32, Import=64, Approve=128,
// Reject=256, Job Search=512, Dispatch=1024, Verify=2048. Each page offers only its own actions (GET action-catalog).
// ---------------------------------------------------------------------------
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DesignationModel } from '../../ViewModels/models/DesignationModel';

export interface RoleSubMenuRight {
  subMenuId: number;
  menuName: string;
  pathName?: string | null;
  moduleName?: string | null;
  serialNo?: number | null;
  permission: number;
  /** 19.12.2026 set on a sub-page (3rd level): the page it sits under */
  parentSubMenuId?: number | null;
  /** 02.01.2027 false = hidden from the sidebar for everyone */
  isActive?: boolean;
}

export interface RoleMenuGroup {
  menuId: number;
  menuName: string;
  moduleName?: string | null;
  serialNo?: number | null;
  isActive?: boolean;   // 02.01.2027
  subMenus: RoleSubMenuRight[];
}

export interface SaveRoleMenuRightsRequest {
  roleId: string;
  rights: { menuId: number; subMenuId: number; permission: number }[];
}

export interface RoleEmployee {
  employeeId: number;
  employeeCode?: string | null;
  name: string;
  email?: string | null;
  designationName?: string | null;
  departmentName?: string | null;
  isActive: boolean;
  hasOwnRights: boolean;
}

export interface EmployeeMatrix {
  employeeId: number;
  hasOwnRights: boolean;
  hasDesignationRights?: boolean;
  tableReady: boolean;
  groups: RoleMenuGroup[];
}

export interface DesignationMatrix {
  designationId: number;
  hasOwnRights: boolean;
  tableReady: boolean;
  groups: RoleMenuGroup[];
}

/** 25.12.2026 action-level rights */
export interface ActionCatalog {
  actions: { bit: number; key: string; label: string }[];
  /** actions of a page that is not in the catalog */
  defaultMask: number;
  pages: { subMenuId: number; path: string; mask: number; extras?: { bit: number; label: string }[] }[];
}

export interface ApiResult {
  success: boolean;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class RoleMenuRightsService {
  private baseUrl = `${environment.apiUrl}/menu-rights/role`;

  constructor(private http: HttpClient) {}

  /** 25.12.2026 every action, and per page the actions it really has (API: GET menu-rights/action-catalog) */
  getActionCatalog(): Observable<ActionCatalog> {
    return this.http.get<ActionCatalog>(`${environment.apiUrl}/menu-rights/action-catalog`);
  }

  getMatrix(roleId: string): Observable<RoleMenuGroup[]> {
    return this.http.get<RoleMenuGroup[]>(`${this.baseUrl}/${encodeURIComponent(roleId)}`);
  }

  save(payload: SaveRoleMenuRightsRequest): Observable<ApiResult> {
    return this.http.post<ApiResult>(`${this.baseUrl}/save`, payload);
  }

  // ---- 27.11.2026 employee-wise rights (API: EmployeeMenuRightsController, table BgEmployeeMenuRight)
  private empUrl = `${environment.apiUrl}/menu-rights/employee`;

  getRoleEmployees(roleId: string, designationId?: number | null): Observable<{ tableReady: boolean; data: RoleEmployee[] }> {
    const params = designationId == null ? { roleId } : { roleId, designationId: String(designationId) };
    return this.http.get<{ tableReady: boolean; data: RoleEmployee[] }>(`${this.empUrl}/list`, { params });
  }

  getEmployeeMatrix(employeeId: number, roleId: string): Observable<EmployeeMatrix> {
    return this.http.get<EmployeeMatrix>(`${this.empUrl}/${employeeId}`, { params: { roleId } });
  }

  /** Same rights for one or several employees */
  saveEmployees(employeeIds: number[], rights: { menuId: number; subMenuId: number; permission: number }[]): Observable<ApiResult> {
    return this.http.post<ApiResult>(`${this.empUrl}/save`, { employeeId: 0, employeeIds, rights });
  }

  resetEmployeeToRole(employeeId: number): Observable<ApiResult> {
    return this.http.delete<ApiResult>(`${this.empUrl}/${employeeId}`);
  }

  // ---- BG employee designation defaults
  private designationUrl = `${environment.apiUrl}/menu-rights/designation`;

  getDesignations(): Observable<DesignationModel[]> {
    return this.http.get<DesignationModel[]>(`${this.designationUrl}/list`);
  }

  getDesignationMatrix(designationId: number, roleId: string): Observable<DesignationMatrix> {
    return this.http.get<DesignationMatrix>(
      `${this.designationUrl}/${designationId}`,
      { params: { roleId } }
    );
  }

  saveDesignation(designationId: number, rights: { menuId: number; subMenuId: number; permission: number }[]): Observable<ApiResult> {
    return this.http.post<ApiResult>(`${this.designationUrl}/save`, { designationId, rights });
  }

  resetDesignationToRole(designationId: number): Observable<ApiResult> {
    return this.http.delete<ApiResult>(`${this.designationUrl}/${designationId}`);
  }
}
