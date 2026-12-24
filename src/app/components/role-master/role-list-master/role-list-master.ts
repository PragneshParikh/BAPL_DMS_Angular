// src\app\components\role-master\role-list-master\role-list-master.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RoleService } from '../../../core/services/Deptrole';
import { RoleMappingModel } from '../../../ViewModels/RoleMappingModel';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { filterRows } from '../../../shared/search/table-search';
import { exportExcelFile } from '../../../shared/excel-export';
@Component({
  selector: 'app-role-master-list',
  imports: [CommonModule, FormsModule],
  templateUrl: './role-list-master.html',
  styleUrl: './role-list-master.scss',
})
export class RoleMasterList {
  roleList: RoleMappingModel[] = [];
  filteredList: RoleMappingModel[] = [];
  searchText: string = '';
  exporting = false;
  readonly SUBMENU_ID = 75;
  canCreate = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private roleService: RoleService,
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
    this.roleService.getMappings().subscribe({
      next: (res: RoleMappingModel[]) => {
        this.roleList = res ?? [];
        this.applyFilter();
        this.loader.hide();
      },
      error: (err) => {
        this.loader.hide();
        this.toaster.show('Error fetching roles', { classname: 'bg-warning text-white', delay: 5000 });
        console.error('Error loading roles:', err);
      }
    });
  }

  applyFilter() {
    this.filteredList = filterRows(this.roleList, this.searchText, ['roleName', 'category']);
  }

  resetFilters(): void {
    this.searchText = '';
    this.applyFilter();
  }

  exportExcel(): void {
    if (!this.filteredList.length) {
      this.toaster.show('There are no roles to export.', { classname: 'bg-warning text-white', delay: 4000 });
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['Role Name', 'Category'],
        this.filteredList.map(role => [role.roleName, role.category]),
        'Dealer_Employee_Roles',
        'Roles'
      );
    } catch (error) {
      this.toaster.show(error instanceof Error ? error.message : 'Could not export roles.', {
        classname: 'bg-warning text-white', delay: 5000
      });
    } finally {
      this.exporting = false;
    }
  }

  onAdd() {
    this.router.navigate(['/role-master/add']);
  }

    onEdit(role: RoleMappingModel) {
    this.router.navigate(['/role-master/edit', role.id]);
  }

  onDelete(role: RoleMappingModel) {
    if (!confirm(`Remove role "${role.roleName}" from category "${role.category}"?`)) return;

    this.loader.show();
    this.roleService.deleteMapping(role.id).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('Role mapping removed', { classname: 'bg-success text-white', delay: 5000 });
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