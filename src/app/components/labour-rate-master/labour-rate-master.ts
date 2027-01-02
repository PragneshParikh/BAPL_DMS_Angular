// src\app\components\labour-rate-master\labour-rate-master.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LabourMasterService } from '../../core/services/labourmaaster-service';
import Swal from 'sweetalert2';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';
import { Form22MasterService } from '../../core/services/form22masterservice';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { StorageService } from '../../core/services/storage';
import { JobCardService } from '../../core/services/job-card-service';
import { debug } from 'console';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { SearchDebouncer, filterRows } from '../../shared/search/table-search';
@Component({
  selector: 'app-labour-rate-master',
  imports: [FormsModule, CommonModule, NgbTooltipModule, NgbPaginationModule],
  templateUrl: './labour-rate-master.html',
  styleUrl: './labour-rate-master.scss',
})
export class LabourRateMaster implements OnInit {
  sortColumn: string;
  sortDirection: string;
  page: number;
  pagedData: any;
  readonly SUBMENU_ID = 55;
  canEdit = false;
  canDownload = false;
  constructor(
    private LabourMasterService: LabourMasterService,
    private storageService: StorageService,
    private jobCardService: JobCardService,
    private form22service: Form22MasterService,
    private loader: LoaderService,
    private menuAccess: MenuAccessService
  ) {
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  showEditPopup = false;
  showPartwiseEditPopup = false;
  rateType: string = '';
  oemModels: any[] = [];
  modelWiseLabourList: any[] = [];
  selectedLabour: any = {};
  selectedPartwiseLabour: any = {};
  pagedModelWiseLabourList: any[] = [];
  partWiseLabourList: any[] = [];
  pagedPartWiseLabourList: any[] = [];
  // 02.01.2027 search runs on the loaded rows, over every column shown (the API searched only a few columns)
  private allModelWise: any[] = [];
  private allPartWise: any[] = [];
  private readonly modelFields = ['labourCode', 'labourDescription', 'labourRate', 'oemModelName', 'cityTier', 'sgst', 'cgst', 'igst',
    'hsnCode', 'jobTypeName', 'serviceHeadName', 'servicetypeName', 'createdDate', 'effectiveDate'];
  private readonly partFields = ['labourCode', 'labourName', 'partCode', 'partDescription', 'oemModelName', 'cityTier', 'labourRate',
    'labourHours', 'labourHrs', 'cgst', 'sgst', 'igst', 'jobTypeName', 'serviceHeadName', 'servicetypeName', 'createdDate',
    'effectiveDate', 'dealerSearch', 'hsnCode'];

  // 02.01.2027 own pagination per grid (model-wise / part-wise); before both shared one page count and the
  // part-wise grid had no pager at all
  pageSize = 10;
  readonly pageSizes = [10, 25, 50, 100];
  currentPage = 1;        // model-wise grid
  partPage = 1;           // part-wise grid
  totalPages = 0;

  selectedJobtype: any = '';
  jobTypeList: any[] = [];
  serviceHeadList: any[] = [];
  serviceTypeList: any[] = [];
  selectedServiceHead: any;
  selectedServiceType: string;
  searchText: string = '';
  private searchDebounce = new SearchDebouncer(200);   // search runs as you type (one request per pause)

  isSuperAdmin: boolean = false;

  ngOnInit(): void {

    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

    this.loadOemModels();
    // 02.01.2027 load both lists once; the search then filters them on the page
    this.loadModelWiseLabourRateList('');
    this.loadPartWiseLabourRateList('');
    this.loadJobTypes();
  }
  // =========================
  // Load OEM Models
  // =========================
  loadOemModels() {

    this.form22service.getOemModelList().subscribe({
      next: (res: any) => {
        this.oemModels = res;
      },
      error: (err) => {
        console.error('Error fetching OEM Models', err);
      }
    });
  }
  onSearch(): void {
    this.searchDebounce.run(() => this.applySearch());
  }

  /** Filters both grids from the loaded rows: any column, case-insensitive, several words = all must match. */
  applySearch(): void {
    this.modelWiseLabourList = filterRows(this.allModelWise, this.searchText, this.modelFields);
    this.partWiseLabourList = filterRows(this.allPartWise, this.searchText, this.partFields);
    this.currentPage = 1;
    this.partPage = 1;
    this.refreshModelPage();
    this.refreshPartPage();
  }

  get hasSearch(): boolean { return !!(this.searchText || '').trim(); }
  // 02.01.2027 no Rate Type = all records of both grids; a Rate Type shows only that grid
  get showModelGrid(): boolean { return !this.rateType || this.rateType === 'Modelwise Labour Rate'; }
  get showPartGrid(): boolean { return !this.rateType || this.rateType === 'Partwise Labour Rate'; }

  resetFilters(): void {
    this.searchDebounce.cancel();
    this.rateType = '';
    this.searchText = '';
    this.applySearch();
  }
  loadModelWiseLabourRateList(searchText: string): void {
    this.loader.show();

    this.LabourMasterService.getLabourMasterModelwiseListApi('').subscribe({
      next: (res: any) => {
        this.loader.hide();
        this.allModelWise = (res?.data || res || []) as any[];
        this.applySearch();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load labour list'
        });
      }
    });
  }

  loadPartWiseLabourRateList(searchText: string): void {
    this.loader.show();

    this.LabourMasterService.getLabourMasterPartwiseListApi('').subscribe({
      next: (res: any) => {
        this.loader.hide();
        // 02.01.2027 rows without a dealer (common rate for all dealers) are found by typing "null" or "dealer=null"
        this.allPartWise = ((res?.data || res || []) as any[]).map(r => {
          const dc = String(r?.dealerCode ?? '').trim();
          return { ...r, dealerSearch: dc ? `${dc} dealer=${dc}` : 'null dealer=null' };
        });
        this.applySearch();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to load labour list'
        });
      }
    });
  }

  refreshModelPage(): void {
    const list = this.modelWiseLabourList || [];
    this.totalPages = Math.max(1, Math.ceil(list.length / this.pageSize));
    if (this.currentPage > this.totalPages) this.currentPage = this.totalPages;
    const start = (this.currentPage - 1) * this.pageSize;
    this.pagedModelWiseLabourList = list.slice(start, start + this.pageSize);
  }

  refreshPartPage(): void {
    const list = this.partWiseLabourList || [];
    const pages = Math.max(1, Math.ceil(list.length / this.pageSize));
    if (this.partPage > pages) this.partPage = pages;
    const start = (this.partPage - 1) * this.pageSize;
    this.pagedPartWiseLabourList = list.slice(start, start + this.pageSize);
  }

  onPageSizeChange(): void {
    this.currentPage = 1;
    this.partPage = 1;
    this.refreshModelPage();
    this.refreshPartPage();
  }

  /** "Showing 1-10 of 250" */
  rangeText(page: number, total: number): string {
    if (!total) return 'No records';
    const from = (page - 1) * this.pageSize + 1;
    return `Showing ${from}-${Math.min(page * this.pageSize, total)} of ${total}`;
  }

  /** kept for old callers */
  setPage(page: number): void {
    this.currentPage = page;
    this.refreshModelPage();
  }

  openEditPopup(item: any): void {
    this.selectedLabour = {
      ...item
    };
    if (this.selectedLabour.jobType) {
      this.jobCardService.getServiceHead(
        this.selectedLabour.jobType
      ).subscribe({
        next: (res: any) => {
          this.serviceHeadList = res;
          if (this.selectedLabour.serviceHead) {
            this.jobCardService.getServiceType(this.selectedLabour.serviceHead)
              .subscribe({
                next: (typeRes: any) => {
                  this.serviceTypeList = typeRes;
                }
              });
          }
        }
      });
    }
    this.showEditPopup = true;
  }
  openPartwiseEditPopup(item: any): void {
    this.selectedPartwiseLabour = {
      ...item
    };
    if (this.selectedPartwiseLabour.jobType) {
      this.jobCardService.getServiceHead(
        this.selectedPartwiseLabour.jobType
      ).subscribe({
        next: (res: any) => {
          this.serviceHeadList = res;
          if (this.selectedPartwiseLabour.serviceHead) {
            this.jobCardService.getServiceType(this.selectedPartwiseLabour.serviceHead)
              .subscribe({
                next: (typeRes: any) => {
                  this.serviceTypeList = typeRes;
                }
              });
          }
        }
      });
    }
    this.showPartwiseEditPopup = true;
  }
  closePopup(): void {
    this.showEditPopup = false;
    this.showPartwiseEditPopup = false;
  }

  loadJobTypes() {
    this.jobCardService.getJobType().subscribe({
      next: (res) => {
        this.jobTypeList = res;
      },
      error: (err) => {
        console.error('Error fetching job types', err);
      }
    });
  }

  onJobType(type: 'model' | 'part'): void {

    if (type === 'model') {
      if (!this.selectedLabour.jobType) {
        return;
      }

      this.jobCardService
        .getServiceHead(
          this.selectedLabour.jobType
        )
        .subscribe({
          next: (res: any) => {

            this.serviceHeadList = res;

          }
        });

    }

    else {

      if (!this.selectedPartwiseLabour.jobType) {
        return;
      }

      this.jobCardService
        .getServiceHead(
          this.selectedPartwiseLabour.jobType
        )
        .subscribe({
          next: (res: any) => {
            this.serviceHeadList = res;
          }
        });

    }

  }


  // =========================================
  // SERVICE HEAD CHANGE
  // =========================================

  onServiceHeadChange(type: 'model' | 'part'): void {
    this.serviceTypeList = [];

    // MODELWISE

    if (type === 'model') {

      this.selectedLabour.servicetype = '';

      this.jobCardService
        .getServiceType(
          this.selectedLabour.serviceHead
        )
        .subscribe({

          next: (res: any) => {

            this.serviceTypeList = res;

            // AUTO SELECT SINGLE

            if (
              this.serviceTypeList.length === 1
            ) {

              this.selectedLabour.servicetype =
                this.serviceTypeList[0].id;

            }

          }

        });

    }

    // PARTWISE

    else {

      this.selectedPartwiseLabour.servicetype = '';

      this.jobCardService
        .getServiceType(
          this.selectedPartwiseLabour.serviceHead
        )
        .subscribe({

          next: (res: any) => {

            this.serviceTypeList = res;

            // AUTO SELECT SINGLE

            if (
              this.serviceTypeList.length === 1
            ) {

              this.selectedPartwiseLabour.servicetype =
                this.serviceTypeList[0].id;

            }

          }

        });

    }

  }

  loadServiceType(serviceHeadId: number, isEdit = false) {

    this.jobCardService
      .getServiceType(serviceHeadId)
      .subscribe((res: any[]) => {

        this.serviceTypeList = res;

        // EDIT MODE
        if (isEdit) {

          this.selectedServiceType = '';

          return;
        }

        // SINGLE VALUE AUTO SELECT
        if (this.serviceTypeList.length === 1) {

          this.selectedServiceType =
            this.serviceTypeList[0].id;

        }
        else {

          this.selectedServiceType = '';

        }

      });
  }

  updateLabour(): void {
    this.loader.show();
    this.LabourMasterService.updateLabourMasterDataApi(this.selectedLabour).subscribe({
      next: (res: any) => {
        this.loader.hide();
        Swal.fire({
          icon: 'success',
          title: 'Success',
          text: res.message || 'Updated Successfully'
        });
        this.showEditPopup = false;
        this.loadModelWiseLabourRateList(this.searchText);
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text:
            'Update Failed'
        });
      }
    });
  }

  updatePartwiseLabour(): void {
    this.loader.show();
    this.LabourMasterService.updatePartWiseLabourMasterDataApi(this.selectedPartwiseLabour).subscribe({
      next: (res: any) => {
        this.loader.hide();
        Swal.fire({
          icon: 'success',
          title: 'Success',
          text: res.message || 'Updated Successfully'
        });
        this.showPartwiseEditPopup = false;
        this.loadPartWiseLabourRateList(this.searchText);
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text:
            'Update Failed'
        });
      }
    });
  }

  sort(column: string, grid?: 'model' | 'part') {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    if ((grid ?? (this.rateType === 'Modelwise Labour Rate' ? 'model' : 'part')) === 'model') {

      [this.allModelWise, this.modelWiseLabourList].forEach(l => l.sort((a, b) => {
        let valueA = a[column] ?? '';
        let valueB = b[column] ?? '';

        if (column === 'isLabourRateActive') {
          valueA = valueA ? 1 : 0;
          valueB = valueB ? 1 : 0;
        }

        const result = valueA > valueB ? 1 : valueA < valueB ? -1 : 0;
        return this.sortDirection === 'asc' ? result : -result;
      }));

    } else {

      [this.allPartWise, this.partWiseLabourList].forEach(l => l.sort((a, b) => {
        let valueA = a[column] ?? '';
        let valueB = b[column] ?? '';

        if (column === 'isActive') {
          valueA = valueA ? 1 : 0;
          valueB = valueB ? 1 : 0;
        }

        const result = valueA > valueB ? 1 : valueA < valueB ? -1 : 0;
        return this.sortDirection === 'asc' ? result : -result;
      }));

    }

    this.refreshTable();
  }

  /** 02.01.2027 sorting applies to the whole list, then the current page is shown again */
  refreshTable() {
    this.refreshModelPage();
    this.refreshPartPage();
  }
  downloadExcel(): void {
    if (!this.rateType) {
      Swal.fire({
        icon: 'warning',
        title: 'Select Rate Type',
        text: 'Please select a Rate Type before exporting.'
      });
      return;
    }

    const isModelWise = this.rateType === 'Modelwise Labour Rate';

    this.loader.show();
    this.LabourMasterService.downloadLabourRateMasterExcel(this.rateType).subscribe({
      next: (blob: Blob) => {
        this.loader.hide();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${isModelWise ? 'ModelWiseLabourRateMaster' : 'PartWiseLabourRateMaster'}_${new Date().getTime()}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        this.loader.hide();
        console.error('Excel download error', err);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to download Excel file.'
        });
      }
    });
  }
}
