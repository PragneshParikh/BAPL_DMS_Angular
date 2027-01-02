// src\app\components\modelwise-service-schedule\modelwise-service-schedule.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Form22MasterService } from '../../core/services/form22masterservice';
import { OemmodelServiceFrom, OemmodelServiceSeq } from '../../constant';
import { ModewiseServiceScheduleService } from '../../core/services/modewise-servicescheduleservice';
import { JobCardService } from '../../core/services/job-card-service';
import { Router } from '@angular/router';
import { ToastService } from '../../shared/toaster/toast-service';
import { delay } from 'lodash';
import Swal from 'sweetalert2';
import { NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { StorageService } from '../../core/services/storage';
import * as XLSX from 'xlsx';
@Component({
  selector: 'app-modelwise-service-schedule',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPagination],
  templateUrl: './modelwise-service-schedule.html',
  styleUrl: './modelwise-service-schedule.scss',
})
export class ModelwiseServiceSchedule {
  readonly SUBMENU_ID = 36;
  canCreate = false;
  canEdit = false;
  canDelete = false;
  isAdminOrSuperAdmin = false;
  constructor(
    private form22service: Form22MasterService,
    private jobCardService: JobCardService,
    private modelwiseservicescheduleservice: ModewiseServiceScheduleService,
    public toaster: ToastService,
    private router: Router,
    private menuAccess: MenuAccessService,
    private storageService: StorageService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
    const role = (this.storageService.getRole() || '').toLowerCase().trim();
    this.isAdminOrSuperAdmin = role === 'admin' || role === 'superadmin';
  }

  private toDateInput(value: string | Date | null | undefined): string | undefined {
    if (!value) return undefined;
    if (value instanceof Date) {
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    }
    return String(value).split('T')[0];
  }

  oemModelList: any[] = [];
  serviceheadlist: any[] = [];
  servicetypelist: any[] = [];
  SelectedoemmodelId: any = "";
  SelectedserviceheadId: any = "";
  SelectedservicetypeId: any = "";
  serviceSeqList = OemmodelServiceSeq;
  servicefromList = OemmodelServiceFrom;
  effectiveDate: any = null;
  noOfServices: number = 0;
  serviceRows: any[] = [];
  serviceTypeCache: any = {};
  oemmodelId: number | null = null;
  scheduleList: any[] = [];
  modelvarientList: any[] = [];
  isEditMode: boolean = false;
  editId: number = 0;
  //pagination
  page: number = 1;
  pageSize: number = 10;
  collectionSize: number = 0;

  pagedList: any[] = [];
  exporting = false;


  ngOnInit() {
    this.loadList();
    this.loadOemModels();
    this.loadserviceheadmodel();
  }
  openModal() {
    this.SelectedoemmodelId = null;
    this.noOfServices = 0;
    this.serviceRows = [];
  }
  openAddModal() {
    this.isEditMode = false;
    this.editId = 0;

    this.SelectedoemmodelId = null;
    this.noOfServices = 0;
    this.effectiveDate = null;

    this.serviceRows = [];
    this.modelvarientList = [];
  }
  //Oem dropdown binding
  loadOemModels() {
    this.form22service.getOemModelList().subscribe({
      next: (res: any) => {
        this.oemModelList = res;
      },
      error: (err) => {
        console.error('Error fetching OEM Models', err);
      }
    });
  }

  /// load service head
  loadserviceheadmodel() {
    this.modelwiseservicescheduleservice.getServiceHeadmodelwise().subscribe({
      next: (res: any) => {
        this.serviceheadlist = res;
      },
      error: (err) => {
        console.error("error occured", err);
      }
    })
  }

  // load service type
  loadservicetypemodel(row: any, preserveSelection = false) {

    this.jobCardService.getServiceType(row.serviceHeadId).subscribe(res => {

      row.serviceTypeList = res;   //  row-wise data
      if (!preserveSelection) row.serviceTypeId = '';

    });
  }

  onServiceheadchanging(row: any) {
    this.loadservicetypemodel(row);
  }
  onSearchChange() {

    //  both empty → full list
    if (!this.searchModelId && !this.searchDate) {
      this.loadList();
      return;
    }

    //  filter apply
    this.modelwiseservicescheduleservice.getModelwiseservicescheduleList(
      this.searchModelId,
      this.searchDate
    ).subscribe({
      next: (res: any) => {
        this.scheduleList = res;
      },
      error: err => console.error(err)
    });
  }

