// src\app\components\complaint-master\complaint-master.ts
import { CommonModule } from '@angular/common';
import { Component, inject, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ComplaintMasterModel } from '../../ViewModels/ComplaintMasterModel';
import { NgbModal, NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { ComplaintmasterService } from '../../core/services/complaintmaster-service';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { GroupMasterService } from '../../core/services/group-master-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { filterRows } from '../../shared/search/table-search';
import { JobCategoryCell } from '../../shared/job-category-cell/job-category-cell';
import { MultiCheckFilter } from '../../shared/multi-check-filter/multi-check-filter';
import { JobCategory, JobCategoryService, jobCategoryOf, matchesJobCategory } from '../../core/services/job-category.service';

@Component({
  selector: 'app-complaint-master',
  standalone: true,
  imports: [FormsModule, CommonModule, ReactiveFormsModule, NgbPagination, NgbTooltipModule, JobCategoryCell, MultiCheckFilter],
  templateUrl: './complaint-master.html',
  styleUrl: './complaint-master.scss',
})
export class ComplaintMaster implements OnInit {

  @ViewChild('complaintAdd') complaintAdd!: TemplateRef<any>;
  @ViewChild('complaintitemModal') complaintitemModal!: TemplateRef<any>;

  readonly SUBMENU_ID = 56;
  canCreate = false;
  canEdit = false;
  canDownload = false;
  
  selectedComplaint: any = {};

  complaintForm!: FormGroup;

  complaintMasterModelList: ComplaintMasterModel[] = [];
  pagedData: ComplaintMasterModel[] = [];
  searchTerm = '';

  page = 1;
  pageSize = 10;
  collectionSize = 0;
  groupNameList: any;

  constructor(
    private fb: FormBuilder,
    private modalService: NgbModal,
    private complaintService: ComplaintmasterService,
    private groupMasterService: GroupMasterService,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  ngOnInit(): void {

    this.complaintForm = this.fb.group({
      complaintId: [0],
      complaintName: ['', Validators.required],
      groupName: [0, Validators.required],
      isActive: [true]
    });

    this.getComplaintMasterList();
    this.getGroupMasterList();
  }

  getGroupMasterList(): void {

    this.groupMasterService.getGroupMasterList().subscribe({
      next: (response: any) => {

        this.groupNameList = response || [];

        this.refreshGrid();
      },
      error: (err) => {
        console.error(err);
      }
    });
  }
  getComplaintMasterList(): void {

    this.complaintService.getComplaintMasterList().subscribe({
      next: (response: any) => {

        this.complaintMasterModelList = response || [];
        

        this.refreshGrid();
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  openAddDetails(): void {
    this.formJobCategory = 'B2C';

    this.complaintForm.reset({
      complaintId: 0,
      complaintName: '',
      groupName: 0,
      isActive: true
    });

    this.modalService.open(this.complaintAdd, {
      size: 'xl',
      backdrop: 'static'
    });
  }

  openEditPopup(item: any): void {
    this.formJobCategory = jobCategoryOf('Complaint', item?.id);

    this.selectedComplaint = { ...item };
    this.modalService.open(this.complaintitemModal, {
      size: 'xl',
      backdrop: 'static'
    });
  }

  saveComplaint(modal: any): void {

    if (this.complaintForm.invalid) {
      this.complaintForm.markAllAsTouched();
      return;
    }

    const model = this.complaintForm.value;

    this.complaintService.insertComplaintMaster(model).subscribe({
      next: (res) => {

        // 28.12.2026 Job Category of the new complaint, then the list
        this.jobCat.afterInsert('Complaint', res, this.complaintService.getComplaintMasterList(), ['complaintName'], model?.complaintName, this.formJobCategory)
          .subscribe({ next: () => this.getComplaintMasterList(), error: () => this.getComplaintMasterList() });

        modal.close();
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  updateComplaint(modal: any): void {

    this.complaintService
      .updateComplaintMaster(this.selectedComplaint)
      .subscribe({
        next: () => {

          this.jobCat.afterUpdate('Complaint', Number(this.selectedComplaint?.id), this.formJobCategory)
            .subscribe({ next: () => this.getComplaintMasterList(), error: () => this.getComplaintMasterList() });

          modal.close();
        },
        error: (err) => {
          console.error(err);
        }
      });
  }

  deleteComplaint(complaintId: number): void {

    if (!confirm('Are you sure you want to delete this complaint?')) {
      return;
    }

    this.complaintService.deleteComplaintMaster(complaintId).subscribe({
      next: () => {
        this.getComplaintMasterList();
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  refreshGrid(): void {
    const rows = this.sortRows(
      filterRows(this.complaintMasterModelList, this.searchTerm, ['complaintName', 'complaintGroupName', 'groupName'])
        .filter((r: any) => matchesJobCategory('Complaint', this.jobCats, r.id))
    );

    this.collectionSize = rows.length;

    this.pagedData = rows.slice(
      (this.page - 1) * this.pageSize,
      (this.page - 1) * this.pageSize + this.pageSize
    );
  }

  onSearch(): void {
    this.page = 1;
    this.refreshGrid();
  }

  resetFilters(): void {
    this.jobCats = [];
    this.searchTerm = '';
    this.page = 1;
    this.refreshGrid();
  }

  /** 28.12.2026 Job Category filter (B2C / B2B / Both, nothing ticked = all) */
  jobCats: string[] = [];
  /** Job Category chosen in the Add / Edit popup */
  formJobCategory: JobCategory = 'B2C';
  private jobCat = inject(JobCategoryService);

  sortColumn: string = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  sort(column: string): void {
    const sortColumn = column === 'groupName' ? 'complaintGroupName' : column;

    if (this.sortColumn === sortColumn) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = sortColumn;
      this.sortDirection = 'asc';
    }

    this.page = 1;
    this.refreshGrid();
  }

  private sortRows(rows: ComplaintMasterModel[]): ComplaintMasterModel[] {
    const sortColumn = this.sortColumn || 'complaintGroupName';

    return rows.sort((a: any, b: any) => {
      const valueA = a[sortColumn];
      const valueB = b[sortColumn];

      if (valueA == null) return valueB == null ? 0 : 1;
      if (valueB == null) return -1;

      let comparison: number;
      if (typeof valueA === 'number' && typeof valueB === 'number') {
        comparison = valueA - valueB;
      } else if (typeof valueA === 'boolean' && typeof valueB === 'boolean') {
        comparison = Number(valueA) - Number(valueB);
      } else {
        comparison = String(valueA).localeCompare(String(valueB), undefined, { sensitivity: 'base' });
      }

      if (comparison === 0 && sortColumn === 'complaintGroupName') {
        comparison = String(a.complaintName ?? '').localeCompare(
          String(b.complaintName ?? ''),
          undefined,
          { sensitivity: 'base' }
        );
      }

      return this.sortDirection === 'asc' ? comparison : -comparison;
    });
  }

  downloadComplaintMasterExcel() {
    this.complaintService.getComplaintMasterExcel().subscribe((response: Blob) => {

      const blob = new Blob([response], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'ComplaintMaster.xlsx';

      link.click();
      window.URL.revokeObjectURL(url);

    });
  }

  pageChange(event: any): void {

    this.page = Number(event);

    this.refreshGrid();
  }
}
