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
    subMenuId = this.effectiveId(subMenuId);   // 29.12.2026 on a sub-screen, the page's checks use the screen's own row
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

  /**
   * 29.12.2026 sub-screens with their own rights row (MenuMaster.IsScreen, from the action catalog): an add / edit /
   * detail / print route of a page is matched by page id (route data[0]) + its route path. Not matched = the page's row.
   */
  private screens: { id: number; parentId: number; path: string }[] = [];
  private normPath(p: string | null | undefined): string { return '/' + String(p ?? '').trim().replace(/^\/+|\/+$/g, '').toLowerCase(); }
  screenIdFor(parentId: number, routePath: string): number {
    const p = this.normPath(routePath);
    return this.screens.find(s => s.parentId === Number(parentId) && s.path === p)?.id || 0;
  }
  /** page id (data[0]) and full route path of a chain of route snapshots (root .. leaf) */
  private infoOf(chain: ActivatedRouteSnapshot[]): { id: number; path: string } {
    let id = 0; const parts: string[] = [];
    for (const r of chain) {
      const d = r.data as any;
      const v = Number(d?.[0] ?? d?.['0']);
      if (!isNaN(v) && v > 0) id = v;
      const p = r.routeConfig?.path;
      if (p) parts.push(p);
    }
    return { id, path: parts.join('/') };
  }
  private currentChain(): ActivatedRouteSnapshot[] {
    const chain: ActivatedRouteSnapshot[] = [];
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (r) { chain.push(r); r = r.firstChild; }
    return chain;
  }
  /** page + screen on display now (screenId 0 = the page itself) */
  currentScreen(): { parentId: number; screenId: number } {
    const i = this.infoOf(this.currentChain());
    return { parentId: i.id, screenId: i.id ? this.screenIdFor(i.id, i.path) : 0 };
  }
  /** a check written for the page (e.g. canEdit(77)) uses the screen's row when that screen of the page is open */
  effectiveId(subMenuId: number): number {
    const c = this.currentScreen();
    return c.screenId && c.parentId === Number(subMenuId) ? c.screenId : Number(subMenuId);
  }
  /** rights row of a route being opened (guard): the screen's own row, else the page's */
  menuIdOf(route: ActivatedRouteSnapshot): number {
    const i = this.infoOf(route.pathFromRoot);
    return (i.id && this.screenIdFor(i.id, i.path)) || i.id;
  }

  /** MenuMaster SubMenuId of the page on screen (route data[0], or its sub-screen); 0 outside Role Menu Rights */
  currentMenuId(): number {
    const c = this.currentScreen();
    return c.screenId || c.parentId;
  }

  canHere(anyOf: number): boolean { return this.can(this.currentMenuId(), anyOf); }

  /**
   * 29.12.2026 every screen of a page: routes with the same page id (route data[0]) - list, add, edit, detail pages
   * such as /parts-inward/:invoiceNo. They all use this page's row in Role Menu Rights / Employee Rights.
   */
  private routeMap?: Map<number, string[]>;
  pathsOf(subMenuId: number, exceptPath?: string | null): string[] {
    if (!this.routeMap) {
      const map = new Map<number, string[]>();
      const walk = (routes: any[] | undefined, prefix: string) => (routes || []).forEach(r => {
        const full = [prefix, r.path].filter(x => x).join('/');
        const v = Number(r.data?.[0] ?? r.data?.['0']);
        if (!isNaN(v) && v > 0 && r.path !== undefined && !r.redirectTo) {
          const list = map.get(v) || [];
          if (!list.includes('/' + full)) list.push('/' + full);
          map.set(v, list);
        }
        walk(r.children, full);
      });
      walk(this.router.config as any[], '');
      this.routeMap = map;
    }
    const norm = (p: string) => '/' + String(p || '').replace(/^\/+/, '').toLowerCase();
    const skip = exceptPath ? norm(exceptPath) : '';
    // screens with their own row are listed as rows, not here
    return (this.routeMap.get(Number(subMenuId)) || []).filter(p => norm(p) !== skip && !this.screens.some(x => x.path === this.normPath(p)));
  }

  /** the per-page action catalog, loaded once per session */
  loadCatalog(): Observable<void> {
    if (!this.catalog$) {
      this.catalog$ = this.http.get<any>(`${this.baseUrl}/menu-rights/action-catalog`).pipe(
        tap(c => {
          (c?.pages || []).forEach((p: any) => {
            this.pageMasks.set(Number(p.subMenuId), Number(p.mask) || 0);
            if (p.extras?.length) this.pageExtras.set(Number(p.subMenuId), p.extras.map((e: any) => ({ bit: Number(e.bit), label: String(e.label) })));
          });
          // 29.12.2026 sub-screens with their own rights row
          this.screens = (c?.screens || []).map((x: any) => ({ id: Number(x.subMenuId), parentId: Number(x.parentId), path: this.normPath(x.path) }));
        }),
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