  resetFilters(): void {
    this.searchModelId = '';
    this.searchDate = '';
    this.page = 1;
    this.loadList();
  }
  generateRows() {
    const count = Number(this.noOfServices);

    if (!count || count <= 0) {
      this.serviceRows = [];
      return;
    }

    this.serviceRows = [];

    for (let i = 0; i < count; i++) {
      this.serviceRows.push({
        serviceName: this.serviceSeqList[i]?.value || `${i + 1}th Service`,
        serviceSeqId: this.serviceSeqList[i]?.Id || i + 1,

        daysFrom: '',
        daysTo: '',
        kmFrom: '',
        kmTo: '',

        serviceFrom: '',
        serviceHeadId: '',
        serviceTypeId: '',

        serviceTypeList: []
      });
    }
  }

  onModelChange() {

    if (!this.SelectedoemmodelId) {
      this.modelvarientList = [];
      return;
    }

    this.modelwiseservicescheduleservice.getBymodelwisemodelvarient(this.SelectedoemmodelId)
      .subscribe({
        next: (res: any) => {

          this.modelvarientList = res.map((x: any) => ({
            ...x,
            selected: true
          }));
        },
        error: err => console.error(err)
      });
  }
  onVariantChange(item: any, event: any) {

    if (!event.target.checked) {
      setTimeout(() => {
        item.selected = true;
      });

      //  toaster
      this.toaster.show('You cannot unselect model variant', {
        classname: "bg-danger text-white"
      });
    }
  }

