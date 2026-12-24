// src\app\components\free-service-rate\free-service-rate-list\free-service-rate-list.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SharedModule } from '../../../shared/shared.module';
import { NgbModal, NgbPagination } from '@ng-bootstrap/ng-bootstrap';
import { OemmodelMasterService } from '../../../core/services/oemmodel-master-service';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { FreeServiceRate } from '../free-service-rate';
import { Route, Router } from '@angular/router';
import { FreeServiceRateService } from '../../../core/services/free-service-rate';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { exportExcelFile } from '../../../shared/excel-export';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-free-service-rate-list',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, SharedModule, NgbPagination],
  templateUrl: './free-service-rate-list.html',
  styleUrl: './free-service-rate-list.scss',
})
export class FreeServiceRateList implements OnInit {
  public searchTerm: string = '';
  exporting = false;
  dataSource: any[] = [];
  originalList: any[] = [];
  readonly SUBMENU_ID = 67;
  canCreate = false;
  sortColumn = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  // #region pagination variables
  page = 1;
  pageSize = 10;
  collectionSize = 0;

  isSuperAdmin: boolean;

  oemModel: string = '';

  oemModelList: any[] = [];

  constructor(
    private oemModelMasterService: OemmodelMasterService,
    private loader: LoaderService,
    private toast: ToastService,
    private router: Router,
    private freeServiceRateService: FreeServiceRateService,
    private menuAccess: MenuAccessService
  ) { 
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
  }

  ngOnInit(): void {
    this.getOEMModelList();
    this.getFreeServiceModelList();
  }

  newFreeServiceRate() {

  }

  onSearch() {

  }

  resetFilters(): void {
    this.oemModel = '';
    this.page = 1;
    this.getFreeServiceModelList();
  }

  exportToExcel(): void {
    if (!this.dataSource.length) {
      this.toast.show('There are no free-service rates to export.', { classname: 'bg-warning text-white', delay: 4000 });
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['Model Name', 'Effective Date', 'Created Date'],
        this.dataSource.map(rate => [
          rate?.oemModelName ?? '',
          rate?.effectiveDate ? new Date(rate.effectiveDate) : '',
          rate?.createdDate ? new Date(rate.createdDate) : ''
        ]),
        `Free_Service_Rates_${getDefaultDateRange().toDate}`,
        'Service Rates'
      );
    } catch (error) {
      this.toast.show(error instanceof Error ? error.message : 'Could not export free-service rates.', {
        classname: 'bg-warning text-white', delay: 5000
      });
    } finally {
      this.exporting = false;
    }
  }

  onPageChange(event: any) {

  }

  addNewOEMRate() {
    const value = Date.now() + '|' + 0;
    const encPO = btoa(value);
    this.router.navigate(['/free-service-rate', encPO], { state: { oemModelList: this.oemModelList } });
  }

  getOEMModelList() {
    this.loader.show();
    this.oemModelMasterService.getOEMModelByStatus(true).subscribe({
      next: (res) => {
        this.oemModelList = res
        this.loader.hide();
      },
      error: (err) => {
        console.error(err);
        this.loader.hide();
        this.toast.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  getFreeServiceModelList() {
    this.loader.show();
    this.freeServiceRateService.getByOEMModelId(null).subscribe({
      next: (res) => {
        this.originalList = res;
        this.dataSource = res;
        this.loader.hide();
      },
      error: (err) => {
        console.error(err);
        this.loader.hide();
        this.toast.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  openFreeServiceRateInfo(group) {
    const OEMModelId = group?.oemModelId || '0';
    const value = Date.now() + '|' + OEMModelId;
    const encPO = btoa(value);
    this.router.navigate(['/free-service-rate', encPO], { state: { oemModelList: this.oemModelList, serviceInfo: group } });
  }

  onChangeModel(event: any) {
    if (event) {
      this.dataSource = this.originalList.filter(x => x.oemModelId === Number(event.target.value));
    }
  }
}
