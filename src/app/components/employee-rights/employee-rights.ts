// src\app\components\employee-rights\employee-rights.ts
// 25.12.2026 Employee Rights: SuperAdmin (any dealer) or the dealer himself picks a location and one or more of the dealer's
// employees (Employee Master), then ticks the pages and buttons they may use. Only pages / actions the dealer himself has
// (given by SuperAdmin in Role Menu Rights) can be given. An employee without own rights keeps his location role.
import { Component, OnInit, inject } from '@angular/core';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import Swal from 'sweetalert2';
import { StorageService } from '../../core/services/storage';
import { DealerEmployeeRightsService, DeEmployee, DeGroup, DeLocation, DePage } from '../../core/services/dealer-employee-rights.service';

const ACTIONS = [
  { bit: 1, label: 'View' }, { bit: 2, label: 'Add' }, { bit: 4, label: 'Edit' }, { bit: 8, label: 'Delete' },
  { bit: 16, label: 'Print' }, { bit: 32, label: 'Export' }, { bit: 64, label: 'Import' }, { bit: 128, label: 'Approve' },
  { bit: 256, label: 'Reject' }, { bit: 512, label: 'Job Search' }, { bit: 1024, label: 'Dispatch' }, { bit: 2048, label: 'Verify' }
];

interface ViewGroup extends DeGroup { expanded: boolean; }

@Component({
  selector: 'app-employee-rights',
  standalone: true,
  imports: [CommonModule, FormsModule, NgSelectModule],
  templateUrl: './employee-rights.html',
  styleUrl: './employee-rights.scss'
})
export class EmployeeRights implements OnInit {
  readonly isSuperAdmin: boolean;
  dealers: { dealerCode: string; dealerName: string; label: string }[] = [];
  dealerCode = '';
  locations: DeLocation[] = [];
  locationCode = '';
  locationItems: (DeLocation & { label: string })[] = [];
  employees: DeEmployee[] = [];
  selectedIds: number[] = [];
  empSearch = '';

  groups: ViewGroup[] = [];
  private original = new Map<number, number>();
  hasOwnRights = false;
  pageSearch = '';
  moduleFilter = '';
  /** show only pages the employee has (saved or ticked now) */
  assignedOnly = false;
  loading = false;
  saving = false;
  error = '';

  /** 29.12.2026 other screens of this page (add / edit / detail) - the same rights row applies to them */
  otherScreens(p: DePage): string[] { return p?.pathName ? this.menuAccess.pathsOf(p.subMenuId, p.pathName) : []; }
  private readonly menuAccess = inject(MenuAccessService);

  constructor(private api: DealerEmployeeRightsService, private storage: StorageService) {
    this.isSuperAdmin = (this.storage.getRole() || '').toLowerCase().replace(/[^a-z]/g, '') === 'superadmin';
  }

  ngOnInit(): void {
    if (this.isSuperAdmin) {
      this.api.dealers().subscribe({
        next: d => this.dealers = (d || []).map((x: any) => { const n = x.dealerName || x.compName || ''; return { dealerCode: x.dealerCode, dealerName: n, label: `${x.dealerCode} · ${n}` }; })
          .filter((d, i, a) => d.dealerCode && a.findIndex(o => o.dealerCode === d.dealerCode) === i)
          .sort((a, b) => a.dealerCode.localeCompare(b.dealerCode)),
        error: () => this.error = 'Could not load dealers.'
      });
    } else {
      this.dealerCode = this.storage.getDealerCode() || '';
      this.loadLocations();
    }
  }