  // insert + update operation 
  save(form: any) {
    if (!this.isAdminOrSuperAdmin || (this.isEditMode ? !this.canEdit : !this.canCreate)) {
      this.toaster.show('Only Admin and SuperAdmin can manage service schedules.', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }

    if (form.invalid) {
      this.toaster.show('Please fill all required fields', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }
    if (!this.SelectedoemmodelId) {
      this.toaster.show('Please select model', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }
    if (!this.noOfServices || this.noOfServices <= 0) {
      this.toaster.show('Enter valid number of services', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }
    if (!this.effectiveDate) {
      this.toaster.show('Please select effective Date', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }
    if (this.serviceRows.length === 0) {
      this.toaster.show('Please enter service rows', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }
    if (this.serviceRows.some(x => [
      x.serviceHeadId, x.serviceTypeId, x.daysFrom, x.daysTo, x.kmFrom, x.kmTo
    ].some(value => value === null || value === undefined || String(value).trim() === ''))) {
      this.toaster.show('Please fill all rows properly', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }

    const payload = this.serviceRows.map(x => ({
      id: x.id || 0,
      oemModelId: this.SelectedoemmodelId,
      noofservice: this.noOfServices,

      seqno: x.serviceSeqId,
      srNo: x.serviceName,

      daysFrom: x.daysFrom,
      daysTo: x.daysTo,

      journeyFrom: x.kmFrom,
      journeyTo: x.kmTo,

      serviceFrom: x.serviceFrom,
      serviceHead: x.serviceHeadId,
      serviceType: x.serviceTypeId,

      effectiveDate: this.effectiveDate
    }));


    this.modelwiseservicescheduleservice.saveServiceSchedule(payload).subscribe({
      next: () => {
        Swal.fire({
          icon: 'success',
          title: this.isEditMode ? 'Updated Successfully' : 'Saved Successfully',
          showConfirmButton: false,
          timer: 1500
        });
        this.resetForm();
        this.loadList();
      },
      error: err => console.error(err)
    });
  }
  loadList() {

    this.modelwiseservicescheduleservice
      .getModelwiseservicescheduleList(
        this.searchModelId,
        this.searchDate
      )
      .subscribe({
        next: (res: any) => {
          this.scheduleList = res;
          this.collectionSize = res.length;

          this.refreshPagedData();
        },
        error: err => console.error(err)
      });
  }
  refreshPagedData() {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.pagedList = this.scheduleList.slice(start, end);
  }
  pageChange(page: number) {
    this.page = page;
    this.refreshPagedData();
  }

  downloadExcel(): void {
    if (this.exporting) return;
    const rows = this.scheduleList ?? [];
    if (!rows.length) {
      this.toaster.show('There are no records to export.', {
        classname: 'bg-warning text-dark',
        delay: 4000
      });
      return;
    }

    this.exporting = true;
    const worksheet = XLSX.utils.json_to_sheet(rows.map((item: any, index: number) => ({
      'Sr. No.': index + 1,
      'OEMModel Name': item.modelName,
      'Days From': item.daysFrom,
      'Days To': item.daysTo,
      'ODO From': item.journeyFrom,
      'ODO To': item.journeyTo,
      'Service From': item.serviceFrom == 2 ? 'Date of Sale' : 'Date of Purchase',
      'Service Head': item.serviceHeadName || item.serviceHead,
      'Service Type': item.serviceTypeName || item.serviceType,
      'Effective Date': item.effectiveDate
    })));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Service Schedule');
    XLSX.writeFile(workbook, 'Model_Wise_Service_Schedule.xlsx');
    this.exporting = false;
  }
  edit(item: any) {
    if (!this.isAdminOrSuperAdmin || !this.canEdit) return;

    this.isEditMode = true;

    //  correct binding
    this.SelectedoemmodelId = item.oemModelId;
    this.effectiveDate = item.effectiveDate;

    //  API CALL
    this.modelwiseservicescheduleservice
      .getModelwiseservicescheduleList(item.oemModelId, this.toDateInput(item.effectiveDate))
      .subscribe({
        next: (res: any) => {

          if (res && res.length > 0) {

            //  FIXED
            this.SelectedoemmodelId = res[0].oemModelId;
            this.noOfServices = res[0].noofservice;
            this.effectiveDate = res[0].effectiveDate
              ? res[0].effectiveDate.split('T')[0]
              : null;

            //  rows mapping
            this.serviceRows = res.map((x: any) => ({
              id: x.id,
              serviceSeqId: x.seqno,
              serviceName: x.srNo,

              daysFrom: x.daysFrom,
              daysTo: x.daysTo,

              kmFrom: x.journeyFrom,
              kmTo: x.journeyTo,

              serviceFrom: x.serviceFrom,

              //  MUST BE ID
              serviceHeadId: x.serviceHeadId,
              serviceTypeId: x.serviceTypeId,

              serviceTypeList: []
            }));

            //  load service type for each row
            this.serviceRows.forEach(row => {
              if (row.serviceHeadId) {
                this.loadservicetypemodel(row, true);
              }
            });

            //  load model variants
            this.onModelChange();
          }
        },
        error: err => console.error(err)
      });
  }

  async delete(item: any): Promise<void> {
    if (!this.isAdminOrSuperAdmin || !this.canDelete) {
      this.toaster.show('You do not have permission to delete service schedules.', {
        classname: 'bg-danger text-white',
        delay: 3000
      });
      return;
    }

    const confirmation = await Swal.fire({
      icon: 'warning',
      title: 'Delete service schedule?',
      text: `${item.modelName} - ${item.srNo} (effective ${this.toDateInput(item.effectiveDate)}) will be permanently deleted.`,
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#dc3545'
    });
    if (!confirmation.isConfirmed) return;

    this.modelwiseservicescheduleservice.deleteServiceSchedule(item.id).subscribe({
      next: () => {
        Swal.fire({
          icon: 'success',
          title: 'Deleted',
          text: 'The service schedule record was deleted.',
          timer: 1500,
          showConfirmButton: false
        });
        if (this.pagedList.length === 1 && this.page > 1) {
          this.page--;
        }
        this.loadList();
      },
      error: error => {
        console.error('Unable to delete model-wise service schedule.', error);
        Swal.fire({
          icon: 'error',
          title: 'Delete failed',
          text: error?.error?.message || 'Could not delete the service schedule record.'
        });
      }
    });
  }

  resetForm() {
    this.isEditMode = false;
    this.editId = 0;
    this.SelectedoemmodelId = null;
    this.noOfServices = 0;
    this.effectiveDate = null;
    this.serviceRows = [];
    this.modelvarientList = [];
  }

  searchModelId: any = '';
  searchDate: any = '';


  search() {

    this.loadList();
    this.modelwiseservicescheduleservice.getModelwiseservicescheduleList(
      this.searchModelId,
      this.searchDate
    ).subscribe({
      next: (res: any) => {
        this.scheduleList = res;
      },
      error: err => console.error(err)
    });
  }


  //  Navigate to Add Page
  goToAdd() {
    this.router.navigate(['/add-service-schedule']);
  }
}
