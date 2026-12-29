// src\app\components\designation-master\designation-master.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DesignationService } from '../../core/services/designation';
import { DepartmentService } from '../../core/services/department';
import {
  DesignationApplicability,
  DesignationModel
} from '../../ViewModels/models/DesignationModel';
import { DepartmentModel } from '../../ViewModels/models/DepartmentModel';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
@Component({
  selector: 'app-designation-master',
  imports: [CommonModule, FormsModule],
  templateUrl: './designation-master.html',
  styleUrl: './designation-master.scss',
})
export class DesignationMaster {
  readonly applicabilityOptions = [
    { value: DesignationApplicability.BGEmployee, label: 'BG Employee' },
    { value: DesignationApplicability.DealerEmployee, label: 'Dealer Employee' },
    { value: DesignationApplicability.Both, label: 'Both' }
  ];
  isEditMode = false;
  designationExists = false;
  designationList: DesignationModel[] = [];
  departmentList: DepartmentModel[] = [];
  readonly SUBMENU_ID = 64;
  canCreate = false;
  canEdit = false;
  formData: DesignationModel = {
    designationId: 0,
    abbreviation: '',
    designationName: '',
    departmentId: null,
    applicableTo: DesignationApplicability.BGEmployee,
    isActive: true
  };

  constructor(
    private designationService: DesignationService,
    private departmentService: DepartmentService,
    private router: Router,
    private route: ActivatedRoute,
    private loader: LoaderService,
    private toaster: ToastService,
    private menuAccess: MenuAccessService   // ADDED
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }

  ngOnInit() {
    this.loadDepartments();
    const id = this.route.snapshot.paramMap.get('id');
    this.isEditMode = !!id;
    this.loadDesignationList(id ? +id : null);
  }

  loadDepartments() {
    this.departmentService.get().subscribe({
      next: (res: DepartmentModel[]) => (this.departmentList = res ?? []),
      error: () => { }
    });
  }

  loadDesignationList(editId: number | null) {
    this.designationService.get().subscribe({
      next: (res: DesignationModel[]) => {
        this.designationList = res ?? [];
        if (editId) {
          const desig = this.designationList.find(d => d.designationId === editId);
          if (desig) this.formData = { ...desig };
        }
      },
      error: () => {
        this.toaster.show('Error loading designations!', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  checkDuplicateDesignation() {
    if (!this.formData.designationName) {
      this.designationExists = false;
      return;
    }
    const name = this.formData.designationName.trim().toLowerCase();
    const departmentId = this.formData.departmentId == null ? null : Number(this.formData.departmentId);
    this.designationExists = this.designationList.some(d =>
      d.designationId !== this.formData.designationId &&
      d.designationName?.trim().toLowerCase() === name &&
      (d.departmentId == null ? null : Number(d.departmentId)) === departmentId
    );
  }

  onApplicabilityChange(): void {
    if (this.formData.applicableTo === DesignationApplicability.DealerEmployee) {
      this.formData.departmentId = null;
    }
    this.checkDuplicateDesignation();
  }

  onSubmit(form: any) {
    if (!form.valid || this.designationExists) return;
    this.loader.show();

    if (this.isEditMode) {
      this.formData.modifiedDate = new Date().toISOString();
      this.designationService.update(this.formData).subscribe({
        next: () => {
          this.loader.hide();
          this.toaster.show('Designation updated successfully', { classname: 'bg-success text-white', delay: 5000 });
          this.router.navigate(['/designation-master']);
        },
        error: () => {
          this.loader.hide();
          this.toaster.show('Error updating designation!', { classname: 'bg-warning text-white', delay: 5000 });
        }
      });
    } else {
      this.formData.createdDate = new Date().toISOString();
      this.designationService.create(this.formData).subscribe({
        next: () => {
          this.loader.hide();
          this.toaster.show('Designation created successfully!', { classname: 'bg-success text-white', delay: 5000 });
          this.router.navigate(['/designation-master']);
        },
        error: () => {
          this.loader.hide();
          this.toaster.show('Error creating designation!', { classname: 'bg-warning text-white', delay: 5000 });
        }
      });
    }
  }

  onCancel() {
    this.router.navigate(['/designation-master']);
  }
}