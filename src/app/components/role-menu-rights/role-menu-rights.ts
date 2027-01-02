// src\app\components\role-menu-rights\role-menu-rights.ts
// Role-wise Menu Rights - two tabs:
//   Role Rights    : tick what a role can do on every page (RoleWiseMenuRights)
//   Menus & Pages  : create / edit / delete menus and pages (MenuMaster) and pick roles per page
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';
import { forkJoin } from 'rxjs';
import { RoleService } from '../../core/services/Deptrole';
import { RoleModel } from '../../ViewModels/RoleModel';
import {
  RoleEmployee, RoleMenuGroup, RoleMenuRightsService, RoleSubMenuRight
} from '../../core/services/role-menu-rights.service';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { MenuMasterPanel } from './menu-master-panel/menu-master-panel';
import { MenuMasterService } from '../../core/services/menu-master.service';
import { DesignationModel } from '../../ViewModels/models/DesignationModel';

export const PERM = {
  View: 1, Create: 2, Edit: 4, Delete: 8, Print: 16,
  // 25.12.2026 page-specific actions
  Export: 32, Import: 64, Approve: 128, Reject: 256, JobSearch: 512, Dispatch: 1024, Verify: 2048
} as const;

/** 25.12.2026 all actions; the columns shown are only those that at least one listed page really has */
const PERMISSION_BITS = [
  { label: 'View', value: PERM.View },
  { label: 'Add', value: PERM.Create },
  { label: 'Edit', value: PERM.Edit },
  { label: 'Delete', value: PERM.Delete },
  { label: 'Print', value: PERM.Print },
  { label: 'Export', value: PERM.Export },
  { label: 'Import', value: PERM.Import },
  { label: 'Approve', value: PERM.Approve },
  { label: 'Reject', value: PERM.Reject },
  { label: 'Job Search', value: PERM.JobSearch },
  { label: 'Dispatch', value: PERM.Dispatch },
  { label: 'Verify', value: PERM.Verify }
];
/** actions of a page that is not in the catalog (the old five + Export) */
const DEFAULT_MASK = PERM.View | PERM.Create | PERM.Edit | PERM.Delete | PERM.Print | PERM.Export;

type ModuleFilter = 'all' | 'showroom' | 'workshop' | 'account' | 'common';

interface ViewGroup extends RoleMenuGroup {
  expanded: boolean;
  visibleSubs: RoleSubMenuRight[];
}

@Component({
  selector: 'app-role-menu-rights',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbDropdownModule, MenuMasterPanel],
  templateUrl: './role-menu-rights.html',
  styleUrl: './role-menu-rights.scss'
})
export class RoleMenuRights implements OnInit {
  tab: 'rights' | 'menus' = 'rights';
  roles: RoleModel[] = [];
  rightsRoles: RoleModel[] = [];
  selectedRoleId = '';
  private previousSelectedRoleId = '';
  copyFromRoleId = '';

  // 27.11.2026 employee-wise rights: employees of the selected role (BG Employee Master)
  roleEmployees: RoleEmployee[] = [];
  /** 27.11.2026 several employees can be ticked - the same rights are saved for all of them */
  selectedEmployeeIds: number[] = [];
  employeeHasOwnRights = false;
  employeeUsesDesignationRights = false;
  employeeTableReady = true;
  employeeSearch = '';

  bgDesignations: DesignationModel[] = [];
  selectedDesignationId: number | null = null;
  private previousSelectedDesignationId: number | null = null;
  designationHasOwnRights = false;
  designationTableReady = true;

  groups: ViewGroup[] = [];              // full tree for the selected role
  private original = new Map<number, number>(); // subMenuId -> permission as loaded

  /** 25.12.2026 columns actually offered by the listed pages (see visibleBits) */
  readonly allPermissionBits = PERMISSION_BITS;
  permissionBits = PERMISSION_BITS;
  readonly allBits = PERMISSION_BITS.reduce((m, b) => m | b.value, 0);
  /** 25.12.2026 SubMenuId -> actions that page really has (from the API catalog); default for pages not listed */
  private pageMasks = new Map<number, number>();
  actionCatalogLoaded = false;
  /** 25.12.2026 page-specific buttons (Service Schedule, PDI Checklist, Insurance ...) per page */
  private pageExtras = new Map<number, { bit: number; label: string }[]>();
  extras(s: RoleSubMenuRight): { bit: number; label: string }[] { return this.pageExtras.get(s.subMenuId) || []; }
  /** show the "Page buttons" column only when a listed page has such buttons */
  get anyExtras(): boolean { return this.visibleSubs().some(s => this.extras(s).length > 0); }
  toggleExtra(s: RoleSubMenuRight, bit: number): void {
    s.permission = (s.permission & bit) ? s.permission & ~bit : s.permission | bit | PERM.View;
    if (this.assignedOnly) this.applyFilters();
  }
  private defaultMask: number = DEFAULT_MASK;