  // ---------------------------------------------------------------- dealer / location / employees
  onDealer(): void { this.dealerCode = this.dealerCode || ''; this.locationCode = ''; this.locations = []; this.locationItems = []; this.clearEmployees(); if (this.dealerCode) this.loadLocations(); }
  loadLocations(): void {
    this.error = '';
    this.api.locations(this.isSuperAdmin ? this.dealerCode : null).subscribe({
      next: l => {
        this.locations = l || [];
        this.locationItems = this.locations.map(x => ({ ...x, label: `${x.code} · ${x.name} (${x.employees})` }));
        this.loadEmployees();
      },
      error: e => this.error = e?.error?.message || 'Could not load locations.'
    });
  }
  onLocation(): void { this.locationCode = this.locationCode || ''; this.clearEmployees(); this.loadEmployees(); }
  loadEmployees(): void {
    this.api.employees(this.isSuperAdmin ? this.dealerCode : null, this.locationCode || null).subscribe({
      next: e => this.employees = e || [],
      error: e => this.error = e?.error?.message || 'Could not load employees.'
    });
  }
  private clearEmployees(): void { if (!this.confirmDiscard()) return; this.employees = []; this.selectedIds = []; this.groups = []; this.original.clear(); }

  get filteredEmployees(): DeEmployee[] {
    const q = this.empSearch.trim().toLowerCase();
    return this.employees.filter(e => !q || [e.employeeCode, e.name, e.designation, e.locationCode].some(v => (v || '').toLowerCase().includes(q)));
  }
  isSelected(e: DeEmployee): boolean { return this.selectedIds.includes(e.employeeId); }
  toggleEmployee(e: DeEmployee): void {
    const first = this.selectedIds[0];
    this.selectedIds = this.isSelected(e) ? this.selectedIds.filter(i => i !== e.employeeId) : [...this.selectedIds, e.employeeId];
    if (this.selectedIds[0] !== first) {
      if (!this.confirmDiscard()) { this.selectedIds = this.selectedIds.filter(i => i !== e.employeeId); return; }
      this.selectedIds.length ? this.loadMatrix(this.selectedIds[0]) : (this.groups = []);
    }
  }
  employeeName(id: number): string { return this.employees.find(e => e.employeeId === id)?.name || String(id); }

  // ---------------------------------------------------------------- matrix
  loadMatrix(employeeId: number): void {
    this.loading = true; this.error = '';
    this.api.matrix(employeeId).subscribe({
      next: m => {
        this.groups = (m?.groups || []).map(g => ({ ...g, expanded: true }));
        this.hasOwnRights = !!m?.hasOwnRights;
        this.original = new Map(this.pages().map(p => [p.subMenuId, p.permission]));
        this.loading = false;
      },
      error: e => { this.loading = false; this.error = e?.error?.message || 'Could not load rights.'; }
    });
  }
  private pages(): DePage[] { return this.groups.flatMap(g => g.subMenus); }
  /** page passes the module filter / search / Assigned only */
  private matches(p: DePage, g: ViewGroup): boolean {
    const q = this.pageSearch.trim().toLowerCase();
    const mf = this.moduleFilter;
    const parent = p.parentSubMenuId ? g.subMenus.find(x => x.subMenuId === p.parentSubMenuId) : undefined;
    return (!mf || this.modKey(p.moduleName) === mf)
      && (!this.assignedOnly || this.isAssigned(p))
      && (!q || `${p.menuName} ${p.pathName || ''} ${parent?.menuName || ''} ${this.modLabel(p.moduleName)}`.toLowerCase().includes(q));
  }
  /** pages the column / group ticks act on - only real matches, never a parent shown just for context */
  private matchedPages(g: ViewGroup): DePage[] { return g.subMenus.filter(p => this.matches(p, g)); }
  /** 02.01.2027 rows shown: matches plus their parent page (so a sub-page never floats alone), in tree order,
   *  minus sub-pages of a folded page */
  visiblePages(g: ViewGroup): DePage[] {
    const keep = new Set(this.matchedPages(g).map(p => p.subMenuId));
    g.subMenus.forEach(p => { if (keep.has(p.subMenuId) && p.parentSubMenuId) this.ancestors(p, g).forEach(a => keep.add(a)); });
    return g.subMenus.filter(p => keep.has(p.subMenuId) && !this.isFolded(p, g));
  }
  private ancestors(p: DePage, g: ViewGroup): number[] {
    const out: number[] = []; let cur: DePage | undefined = p; let guard = 0;
    while (cur?.parentSubMenuId && guard++ < 10) { out.push(cur.parentSubMenuId); cur = g.subMenus.find(x => x.subMenuId === cur!.parentSubMenuId); }
    return out;
  }
  // ---- sub-pages (3rd level), same look as /role-menu-rights
  private folded = new Set<number>();
  isSubPage(p: DePage): boolean { return !!p.parentSubMenuId; }
  depth(p: DePage, g: ViewGroup): number { return this.ancestors(p, g).length; }
  childrenOf(p: DePage, g: ViewGroup): DePage[] { return g.subMenus.filter(c => c.parentSubMenuId === p.subMenuId); }
  assignedChildren(p: DePage, g: ViewGroup): number { return this.childrenOf(p, g).filter(c => c.permission > 0).length; }
  isFoldOpen(p: DePage): boolean { return !this.folded.has(p.subMenuId); }
  toggleFold(p: DePage, ev?: Event): void { ev?.stopPropagation(); this.folded.has(p.subMenuId) ? this.folded.delete(p.subMenuId) : this.folded.add(p.subMenuId); }
  private isFolded(p: DePage, g: ViewGroup): boolean { return this.ancestors(p, g).some(a => this.folded.has(a)); }
  get visibleGroups(): ViewGroup[] { return this.groups.filter(g => this.matchedPages(g).length); }
  /** columns: only actions at least one listed page allows */
  get columns() { const all = this.pages(); return ACTIONS.filter(a => all.some(p => (p.allowed & a.bit) === a.bit)); }
  get anyExtras(): boolean { return this.pages().some(p => p.extras?.length); }

