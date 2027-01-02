//src\app\components\bgemployee-master\bgemployee-master-list\bgemployee-master-list.ts
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { BgemployeeMasterService } from '../../../core/services/bgemployee-master.service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { DepartmentService } from '../../../core/services/department';
import { DesignationService } from '../../../core/services/designation';
import { RoleService } from '../../../core/services/Deptrole';
import { ToastService } from '../../../shared/toaster/toast-service';
import { LoaderService } from '../../../core/services/loader';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { DealerService } from '../../../core/services/dealer-service';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
@Component({
  selector: 'app-bgemployee-master-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    NgbTooltipModule
  ],
  templateUrl: './bgemployee-master-list.html',
  styleUrl: './bgemployee-master-list.scss',
})
export class BgemployeeMasterList implements OnInit {

  employeeList:  any[] = [];
  filteredList:  any[] = [];
  isLoading = true;
  loadError = false;

  locationMap:    { [code: string]: string } = {};
  departmentMap:  { [id: string]: string }   = {};
  designationMap: { [id: string]: string }   = {};

  readonly SUBMENU_ID = 76;
  canCreate = false;
  canEdit = false;
  canDelete = false;
  deletingId: number | null = null;
  canDownload = false;

  departmentList: any[] = [];
  roles: { title: string; value: string }[]  = [];

  searchQuery    = '';
  selectedDept   = '';
  selectedStatus = '';

  get activeCount():     number { return this.employeeList.filter(e =>  e.isActive).length; }
  get inactiveCount():   number { return this.employeeList.filter(e => !e.isActive).length; }
  get departmentCount(): number { return new Set(this.employeeList.map(e => e.departmentId).filter(Boolean)).size; }

