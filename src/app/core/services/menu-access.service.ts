// src\app\core\services\menu-access.service.ts
// 25.12.2026 Action-level rights. Rights = one bit set per page (MenuMaster SubMenuId):
//   View 1, Add 2, Edit 4, Delete 8, Print 16, Export 32, Import 64, Approve 128, Reject 256, Job Search 512,
//   Dispatch 1024, Verify 2048. Each page offers only its own actions (GET menu-rights/action-catalog).
// SuperAdmin / Admin: everything. Dealers AND BG employees / location logins: what Role Menu Rights gives them
// (before 25.12.2026 BG employees had every button). The API checks the same rights on every call
// (MenuRightsFilter) - hiding a button here is only for the user's convenience.
import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRouteSnapshot, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, shareReplay, tap } from 'rxjs/operators';
import { StorageService } from './storage';
import { environment } from '../../../environments/environment';

export enum MenuPermissionBit {
  View = 1,
  Create = 2,
  Edit = 4,
  Delete = 8,
  Print = 16,
  /** @deprecated old name of Print/Excel - Excel downloads now use Export */
  Download = 16,
  Export = 32,
  Import = 64,
  Approve = 128,
  Reject = 256,
  JobSearch = 512,
  Dispatch = 1024,
  Verify = 2048
}

/** actions of a page that is not in the catalog: the old five + Export */
const DEFAULT_MASK = 1 | 2 | 4 | 8 | 16 | 32;

@Injectable({ providedIn: 'root' })
export class MenuAccessService {
  private baseUrl = environment.apiUrl;
  private pageMasks = new Map<number, number>();
  /** 25.12.2026 page-specific buttons with their own right: SubMenuId -> [{ bit, label }] */
  private pageExtras = new Map<number, { bit: number; label: string }[]>();
  extrasOf(subMenuId: number): { bit: number; label: string }[] { return this.pageExtras.get(Number(subMenuId)) || []; }
  private catalog$?: Observable<void>;

  constructor(
    private storageService: StorageService,
    private http: HttpClient,
    private router: Router
  ) {}

  /** Dealer employee logins use Employee Master access; other non-admin roles follow Role Menu Rights. */
  isRestrictedRole(): boolean {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    return role !== 'superadmin' && role !== 'admin' && !this.storageService.isDealerEmployeeLogin();
  }

  /** combined bits of all rights rows of this page (two roles / legacy duplicates are OR-ed) */
  permissionOf(subMenuId: number): number {
    const rights = this.storageService.getMenuRights();
    if (!Array.isArray(rights)) return 0;
    return rights.filter((r: any) => Number(r?.subMenuId) === Number(subMenuId))
      .reduce((acc: number, r: any) => acc | (Number(r?.permission) || 0), 0);
  }

  /** actions the page offers (catalog); unknown pages: old five + Export */
  available(subMenuId: number): number {
    return (this.pageMasks.get(Number(subMenuId)) ?? DEFAULT_MASK) | MenuPermissionBit.View;
  }

  /** a new action asked on a page that does not offer it falls back to the right that covered it before (same as the API) */
  private fallback(bit: number): number {
    switch (bit) {
      case MenuPermissionBit.Export: return MenuPermissionBit.Print | MenuPermissionBit.Export;
      case MenuPermissionBit.Import: return MenuPermissionBit.Create | MenuPermissionBit.Import;
      case MenuPermissionBit.Approve: case MenuPermissionBit.Reject: case MenuPermissionBit.Verify: case MenuPermissionBit.Dispatch:
        return MenuPermissionBit.Edit | bit;
      case MenuPermissionBit.JobSearch: return MenuPermissionBit.View | MenuPermissionBit.JobSearch;
      default: return bit;
    }
  }

  /** true when the user may do ANY ONE of the given bits on the page */
  can(subMenuId: number, anyOf: number): boolean {
    if (!this.isRestrictedRole()) return true;
    const perm = this.permissionOf(subMenuId);
    if ((perm & MenuPermissionBit.View) === 0) return false;
    const avail = this.available(subMenuId);
    for (let bit = 1; bit > 0 && bit <= (1 << 30); bit <<= 1) {   // standard actions + page-specific extras
      if ((anyOf & bit) === 0) continue;
      const test = (avail & bit) !== 0 ? bit : this.fallback(bit);
      if ((perm & test) !== 0) return true;
    }
    return false;
  }

  hasPermission(subMenuId: number, bit: MenuPermissionBit): boolean { return this.can(subMenuId, bit); }
  canView(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.View); }
  canCreate(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Create); }
  canEdit(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Edit); }
  canDelete(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Delete); }
  canPrint(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Print); }
  /** Excel / download (kept for the pages that already call it) */
  canDownload(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Export | MenuPermissionBit.Print); }
  canExport(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Export); }
  canImport(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Import); }
  canApprove(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Approve); }
  canReject(subMenuId: number): boolean { return this.can(subMenuId, MenuPermissionBit.Reject); }

  /** MenuMaster SubMenuId of the page on screen (route data[0]); 0 outside Role Menu Rights */
  currentMenuId(): number {
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let id = 0;
    while (r) {
      const d = r.data as any;
      const v = Number(d?.[0] ?? d?.['0']);
      if (!isNaN(v) && v > 0) id = v;
      r = r.firstChild;
    }
    return id;
  }

  canHere(anyOf: number): boolean { return this.can(this.currentMenuId(), anyOf); }

  /** the per-page action catalog, loaded once per session */
  loadCatalog(): Observable<void> {
    if (!this.catalog$) {
      this.catalog$ = this.http.get<any>(`${this.baseUrl}/menu-rights/action-catalog`).pipe(
        tap(c => (c?.pages || []).forEach((p: any) => {
          this.pageMasks.set(Number(p.subMenuId), Number(p.mask) || 0);
          if (p.extras?.length) this.pageExtras.set(Number(p.subMenuId), p.extras.map((e: any) => ({ bit: Number(e.bit), label: String(e.label) })));
        })),
        map(() => void 0),
        catchError(() => of(void 0)),
        shareReplay(1)
      );
    }
    return this.catalog$;
  }

  getMenuRightsForDealer(dealerCode: string): Observable<any[]> {
    return this.http.get<any[]>(
      `${this.baseUrl}/menu-rights/${encodeURIComponent(dealerCode)}`
    );
  }

  /**
   * The logged-in user's effective rights (what the API checks), stored for the guard and the buttons.
   * Falls back to the dealer endpoint on an older API.
   */
  refreshMenuRights(): Observable<void> {
    this.loadCatalog().subscribe();
    return this.http.get<{ fullAccess: boolean; rights: { subMenuId: number; permission: number }[] }>(`${this.baseUrl}/menu-rights/my`).pipe(
      tap(res => this.storageService.setMenuRights(res?.fullAccess ? [] : (res?.rights || []))),
      map(() => void 0),
      catchError((error: HttpErrorResponse) => {
        const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
        const dealerCode = this.storageService.getDealerCode();
        if (error.status !== 404 || role !== 'dealer' || !dealerCode) {
          return throwError(() => error);
        }
        return this.getMenuRightsForDealer(dealerCode).pipe(
          tap((menuGroups: any[]) => {
            const flat = (menuGroups || []).flatMap((g: any) =>
              (g.subMenus || []).map((s: any) => ({ subMenuId: s.subMenuId, permission: s.permission })));
            this.storageService.setMenuRights(flat);
          }),
          map(() => void 0)
        );
      })
    );
  }
}
