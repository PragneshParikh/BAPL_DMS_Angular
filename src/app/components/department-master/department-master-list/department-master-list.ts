// src\app\components\department-master\department-master-list\department-master-list.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DepartmentService } from '../../../core/services/department';
import { DepartmentModel } from '../../../ViewModels/models/DepartmentModel';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { filterRows } from '../../../shared/search/table-search';
import { exportExcelFile } from '../../../shared/excel-export';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-department-master-list',
  imports: [CommonModule, FormsModule],
  templateUrl: './department-master-list.html',
  styleUrl: './department-master-list.scss',
})
export class DepartmentMasterList {
  departmentList: DepartmentModel[] = [];
  filteredList: DepartmentModel[] = [];
  searchText: string = '';
  exporting = false;
  readonly SUBMENU_ID = 63;
  canCreate = false;
  canEdit = false;
  canDelete = false;
  constructor(
    private departmentService: DepartmentService,
    private router: Router,
    private loader: LoaderService,
    private toaster: ToastService,
    private menuAccess: MenuAccessService   // ADDED
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
  }

  ngOnInit() {
    this.loadDepartments();
  }

  loadDepartments() {
    this.loader.show();
    this.departmentService.get().subscribe({
      next: (res: DepartmentModel[]) => {
        this.departmentList = res ?? [];
        this.applyFilter();
        this.loader.hide();
      },
      error: (err) => {
        this.loader.hide();
        this.toaster.show('Error fetching departments', { classname: 'bg-warning text-white', delay: 5000 });
        console.error('Error loading departments:', err);
      }
    });
  }

  applyFilter() {
    this.filteredList = filterRows(this.departmentList, this.searchText, ['departmentName', 'abbreviation']);
  }

  resetFilters(): void {
    this.searchText = '';
    this.applyFilter();
  }

  exportToExcel(): void {
    if (!this.filteredList.length) {
      this.toaster.show('There are no departments to export.', { classname: 'bg-warning text-white', delay: 4000 });
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['Department Name', 'Abbreviation', 'BG Employees', 'Status'],
        this.filteredList.map(department => [
          department.departmentName,
          department.abbreviation,
          department.isBgEmployeeApplicable ? 'Yes' : 'No',
          department.isActive ? 'Active' : 'Inactive'
        ]),
        `Departments_${getDefaultDateRange().toDate}`,
        'Departments'
      );
    } catch (error) {
      this.toaster.show(error instanceof Error ? error.message : 'Could not export departments.', {
        classname: 'bg-warning text-white', delay: 5000
      });
    } finally {
      this.exporting = false;
    }
  }

  onAdd() {
    this.router.navigate(['/department-master/add']);
  }

  onEdit(id: number) {
    this.router.navigate(['/department-master/edit', id]);
  }

  onDelete(department: DepartmentModel) {
    if (!confirm(`Are you sure you want to delete "${department.departmentName}"?`)) return;

    this.loader.show();
    this.departmentService.delete(department.departmentId).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('Department deleted successfully', { classname: 'bg-success text-white', delay: 5000 });
        this.loadDepartments();
      },
      error: (err) => {
        this.loader.hide();
        this.toaster.show('Error deleting department!', { classname: 'bg-warning text-white', delay: 5000 });
        console.error('Error deleting department:', err);
      }
    });
  }
}