  constructor(
    private bgEmployeeService: BgemployeeMasterService,
    private locationService: LocationMasterService,
    private departmentService: DepartmentService,
    private designationService: DesignationService,
    private roleService: RoleService,
    private toaster: ToastService,
    private loader: LoaderService,
    private menuAccess: MenuAccessService,
    private router: Router
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  ngOnInit(): void {
    this.loadEmployees();
    this.loadLocations();
    this.loadDepartments();
    this.loadDesignations();
    this.loadRoles();
  }

  loadEmployees(): void {
    this.isLoading = true;
    this.loadError = false;
    this.bgEmployeeService.getEmployeeListView().subscribe({
      next: (response: any[]) => {
        this.employeeList = response ?? [];
        this.applyFilters();
        this.isLoading = false;
      },
      error: (err) => {
        this.isLoading = false;
        this.loadError = true;
        console.error('BG Employee list-view load error', err);
      },
    });
  }

  loadLocations(): void {
    const dealerCode = localStorage.getItem('dealerCode');
    if (!dealerCode) return;

    this.locationService.getLocationByDealerCode(dealerCode).subscribe({
      next: (response: any[]) => {
        this.locationMap = {};
        (response ?? []).forEach(l => {
          const code = l.locCode ?? l.loccode ?? l.Loccode;
          const name = l.locName ?? l.locname ?? l.Locname;
          if (code != null) this.locationMap[code] = name;
        });
      },
      error: (err) => console.error('Location load error', err),
    });
  }

  loadDepartments(): void {
    this.departmentService.get().subscribe({
      next: (response: any[]) => {
        this.departmentList = response ?? [];
        this.departmentMap  = {};
        this.departmentList.forEach(d => {
          if (d.departmentId != null) {
            this.departmentMap[String(d.departmentId)] = d.departmentName;
          }
        });
      },
      error: (err) => console.error('Department load error', err),
    });
  }

  loadDesignations(): void {
    this.designationService.get().subscribe({
      next: (response: any[]) => {
        this.designationMap = {};
        (response ?? []).forEach(d => {
          if (d.designationId != null) {
            this.designationMap[String(d.designationId)] = d.designationName;
          }
        });
      },
      error: (err) => console.error('Designation load error', err),
    });
  }

  loadRoles(): void {
    this.roleService.getRoles().subscribe({
      next: (response: any[]) => {
        this.roles = (response ?? []).map(r => ({
          title: r.name ?? r.Name,
          value: r.name ?? r.Name,
        }));
      },
      error: (err) => console.error('Role load error', err),
    });
  }

  getLocationName(code: string): string {
    return this.locationMap[code] ?? '';
  }

  getDepartmentName(id: any): string {
    return this.departmentMap[String(id)] ?? '';
  }

  getDesignationName(id: any): string {
    return this.designationMap[String(id)] ?? '';
  }

  getInitials(name: string): string {
    if (!name) return '';
    const parts = name.trim().split(' ').filter(Boolean);
    const f = parts[0]?.[0] ?? '';
    const l = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (f + l).toUpperCase();
  }

  getAvatarColor(name: string): string {
    const colors = ['avatar-blue', 'avatar-green', 'avatar-pink', 'avatar-amber', 'avatar-red'];
    let sum = 0;
    for (const ch of (name || '')) sum += ch.charCodeAt(0);
    return colors[sum % colors.length];
  }

  getZones(emp: any): string[] {
    return (emp.zone || '')
      .split(',')
      .map((z: string) => z.trim())
      .filter((z: string) => z.length > 0);
  }

  // ---------- 27.11.2026 compact dealer columns + "all dealers" popup ----------
  getDealerCodes(emp: any): string[] {
    return (emp.dealerCode || '').split(',').map((d: string) => d.trim()).filter((d: string) => d.length > 0);
  }

  dealerPopupEmp: any = null;
  dealerPopupRows: { code: string; name: string }[] = [];
  dealerPopupSearch = '';

  // 03.12.2026 dealer names come from Dealer Master by code (the saved name list does not line up with the
  // codes - names can contain commas - so every row showed "-")
  private dealerSvc = inject(DealerService);
  private dealerNameMap = new Map<string, string>();
  private dealerNamesLoaded = false;

  openDealers(emp: any, ev?: Event): void {
    ev?.stopPropagation();
    const codes = this.getDealerCodes(emp);
    const names = this.getDealerNames(emp);
    this.dealerPopupRows = codes.length
      ? codes.map(code => ({ code, name: this.dealerNameMap.get(code.toUpperCase()) || '' }))
      : names.map(name => ({ code: '', name }));
    this.dealerPopupSearch = '';
    this.dealerPopupEmp = emp;
    if (!this.dealerNamesLoaded && codes.length) this.loadDealerNames();
  }

  private loadDealerNames(): void {
    this.dealerSvc.getDealerDropdown(null).subscribe({
      next: (res: any) => {
        const list: any[] = Array.isArray(res) ? res : (res?.data || []);
        list.forEach(d => {
          const code = (d.dealerCode || '').toString().trim().toUpperCase();
          if (code) this.dealerNameMap.set(code, d.dealerName || d.compname || '');
        });
        this.dealerNamesLoaded = true;
        this.dealerPopupRows = this.dealerPopupRows.map(r => ({ ...r, name: r.name || this.dealerNameMap.get(r.code.toUpperCase()) || '' }));
      },
      error: () => (this.dealerNamesLoaded = false)
    });
  }

  closeDealers(): void {
    this.dealerPopupEmp = null;
  }

  get dealerPopupFiltered(): { code: string; name: string }[] {
    const q = this.dealerPopupSearch.trim().toLowerCase();
    return this.dealerPopupRows.filter(r => !q || `${r.code} ${r.name}`.toLowerCase().includes(q));
  }

  getDealerNames(emp: any): string[] {
    return (emp.dealerName || '')
      .split(',')
      .map((d: string) => d.trim())
      .filter((d: string) => d.length > 0);
  }

  formatDate(value: any): string {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  applyFilters(): void {
    const q = this.searchQuery.toLowerCase().trim();

    this.filteredList = this.employeeList.filter(emp => {

      const matchQuery = !q || [
        emp.employeeName,
        emp.employeeCode,
        emp.email,
        emp.departmentName,
        emp.designationName,
        emp.dealerCode,
        emp.dealerName,
        emp.zone,
        emp.jobRoles,
        emp.reportingTo,
      ].some(v => String(v ?? '').toLowerCase().includes(q));

      const matchDept   = !this.selectedDept   || String(emp.departmentId) === this.selectedDept;
      const matchStatus = !this.selectedStatus || String(emp.isActive)   === this.selectedStatus;

      return matchQuery && matchDept && matchStatus;
    });
  }

  resetFilters(): void {
    this.searchQuery = '';
    this.selectedDept = '';
    this.selectedStatus = '';
    this.applyFilters();
  }

  openEditPage(employee: any): void {
    if (!this.canEdit || !employee?.id) return;
    this.router.navigate(['/bgemployee-master/edit', employee.id]);
  }

  /** 27.11.2026 - delete an employee (its role mappings + menu rights go too; its login is locked) */
  deleteEmployee(emp: any, event: Event): void {
    event.stopPropagation();
    if (this.deletingId) return;
    const name = emp.employeeName || emp.employeeCode || 'this employee';
    if (!confirm(`Delete ${name}${emp.employeeCode ? ' (' + emp.employeeCode + ')' : ''}?\n\n` +
      'Its dealer mapping, roles and menu rights are removed and its login is blocked. This cannot be undone.\n' +
      'To keep the record, use Inactive instead.')) return;
    this.deletingId = emp.id;
    this.bgEmployeeService.deleteEmployee(emp.id).subscribe({
      next: () => {
        this.deletingId = null;
        this.employeeList = this.employeeList.filter((e: any) => e.id !== emp.id);
        this.applyFilters();
        this.toaster.show(`${name} deleted`, { classname: 'bg-success text-light', delay: 3000 });
      },
      error: (err) => {
        this.deletingId = null;
        const msg = err?.error?.message || err?.message || 'Failed to delete employee.';
        this.toaster.show(msg, { classname: 'bg-danger text-white', delay: 6000 });
      },
    });
  }

  /** 19.12.2026 row whose status is being saved (switch disabled meanwhile) */
  statusBusyId: number | null = null;

  toggleStatus(emp: any, event: Event): void {
    event.stopPropagation();
    const box = event.target as HTMLInputElement | null;
    const newStatus = !emp.isActive;
    const name = emp.employeeName || emp.employeeCode || 'this employee';
    const confirmMsg = newStatus
      ? `Make ${name} Active? The employee can log in again.`
      : `Make ${name} Inactive? The employee will not be able to log in.`;

    if (!confirm(confirmMsg)) {
      if (box) box.checked = !!emp.isActive;   // put the switch back
      return;
    }

    this.statusBusyId = emp.id;
    this.bgEmployeeService.updateStatus(emp.id, newStatus).subscribe({
      next: () => {
        emp.isActive = newStatus;
        this.statusBusyId = null;
        this.applyFilters();
        this.toaster.show(`${name} is now ${newStatus ? 'Active' : 'Inactive'}.`,
          { classname: newStatus ? 'bg-success text-white' : 'bg-danger text-white', delay: 2500 });
      },
      error: (err) => {
        console.error('Status update error', err);
        this.statusBusyId = null;
        if (box) box.checked = !!emp.isActive;
        this.toaster.show(err?.error?.message || 'Failed to update status.', { classname: 'bg-danger text-white', delay: 4000 });
      },
    });
  }

  // =====================================================
  // EXCEL EXPORT
  // FIX: error handler now surfaces the real failure reason (via the
  // blob-decoding added in BgemployeeMasterService) instead of a generic
  // message with no detail — matches the fix just applied on the
  // Employee list side.
  // =====================================================

  downloadExcel(): void {
    this.loader.show();

    this.bgEmployeeService.downloadBgEmployeeExcel().subscribe({
      next: (data: Blob) => {
        const blob = new Blob([data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'BgEmployeeList.xlsx';
        link.click();

        window.URL.revokeObjectURL(url);
        this.loader.hide();
        this.toaster.show('BG Employee Excel downloaded successfully', { classname: 'bg-success text-light', delay: 3000 });
      },
      error: (err) => {
        console.error('Excel download error', err);
        this.loader.hide();
        const detail = err?.message ? `: ${err.message}` : '';
        this.toaster.show(`Failed to download BG Employee Excel${detail}`, { classname: 'bg-danger text-white', delay: 6000 });
      }
    });
  }
}