  /** actions this page offers - only these get a checkbox, only these are saved */
  avail(s: RoleSubMenuRight): number {
    return (this.pageMasks.get(s.subMenuId) ?? this.defaultMask) | PERM.View;
  }
  offers(s: RoleSubMenuRight, bit: number): boolean { return (this.avail(s) & bit) === bit; }

  search = '';
  moduleFilter: ModuleFilter = 'all';
  assignedOnly = true;
  readonly moduleOptions: { key: ModuleFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'showroom', label: 'ShowRoom' },
    { key: 'workshop', label: 'WorkShop' },
    { key: 'account', label: 'Account' },
    { key: 'common', label: 'Common' }
  ];

  constructor(
    private roleService: RoleService,
    private rightsService: RoleMenuRightsService,
    private toast: ToastService,
    private loader: LoaderService,
    private menuAccess: MenuAccessService,
    private menuMaster: MenuMasterService
  ) {}

  /** 02.01.2027 Active / Inactive menu (page or group): saved at once, for all roles; an inactive menu is hidden
   *  from the sidebar for everyone (SuperAdmin too). Rights stay as they are. */
  activeBusy = new Set<number>();
  isMenuActive(m: { isActive?: boolean }): boolean { return m?.isActive !== false; }
  toggleMenuActive(id: number, m: { isActive?: boolean; menuName: string }, event?: Event): void {
    event?.stopPropagation();
    if (!id || this.activeBusy.has(id)) return;
    const next = !this.isMenuActive(m);
    this.activeBusy.add(id);
    this.menuMaster.setActive(id, next).subscribe({
      next: () => {
        this.activeBusy.delete(id);
        // same menu can appear in several places (group row / page row) - update all
        for (const g of (this.groups || []) as any[]) {
          if (g.menuId === id) g.isActive = next;
          for (const sub of (g.subMenus || [])) if (sub.subMenuId === id) sub.isActive = next;
        }
        m.isActive = next;
        this.toast.show(next ? `${m.menuName} is active - shown in the sidebar.` : `${m.menuName} is inactive - hidden from the sidebar for all users.`,
          { classname: next ? 'bg-success text-white' : 'bg-warning text-dark', delay: 3500 });
      },
      error: err => {
        this.activeBusy.delete(id);
        this.toastError(err?.error?.message || 'Could not change the menu status.');
      }
    });
  }

  /** 29.12.2026 other screens of this page (add / edit / detail) - the same rights row applies to them */
  otherScreens(s: RoleSubMenuRight): string[] { return s?.pathName ? this.menuAccess.pathsOf(s.subMenuId, s.pathName) : []; }

  ngOnInit(): void {
    // 25.12.2026 which actions each page really has
    this.rightsService.getActionCatalog().subscribe({
      next: c => {
        this.pageMasks = new Map((c?.pages || []).map(p => [Number(p.subMenuId), Number(p.mask) || 0]));
        this.pageExtras = new Map((c?.pages || []).filter((p: any) => p.extras?.length)
          .map((p: any) => [Number(p.subMenuId), p.extras.map((e: any) => ({ bit: Number(e.bit), label: String(e.label) }))]));
        if (c?.defaultMask) this.defaultMask = Number(c.defaultMask);
        this.actionCatalogLoaded = true;
        this.applyFilters();
      },
      error: () => { /* old API: every page keeps the five old rights */ this.defaultMask = PERM.View | PERM.Create | PERM.Edit | PERM.Delete | PERM.Print; }
    });
    this.loader.show();
    this.roleService.getRoles().subscribe({
      next: roles => {
        this.roles = (roles || []).slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
        this.loader.hide();
      },
      error: err => {
        this.loader.hide();
        console.error(err);
        this.toastError('Failed to load roles.');
      }
    });
    this.roleService.getMenuRightsRoles().subscribe({
      next: roles => {
        this.rightsRoles = (roles || []).slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      },
      error: err => {
        console.error(err);
        this.toastError('Failed to load Role Menu Rights roles.');
      }
    });
    this.rightsService.getDesignations().subscribe({
      next: designations => {
        this.bgDesignations = (designations || [])
          .filter(d => d.isActive)
          .slice()
          .sort((a, b) => (a.designationName || '').localeCompare(b.designationName || ''));
      },
      error: err => {
        console.error(err);
        this.toastError('Failed to load BG employee designations.');
      }
    });
  }

  // ---------------------------------------------------------------- loading
  onRoleChange(): void {
    if (this.isDirty && !confirm('You have unsaved changes. Discard them?')) {
      this.selectedRoleId = this.previousSelectedRoleId;
      return;
    }
    this.previousSelectedRoleId = this.selectedRoleId;
    this.copyFromRoleId = '';
    this.selectedEmployeeIds = [];
    this.selectedDesignationId = null;
    this.previousSelectedDesignationId = null;
    this.designationHasOwnRights = false;
    this.employeeHasOwnRights = false;
    this.employeeUsesDesignationRights = false;
    this.roleEmployees = [];
    if (!this.selectedRoleId) {
      this.groups = [];
      this.original.clear();
      return;
    }

    this.loadMatrix(this.selectedRoleId, true);
    this.loadRoleEmployees();
  }

  onDesignationChange(): void {
    if (this.isDirty && !confirm('You have unsaved changes. Discard them?')) {
      this.selectedDesignationId = this.previousSelectedDesignationId;
      return;
    }
    this.previousSelectedDesignationId = this.selectedDesignationId;
    this.selectedEmployeeIds = [];
    this.employeeSearch = '';
    this.designationHasOwnRights = false;
    this.employeeHasOwnRights = false;
    this.employeeUsesDesignationRights = false;
    this.loadRoleEmployees();
    if (this.selectedDesignationId == null) {
      this.loadMatrix(this.selectedRoleId, true);
      return;
    }
    this.loadDesignationMatrix(this.selectedDesignationId);
  }

  private loadDesignationMatrix(designationId: number): void {
    this.loader.show();
    this.rightsService.getDesignationMatrix(designationId, this.selectedRoleId).subscribe({
      next: res => {
        this.groups = this.normalise(res?.groups || []);
        this.original = new Map(this.allSubs().map(s => [s.subMenuId, s.permission]));
        this.designationHasOwnRights = !!res?.hasOwnRights;
        this.designationTableReady = res?.tableReady !== false;
        this.employeeHasOwnRights = false;
        this.employeeUsesDesignationRights = false;
        this.applyFilters();
        this.loader.hide();
      },
      error: err => {
        this.loader.hide();
        console.error(err);
        this.toastError(err?.error?.message || 'Failed to load designation rights.');
      }
    });
  }

  resetDesignationToRole(): void {
    if (this.selectedDesignationId == null) return;
    const name = this.selectedDesignationName;
    if (!confirm(`Remove the own rights of "${name}"? It will use the BgEmployee role rights again.`)) return;
    this.loader.show();
    this.rightsService.resetDesignationToRole(this.selectedDesignationId).subscribe({
      next: () => {
        this.loader.hide();
        this.toast.show('Designation now uses the role rights.', { classname: 'bg-success text-white', delay: 3000 });
        this.loadDesignationMatrix(this.selectedDesignationId!);
      },
      error: err => {
        this.loader.hide();
        this.toastError(err?.error?.message || 'Failed to reset designation rights.');
      }
    });
  }

  // ---------------------------------------------------------------- employees (27.11.2026)
  private loadRoleEmployees(): void {
    const roleId = this.selectedRoleId;
    const designationId = this.selectedDesignationId;
    this.rightsService.getRoleEmployees(roleId, designationId).subscribe({
      next: res => {
        if (roleId !== this.selectedRoleId || designationId !== this.selectedDesignationId) return;
        this.roleEmployees = res?.data || [];
        this.employeeTableReady = res?.tableReady !== false;
      },
      error: err => {
        if (roleId !== this.selectedRoleId || designationId !== this.selectedDesignationId) return;
        this.roleEmployees = [];
        console.error(err);
        this.toastError('Failed to load employees for the selected role/designation.');
      }
    });
  }

  get filteredEmployees(): RoleEmployee[] {
    const q = this.employeeSearch.trim().toLowerCase();
    return !q ? this.roleEmployees
      : this.roleEmployees.filter(e =>
        `${e.name} ${e.employeeCode || ''} ${e.designationName || ''} ${e.departmentName || ''} ${e.email || ''}`
          .toLowerCase().includes(q));
  }

  get selectedEmployees(): RoleEmployee[] {
    return this.selectedEmployeeIds
      .map(id => this.roleEmployees.find(e => e.employeeId === id))
      .filter((e): e is RoleEmployee => !!e);
  }

  /** first ticked employee - the grid shows his rights */
  get selectedEmployee(): RoleEmployee | undefined {
    return this.selectedEmployees[0];
  }

  get employeePickerLabel(): string {
    const list = this.selectedEmployees;
    if (!list.length) return this.selectedDesignationId != null
      ? `Rights for all ${this.selectedDesignationName}`
      : 'Role rights (all employees)';
    if (list.length === 1) {
      const employee = list[0];
      const title = [employee.designationName, employee.departmentName].filter(Boolean).join(' — ');
      return `${employee.name} (${employee.employeeCode || ''})${title ? ` · ${title}` : ''}`;
    }
    return `${list.length} employees selected`;
  }

  isEmpSelected(id: number): boolean {
    return this.selectedEmployeeIds.includes(id);
  }

  get allFilteredEmpsSelected(): boolean {
    const f = this.filteredEmployees;
    return f.length > 0 && f.every(e => this.isEmpSelected(e.employeeId));
  }

  toggleEmp(id: number): void {
    const next = this.isEmpSelected(id)
      ? this.selectedEmployeeIds.filter(x => x !== id)
      : [...this.selectedEmployeeIds, id];
    this.setEmployeeSelection(next);
  }

  toggleAllEmps(): void {
    const ids = this.filteredEmployees.map(e => e.employeeId);
    const next = this.allFilteredEmpsSelected
      ? this.selectedEmployeeIds.filter(id => !ids.includes(id))
      : Array.from(new Set([...this.selectedEmployeeIds, ...ids]));
    this.setEmployeeSelection(next);
  }

  clearEmps(): void {
    this.setEmployeeSelection([]);
  }

  /** The grid shows the role rights (nobody ticked) or the first ticked employee's rights. */
  private setEmployeeSelection(next: number[]): void {
    const firstBefore = this.selectedEmployeeIds[0] ?? null;
    const firstAfter = next[0] ?? null;
    if (firstBefore !== firstAfter && this.isDirty && !confirm('You have unsaved changes. Discard them?')) return;
    this.selectedEmployeeIds = next;
    if (firstBefore === firstAfter) return;          // same rights shown - keep the grid (and any ticks)
    this.employeeHasOwnRights = false;
    this.employeeUsesDesignationRights = false;
    if (firstAfter == null && this.selectedDesignationId != null)
      this.loadDesignationMatrix(this.selectedDesignationId);
    else if (firstAfter == null) this.loadMatrix(this.selectedRoleId, true);
    else this.loadEmployeeMatrix(firstAfter);
  }

  private loadEmployeeMatrix(id: number): void {
    this.loader.show();
    this.rightsService.getEmployeeMatrix(id, this.selectedRoleId).subscribe({
      next: res => {
        this.groups = this.normalise(res?.groups || []);
        this.original = new Map(this.allSubs().map(s => [s.subMenuId, s.permission]));
        this.employeeHasOwnRights = !!res?.hasOwnRights;
        this.employeeUsesDesignationRights = !!res?.hasDesignationRights;
        this.employeeTableReady = res?.tableReady !== false;
        this.applyFilters();
        this.loader.hide();
      },
      error: err => {
        this.loader.hide();
        console.error(err);
        this.toastError(err?.error?.message || 'Failed to load the employee rights.');
      }
    });
  }

  /** Remove the own rights of the ticked employees - they get the role rights again. */
  resetEmployeeToRole(): void {
    const emps = this.selectedEmployees.filter(e => e.hasOwnRights);
    if (!emps.length) return;
    const names = emps.length === 1 ? emps[0].name : `${emps.length} employees`;
    if (!confirm(`Remove the own rights of ${names}? They will use their designation/role defaults again.`)) return;
    this.loader.show();
    forkJoin(emps.map(e => this.rightsService.resetEmployeeToRole(e.employeeId))).subscribe({
      next: () => {
        this.loader.hide();
        emps.forEach(e => (e.hasOwnRights = false));
        this.toast.show(`${names} now use their designation/role defaults.`, { classname: 'bg-success text-white', delay: 3000 });
        if (this.selectedEmployee) this.loadEmployeeMatrix(this.selectedEmployee.employeeId);
      },
      error: err => {
        this.loader.hide();
        this.toastError(err?.error?.message || 'Failed to reset the employee rights.');
      }
    });
  }

  get selectedWithOwnRights(): number {
    return this.selectedEmployees.filter(e => e.hasOwnRights).length;
  }

  private loadMatrix(roleId: string, asBaseline: boolean): void {
    this.loader.show();
    this.rightsService.getMatrix(roleId).subscribe({
      next: res => {
        const incoming = this.normalise(res || []);
        if (asBaseline) {
          this.groups = incoming;
          this.original = new Map(this.allSubs().map(s => [s.subMenuId, s.permission]));
        } else {
          // Copy-from: apply the other role's permissions onto the current tree
          const src = new Map(incoming.flatMap(g => g.subMenus).map(s => [s.subMenuId, s.permission]));
          this.allSubs().forEach(s => (s.permission = src.get(s.subMenuId) ?? 0));
          this.toast.show('Rights copied. Review and click Save to apply.', { classname: 'bg-info text-white', delay: 4000 });
        }
        this.applyFilters();
        this.loader.hide();
      },
      error: err => {
        this.loader.hide();
        console.error(err);
        this.toastError('Failed to load menu rights for the role.');
      }
    });
  }

  copyFromRole(): void {
    if (!this.selectedRoleId || !this.copyFromRoleId) return;
    if (this.copyFromRoleId === this.selectedRoleId) {
      this.toast.show('Choose a different role to copy from.', { classname: 'bg-warning text-dark', delay: 3000 });
      return;
    }
    this.loadMatrix(this.copyFromRoleId, false);
  }

  private normalise(res: RoleMenuGroup[]): ViewGroup[] {
    const bySerial = (a: RoleSubMenuRight, b: RoleSubMenuRight) => (a.serialNo ?? 0) - (b.serialNo ?? 0);
    return res
      .map(g => {
        // 19.12.2026 pages first (by order), each followed by its own sub-pages (3rd level)
        const all = (g.subMenus || []).map(s => ({ ...s, permission: Number(s.permission) || 0 }));
        const ids = new Set(all.map(s => s.subMenuId));
        const isChild = (s: RoleSubMenuRight) => !!s.parentSubMenuId && ids.has(s.parentSubMenuId);
        const ordered: RoleSubMenuRight[] = [];
        for (const p of all.filter(s => !isChild(s)).sort(bySerial)) {
          ordered.push(p, ...all.filter(c => isChild(c) && c.parentSubMenuId === p.subMenuId).sort(bySerial));
        }
        return { ...g, subMenus: ordered, expanded: true, visibleSubs: [] as RoleSubMenuRight[] };
      })
      .sort((a, b) => (a.serialNo ?? 0) - (b.serialNo ?? 0));
  }

  // ---------------------------------------------------------------- sub-menus (3rd level)
  /** sub-menus (pages holding sub-pages) whose sub-pages are folded away */
  collapsedSubs = new Set<number>();

  isSubPage(s: RoleSubMenuRight): boolean { return !!s.parentSubMenuId; }

  childrenOf(s: RoleSubMenuRight): RoleSubMenuRight[] {
    return this.allSubs().filter(c => c.parentSubMenuId === s.subMenuId);
  }

  /** a page that holds sub-pages */
  isSubMenu(s: RoleSubMenuRight): boolean { return this.allSubs().some(c => c.parentSubMenuId === s.subMenuId); }

  /** a sub-menu without its own page (no path): only a heading in the sidebar, rights go on its sub-pages */
  isGroupOnly(s: RoleSubMenuRight): boolean { return this.isSubMenu(s) && !s.pathName; }

  isFolded(s: RoleSubMenuRight): boolean { return !!s.parentSubMenuId && this.collapsedSubs.has(s.parentSubMenuId); }

  toggleFold(s: RoleSubMenuRight): void {
    if (this.collapsedSubs.has(s.subMenuId)) this.collapsedSubs.delete(s.subMenuId);
    else this.collapsedSubs.add(s.subMenuId);
  }

  assignedChildren(s: RoleSubMenuRight): number { return this.childrenOf(s).filter(c => c.permission > 0).length; }

  isSubMenuFull(s: RoleSubMenuRight): boolean {
    const list = this.childrenOf(s);
    return list.length > 0 && list.every(c => this.isRowFull(c));
  }

  /** All tick on a sub-menu row: gives / removes every right on its sub-pages */
  toggleSubMenu(s: RoleSubMenuRight): void {
    const full = this.isSubMenuFull(s);
    this.childrenOf(s).forEach(c => (c.permission = full ? 0 : this.allBits));
    if (this.assignedOnly) this.applyFilters();
  }

  // ---------------------------------------------------------------- filters
  applyFilters(): void {
    const q = this.search.trim().toLowerCase();
    this.groups.forEach(g => {
      const byId = new Map(g.subMenus.map(s => [s.subMenuId, s]));
      const match = (s: RoleSubMenuRight): boolean => {
        if (this.assignedOnly && s.permission === 0) return false;
        if (this.moduleFilter !== 'all' && this.moduleKey(s.moduleName) !== this.moduleFilter) return false;
        const parent = s.parentSubMenuId ? byId.get(s.parentSubMenuId) : undefined;
        if (q && !(`${s.menuName} ${s.pathName ?? ''} ${parent?.menuName ?? ''} ${g.menuName}`.toLowerCase().includes(q))) return false;
        return true;
      };
      const hits = new Set(g.subMenus.filter(s => !this.isGroupOnly(s) && match(s)).map(s => s.subMenuId));
      // 19.12.2026 a shown sub-page always brings its sub-menu row along
      g.subMenus.forEach(s => { if (hits.has(s.subMenuId) && s.parentSubMenuId && byId.has(s.parentSubMenuId)) hits.add(s.parentSubMenuId); });
      g.visibleSubs = g.subMenus.filter(s => hits.has(s.subMenuId));
    });
  }

  /** Menus tab changed MenuMaster / rights: refresh the open role (unless the user has unsaved ticks). */
  onMenusChanged(): void {
    if (this.selectedRoleId && !this.isDirty) this.loadMatrix(this.selectedRoleId, true);
  }

  setTab(t: 'rights' | 'menus'): void {
    if (t === 'menus' && this.isDirty && !confirm('You have unsaved rights for this role. Leave them unsaved and open Menus & Pages?')) return;
    this.tab = t;
  }

  setModule(key: ModuleFilter): void {
    this.moduleFilter = key;
    this.applyFilters();
  }

  /** 'ShowRoom', 'show room', '' / null -> 'showroom' / 'common' */
  moduleKey(value?: string | null): ModuleFilter {
    const k = (value ?? '').toString().toLowerCase().replace(/[\s_-]/g, '');
    if (!k) return 'common';
    if (k === 'accounts') return 'account';
    return (['showroom', 'workshop', 'account'].includes(k) ? k : 'common') as ModuleFilter;
  }

  get visibleGroups(): ViewGroup[] {
    return this.groups.filter(g => g.visibleSubs.length > 0);
  }

  // ---------------------------------------------------------------- toggles
  has(s: RoleSubMenuRight, bit: number): boolean {
    return (s.permission & bit) === bit;
  }

  /**
   * Any action right implies View - a page the user cannot open is useless.
   * Removing View removes every right on that row.
   */
  toggle(s: RoleSubMenuRight, bit: number): void {
    if (!this.offers(s, bit)) return;   // 25.12.2026 page has no such action
    if (this.has(s, bit)) {
      s.permission = bit === PERM.View ? 0 : s.permission & ~bit;
    } else {
      s.permission = s.permission | bit | PERM.View;
    }
    if (this.assignedOnly) this.applyFilters();
  }

  isRowFull(s: RoleSubMenuRight): boolean {
    const a = this.avail(s);
    return (s.permission & a) === a;
  }

  toggleRow(s: RoleSubMenuRight): void {
    s.permission = this.isRowFull(s) ? 0 : this.avail(s);
    if (this.assignedOnly) this.applyFilters();
  }

  isGroupFull(g: ViewGroup): boolean {
    const list = g.visibleSubs.filter(s => !this.isGroupOnly(s));
    return list.length > 0 && list.every(s => this.isRowFull(s));
  }

  toggleGroup(g: ViewGroup): void {
    const full = this.isGroupFull(g);
    g.visibleSubs.filter(s => !this.isGroupOnly(s)).forEach(s => (s.permission = full ? 0 : this.avail(s)));
    if (this.assignedOnly) this.applyFilters();
  }

  isColumnFull(bit: number): boolean {
    const subs = this.visibleSubs().filter(s => this.offers(s, bit));
    return subs.length > 0 && subs.every(s => this.has(s, bit));
  }

  /** 25.12.2026 a column is shown only when at least one listed page has that action */
  get visibleBits() {
    const subs = this.visibleSubs();
    return this.allPermissionBits.filter(b => b.value === PERM.View || subs.some(s => this.offers(s, b.value)));
  }

  toggleColumn(bit: number): void {
    const select = !this.isColumnFull(bit);
    this.visibleSubs().filter(s => this.offers(s, bit)).forEach(s => {
      if (select) {
        s.permission = s.permission | bit | PERM.View;
      } else {
        s.permission = bit === PERM.View ? 0 : s.permission & ~bit;
      }
    });
    if (this.assignedOnly) this.applyFilters();
  }

  grantAllActions(): void {
    if (!this.actionCatalogLoaded || !this.selectedRoleId || this.totalPages === 0) return;
    if (this.isGenericEmployeeRole && !this.selectedEmployeeIds.length) return;

    const target = this.selectedDesignationId != null
      ? `designation "${this.selectedDesignationName}"`
      : this.selectedEmployeeIds.length
        ? `${this.selectedEmployeeIds.length} selected employee(s)`
        : `role "${this.selectedRoleName}"`;
    if (!confirm(`Grant all available page actions to ${target}? Click Save to apply these rights.`)) return;

    this.pageSubs().forEach(s => (s.permission = this.avail(s)));
    this.applyFilters();
  }

  expandAll(state: boolean): void {
    this.groups.forEach(g => (g.expanded = state));
  }

  // ---------------------------------------------------------------- summary
  private allSubs(): RoleSubMenuRight[] {
    return this.groups.flatMap(g => g.subMenus);
  }

  private visibleSubs(): RoleSubMenuRight[] {
    return this.visibleGroups.flatMap(g => g.visibleSubs).filter(s => !this.isGroupOnly(s));
  }

  /** pages that carry rights (a sub-menu without a path is only a heading) */
  private pageSubs(): RoleSubMenuRight[] { return this.allSubs().filter(s => !this.isGroupOnly(s)); }

  get totalPages(): number { return this.pageSubs().length; }
  get assignedPages(): number { return this.pageSubs().filter(s => s.permission > 0).length; }
  get fullAccessPages(): number { return this.pageSubs().filter(s => this.isRowFull(s)).length; }
  get viewOnlyPages(): number { return this.pageSubs().filter(s => s.permission === PERM.View).length; }
  get changedCount(): number {
    return this.allSubs().filter(s => (this.original.get(s.subMenuId) ?? 0) !== s.permission).length;
  }
  get isDirty(): boolean { return this.changedCount > 0; }

  isChanged(s: RoleSubMenuRight): boolean {
    return (this.original.get(s.subMenuId) ?? 0) !== s.permission;
  }

  assignedInGroup(g: ViewGroup): number {
    return g.subMenus.filter(s => !this.isGroupOnly(s) && s.permission > 0).length;
  }

  pagesInGroup(g: ViewGroup): number {
    return g.subMenus.filter(s => !this.isGroupOnly(s)).length;
  }

  get selectedRoleName(): string {
    return this.roles.find(r => r.id === this.selectedRoleId)?.name ?? '';
  }

  get isBgEmployeeRole(): boolean {
    return this.selectedRoleName.trim().toLowerCase() === 'bgemployee';
  }

  get selectedDesignationName(): string {
    const designation = this.bgDesignations.find(d => d.designationId === this.selectedDesignationId);
    if (!designation) return '';
    return designation.departmentName
      ? `${designation.designationName} (${designation.departmentName})`
      : designation.designationName;
  }

  get isGenericEmployeeRole(): boolean {
    return this.selectedRoleName.trim().toLowerCase() === 'employee';
  }

  // ---------------------------------------------------------------- actions
  reset(): void {
    this.allSubs().forEach(s => (s.permission = this.original.get(s.subMenuId) ?? 0));
    this.applyFilters();
  }

  save(): void {
    if (!this.selectedRoleId) {
      this.toast.show('Please select a role first.', { classname: 'bg-warning text-dark', delay: 3000 });
      return;
    }
    if (this.isGenericEmployeeRole && !this.selectedEmployeeIds.length) {
      this.toast.show('Select one or more BG employees. Dealer employee access is managed separately.', { classname: 'bg-warning text-dark', delay: 4500 });
      return;
    }
    if (!this.isDirty) {
      this.toast.show('No changes to save.', { classname: 'bg-info text-white', delay: 2500 });
      return;
    }

    const rights = this.groups.flatMap(g =>
      g.subMenus.map(s => ({ menuId: g.menuId, subMenuId: s.subMenuId, permission: s.permission & this.avail(s) }))
    );

    // Selected employees get individual overrides; otherwise save the designation defaults.
    if (this.selectedEmployeeIds.length) {
      const emps = this.selectedEmployees;
      if (emps.length > 1 && !confirm(`Save these rights for all ${emps.length} selected employees?`)) return;
      this.loader.show();
      this.rightsService.saveEmployees(this.selectedEmployeeIds, rights).subscribe({
        next: res => {
          this.loader.hide();
          if (res?.success) {
            this.toast.show(res.message || 'Employee rights saved.', { classname: 'bg-success text-white', delay: 3500 });
            emps.forEach(e => (e.hasOwnRights = true));
            this.loadEmployeeMatrix(this.selectedEmployeeIds[0]);
          } else {
            this.toast.show(res?.message || 'Save failed.', { classname: 'bg-warning text-dark', delay: 5000 });
          }
        },
        error: err => {
          this.loader.hide();
          console.error(err);
          this.toastError(err?.error?.message || 'Failed to save the employee rights.');
        }
      });
      return;
    }

    if (this.selectedDesignationId != null) {
      this.loader.show();
      this.rightsService.saveDesignation(this.selectedDesignationId, rights).subscribe({
        next: res => {
          this.loader.hide();
          if (res?.success) {
            this.toast.show(res.message || 'Designation rights saved.', { classname: 'bg-success text-white', delay: 3500 });
            this.loadDesignationMatrix(this.selectedDesignationId!);
          } else {
            this.toast.show(res?.message || 'Save failed.', { classname: 'bg-warning text-dark', delay: 5000 });
          }
        },
        error: err => {
          this.loader.hide();
          this.toastError(err?.error?.message || 'Failed to save designation rights.');
        }
      });
      return;
    }

    this.loader.show();
    this.rightsService.save({ roleId: this.selectedRoleId, rights }).subscribe({
      next: res => {
        this.loader.hide();
        if (res?.success) {
          this.original = new Map(this.allSubs().map(s => [s.subMenuId, s.permission]));
          this.applyFilters();
          this.toast.show(res.message || 'Menu rights saved.', { classname: 'bg-success text-white', delay: 3000 });
          // Re-read from the database so the screen shows exactly what was stored.
          this.loadMatrix(this.selectedRoleId, true);
        } else {
          this.toast.show(res?.message || 'Save failed.', { classname: 'bg-warning text-dark', delay: 5000 });
        }
      },
      error: err => {
        this.loader.hide();
        console.error(err);
        const msg = err?.status === 0 ? 'API not reachable.'
          : err?.status === 401 ? 'Session expired. Please log in again.'
          : (err?.error?.message || 'Failed to save menu rights.');
        this.toastError(msg);
      }
    });
  }

  private toastError(msg: string): void {
    this.toast.show(msg, { classname: 'bg-danger text-white', delay: 5000 });
  }

  trackGroup = (_: number, g: ViewGroup) => g.menuId;
  trackSub = (_: number, s: RoleSubMenuRight) => s.subMenuId;
}