  allows(p: DePage, bit: number): boolean { return (p.allowed & bit) === bit; }
  has(p: DePage, bit: number): boolean { return (p.permission & bit) === bit; }
  toggle(p: DePage, bit: number): void {
    if (!this.allows(p, bit) && !(p.extras || []).some(x => x.bit === bit)) return;
    if (this.has(p, bit)) p.permission = bit === 1 ? 0 : p.permission & ~bit;
    else p.permission = p.permission | bit | 1;
  }
  private fullMask(p: DePage): number { return (p.extras || []).reduce((m, x) => m | x.bit, p.allowed); }
  isRowFull(p: DePage): boolean { const f = this.fullMask(p); return (p.permission & f) === f; }
  toggleRow(p: DePage): void { p.permission = this.isRowFull(p) ? 0 : this.fullMask(p); }
  /** group "All" acts only on the pages shown (module filter / search / Assigned only) - never on hidden pages */
  isGroupFull(g: ViewGroup): boolean { const l = this.matchedPages(g); return l.length > 0 && l.every(p => this.isRowFull(p)); }
  toggleGroup(g: ViewGroup): void {
    const list = this.matchedPages(g);
    const full = this.isGroupFull(g);
    if (!full && list.length > 3 && !confirm(`Give ALL actions on ${list.length} pages of "${g.menuName}"?`)) return;
    list.forEach(p => p.permission = full ? 0 : this.fullMask(p));
  }
  /** pages a column header acts on: for View every allowed page; for other actions only pages that already have View,
   *  so ticking e.g. "Dispatch" never gives new pages to the employee. Only the pages on screen (module / search filters). */
  private columnPages(bit: number): DePage[] {
    return this.visibleGroups.flatMap(g => this.matchedPages(g))
      .filter(p => this.allows(p, bit) && (bit === 1 || this.has(p, 1)));
  }
  isColumnFull(bit: number): boolean { const l = this.columnPages(bit); return l.length > 0 && l.every(p => this.has(p, bit)); }
  toggleColumn(bit: number): void {
    const list = this.columnPages(bit);
    if (!list.length) { Swal.fire({ toast: true, position: 'top-end', icon: 'info', title: 'Tick View on the pages first.', showConfirmButton: false, timer: 3000 }); return; }
    const on = !this.isColumnFull(bit);
    list.forEach(p => p.permission = on ? p.permission | bit : (bit === 1 ? 0 : p.permission & ~bit));
  }
  /** module of a page (MenuMaster.ModuleName): workshop / showroom / accounts / support */
  modKey(m?: string | null): string { return (m || '').trim().toLowerCase(); }
  modLabel(m?: string | null): string {
    const k = this.modKey(m);
    const known: Record<string, string> = { workshop: 'Workshop', showroom: 'Showroom', account: 'Accounts', accounts: 'Accounts', support: 'Support' };
    return known[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : '');
  }
  /** page the employee has right now (as ticked on screen) - with "Assigned only" an unticked page hides at once;
   *  Undo brings it back, Save makes it final */
  isAssigned(p: DePage): boolean { return p.permission > 0; }
  /** modules in the dropdown: with "Assigned only" just the modules the employee has pages in */
  get modules(): string[] {
    const list = this.pages().filter(p => !this.assignedOnly || this.isAssigned(p));
    return [...new Set(list.map(p => this.modKey(p.moduleName)).filter(Boolean))].sort();
  }
  moduleCount(m: string): number {
    return this.pages().filter(p => this.modKey(p.moduleName) === m && (this.assignedOnly ? this.isAssigned(p) : true)).length;
  }
  onAssignedOnly(): void { if (this.moduleFilter && !this.modules.includes(this.moduleFilter)) this.moduleFilter = ''; }
  expandAll(open: boolean): void { this.groups.forEach(g => g.expanded = open); if (open) this.folded.clear(); }
  assigned(g: ViewGroup): number { return g.subMenus.filter(p => p.permission > 0).length; }

