import { Injectable } from '@angular/core';
import { MENU } from '../../layouts/sidebar/menu';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { StorageService } from './storage';
import { MenuItem } from '../../layouts/sidebar/menu.model';
import { MenuAccessService } from './menu-access.service';
import { Router } from '@angular/router';

@Injectable({
  providedIn: 'root',
})
export class MenuService {

  private baseURL = environment.apiUrl;

  activeMenuModule = 'ShowRoom';
  private activeModuleSource = new BehaviorSubject<string>(this.activeMenuModule);
  activeModule$ = this.activeModuleSource.asObservable();

  private menuSource = new BehaviorSubject<any[]>([]);
  menu$ = this.menuSource.asObservable();

  private sidebarMenuSource = new BehaviorSubject<MenuItem[]>([]);
  sidebarMenu$ = this.sidebarMenuSource.asObservable();

  constructor(private httpClient: HttpClient,
    private storageService: StorageService,
    private menuAccess: MenuAccessService,
    private router: Router
  ) {
    this.activeMenuModule = this.storageService.getSelectedModule() || 'ShowRoom';
    this.activeModuleSource.next(this.activeMenuModule);
  }

  filterMenu(module: string) {
    this.activeMenuModule = module;
    this.storageService.setSelectedModule(module);
    this.activeModuleSource.next(module);
  }

  // ------------------------------------------------------------------ 25.12.2026 module tabs follow the page rights
  /** order used to pick the landing tab after login */
  static readonly MODULES = ['ShowRoom', 'WorkShop', 'Account', 'Support'];

  private moduleKey(v: any): string { return (v ?? '').toString().toLowerCase().replace(/[^a-z]/g, ''); }

  /** SuperAdmin / Admin see every tab and page - nothing below applies to them.
   *  (Not hasFullAccessRole(): that also returns true for some employee logins.) */
  get hasFullAccess(): boolean {
    const r = this.moduleKey(this.storageService.getRole());
    return r === 'superadmin' || r === 'admin';
  }

  /** employee logins: only the pages they were given, no default dashboard.
   *  The stored role of an employee is his category role (Service, Sales ...) or "Employee",
   *  so the login data decides: an employee code without a BG employee code = dealer employee. */
  get isEmployeeLogin(): boolean {
    const r = this.moduleKey(this.storageService.getRole());
    if (r === 'employee' || r === 'bgemployee') return true;
    if (r === 'dealer' || this.hasFullAccess) return false;
    const u: any = this.storageService.getUser?.() ?? {};
    return !!u?.employeeCode && !u?.bgEmployeeCode;
  }

  /** links of the pages this login has in a module (sidebar menu from the API, already filtered by rights) */
  pagesOf(module: string): string[] {
    const want = this.moduleKey(module);
    const out: string[] = [];
    const walk = (items: any[], inherited: string | null) => {
      for (const it of items ?? []) {
        const mod = it.module || inherited;
        if (it.link && !it.isTitle && this.moduleKey(mod) === want && !out.includes(it.link)) out.push(it.link);
        if (Array.isArray(it.subItems) && it.subItems.length) walk(it.subItems, mod);
      }
    };
    walk(this.sidebarMenuSource.value, null);
    // other logins keep the module dashboard ('/') as before
    if (!this.isEmployeeLogin && want !== 'support' && !out.includes('/')) out.unshift('/');
    return out;
  }

  /** can this login open the tab? Support tickets stay open to dealers / BG users; an employee needs a page in every tab */
  canOpenModule(module: string): boolean {
    if (this.hasFullAccess) return true;
    if (this.moduleKey(module) === 'support' && !this.isEmployeeLogin) return true;
    return this.pagesOf(module).length > 0;
  }

  /** where to go when the tab is opened: its dashboard if the login has it, else its first page */
  landingOf(module: string): string {
    if (this.hasFullAccess) return '/';
    const pages = this.pagesOf(module);
    return pages.includes('/') ? '/' : (pages[0] ?? '/');
  }

  /**
   * after login / menu load: an employee lands on the first tab he has pages in (ShowRoom, WorkShop, Account, Support)
   * and on its first page when he does not have that tab's dashboard.
   */
  applyLanding(): void {
    if (this.hasFullAccess) return;
    let module = this.activeMenuModule;
    // employees: first tab with a page (ShowRoom, WorkShop, Account, Support); others never land on Support
    const usable = (m: string) => (this.isEmployeeLogin || this.moduleKey(m) !== 'support') && this.pagesOf(m).length > 0;
    if (!usable(module)) {
      const first = MenuService.MODULES.find(usable);
      if (!first) return;   // no page at all - nothing to switch to
      module = first;
      this.filterMenu(module);
    }
    const path = (this.router.url || '/').split(/[?#]/, 1)[0];
    if (path === '/' || path === '') {
      const target = this.landingOf(module);
      if (target !== '/') this.router.navigateByUrl(target);
    }
  }

  getMenu() {
    return this.httpClient.get(`${this.baseURL}/menu`);
  }

  setSidebarMenu(items: MenuItem[]): void {
    this.sidebarMenuSource.next(items);
  }

  getMyAccess(): Observable<{ roleId?: string; groups: any[] }> {
    return this.httpClient.get<{ roleId?: string; groups: any[] }>(`${this.baseURL}/menu/my-access`);
  }


  loadMyAccess(): Observable<any[]> {
    return this.getMyAccess().pipe(
      map(res => res?.groups ?? []),
      tap(groups => this.menuSource.next(groups)),
      // 25.12.2026 store the real page rights ({ subMenuId, permission }) - not the menu groups - so the page guard and the
      // buttons follow this login's rights (location role, or the employee's own rights given on /employee-rights)
      switchMap(groups => this.menuAccess.refreshMenuRights().pipe(map(() => groups))),
      catchError(err => {
        console.error('Failed to load menu access', err);
        this.menuSource.next([]);
        this.storageService.setMenuRights([]);
        return of([]);
      })
    );
  }

  resetMenu() {
    this.menuSource.next([]);
    this.sidebarMenuSource.next([]);
    this.activeModuleSource.next('ShowRoom');
    this.storageService.clear();
  }
}