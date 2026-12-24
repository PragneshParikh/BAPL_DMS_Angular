// src\app\components\bg-role-master\bg-role-master-list\bg-role-master-list.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BgRoleService } from '../../../core/services/bg-role';
import { BgRoleMappingModel } from '../../../ViewModels/models/BgRoleMappingModel';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { filterRows } from '../../../shared/search/table-search';
import { exportExcelFile } from '../../../shared/excel-export';
import { getDefaultDateRange } from '../../../shared/date-range';

@Component({
  selector: 'app-bg-role-master-list',
  imports: [CommonModule, FormsModule],
  templateUrl: './bg-role-master-list.html',
  styleUrl: './bg-role-master-list.scss',
})
export class BgRoleMasterList {
  roleList: BgRoleMappingModel[] = [];
  filteredList: BgRoleMappingModel[] = [];
  searchText: string = '';
  exporting = false;

  readonly SUBMENU_ID = 100;
  canCreate = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private bgRoleService: BgRoleService,
    private router: Router,
    private loader: LoaderService,
    private toaster: ToastService,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
  }

  ngOnInit() {
    this.loadRoles();
  }

  loadRoles() {
    this.loader.show();
    this.bgRoleService.getMappings().subscribe({
      next: (res: BgRoleMappingModel[]) => {
        this.roleList = res ?? [];
        this.applyFilter();
        this.loader.hide();
      },
      error: (err) => {
        this.loader.hide();
        this.toaster.show('Error fetching BG roles', { classname: 'bg-warning text-white', delay: 5000 });
        console.error('Error loading BG roles:', err);
      }
    });
  }

  applyFilter() {
    this.filteredList = filterRows(this.roleList, this.searchText, ['roleName']);
  }
  resetFilters(): void { this.searchText = ''; this.applyFilter(); }
  exportToExcel(): void {
    if (!this.filteredList.length) {
      this.toaster.show('There are no BG roles to export.', { classname: 'bg-warning text-white', delay: 4000 });
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['Role Name'],
        this.filteredList.map(role => [role.roleName]),
        `BG_Roles_${getDefaultDateRange().toDate}`,
        'BG Roles'
      );
    } catch (error) {
      this.toaster.show(error instanceof Error ? error.message : 'Could not export BG roles.', {
        classname: 'bg-warning text-white', delay: 5000
      });
    } finally {
      this.exporting = false;
    }
  }
  onAdd() {
    this.router.navigate(['/bg-role-master/add']);
  }

    onEdit(role: BgRoleMappingModel) {
    this.router.navigate(['/bg-role-master/edit', role.id]);
  }
  onDelete(role: BgRoleMappingModel) {
    if (!confirm(`Remove BG role "${role.roleName}" from category "${role.category}"?`)) return;

    this.loader.show();
    this.bgRoleService.deleteMapping(role.id).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('BG Role mapping removed', { classname: 'bg-success text-white', delay: 5000 });
        this.loadRoles();
      },
      error: (err) => {
        this.loader.hide();
        this.toaster.show('Error removing mapping!', { classname: 'bg-warning text-white', delay: 5000 });
        console.error('Error deleting mapping:', err);
      }
    });
  }
}