  get changedCount(): number { return this.pages().filter(p => (this.original.get(p.subMenuId) ?? 0) !== p.permission).length; }
  get assignedTotal(): number { return this.pages().filter(p => p.permission > 0).length; }
  isChanged(p: DePage): boolean { return (this.original.get(p.subMenuId) ?? 0) !== p.permission; }
  undo(): void { this.pages().forEach(p => p.permission = this.original.get(p.subMenuId) ?? 0); }
  private confirmDiscard(): boolean { return !this.changedCount || confirm('You have unsaved changes. Discard them?'); }

  save(): void {
    if (!this.selectedIds.length) return;
    const rights = this.groups.flatMap(g => g.subMenus.filter(p => p.permission > 0)
      .map(p => ({ menuId: g.menuId, subMenuId: p.subMenuId, permission: p.permission })));
    const names = this.selectedIds.map(i => this.employeeName(i)).join(', ');
    Swal.fire({
      title: 'Save rights?', icon: 'question', showCancelButton: true, confirmButtonText: 'Save',
      html: `<div class="text-start small">Employees: <b>${names.replace(/</g, '&lt;')}</b><br>${rights.length} page(s) with access.</div>`
    }).then(r => {
      if (!r.isConfirmed) return;
      this.saving = true;
      this.api.save(this.selectedIds, rights).subscribe({
        next: res => {
          this.saving = false;
          Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res?.message || 'Saved.', showConfirmButton: false, timer: 3500 });
          this.original = new Map(this.pages().map(p => [p.subMenuId, p.permission]));
          this.hasOwnRights = rights.length > 0;
          this.employees.filter(e => this.selectedIds.includes(e.employeeId)).forEach(e => e.hasOwnRights = rights.length > 0);
        },
        error: e => { this.saving = false; Swal.fire('Not saved', e?.error?.message || 'Rights could not be saved.', 'error'); }
      });
    });
  }

  resetToRole(): void {
    const id = this.selectedIds[0];
    if (!id) return;
    Swal.fire({ title: 'Remove own rights?', text: `${this.employeeName(id)} will use the location role again.`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Remove' })
      .then(r => {
        if (!r.isConfirmed) return;
        this.api.reset(id).subscribe({
          next: res => {
            Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: res?.message || 'Removed.', showConfirmButton: false, timer: 3500 });
            const e = this.employees.find(x => x.employeeId === id); if (e) e.hasOwnRights = false;
            this.loadMatrix(id);
          },
          error: e => Swal.fire('Not removed', e?.error?.message || 'Could not remove.', 'error')
        });
      });
  }
}
