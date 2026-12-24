import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbPagination, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { SharedModule } from '../../../shared/shared.module';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { NewFreeServiceClaimReportService } from '../../../core/services/new-free-service-claim-report';
import { getDefaultDateRange } from '../../../shared/date-range';

@Component({
  selector: 'app-new-free-service-claim-report',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPagination, SharedModule,NgbTooltipModule],
  templateUrl: './new-free-service-claim-report.html',
  styleUrl: './new-free-service-claim-report.scss'
})
export class NewFreeServiceClaimReport implements OnInit {
  private storageService = inject(StorageService);
  private loader = inject(LoaderService);
  private toaster = inject(ToastService);
  private locationMasterService = inject(LocationMasterService);
  private reportService = inject(NewFreeServiceClaimReportService);
  private cdr = inject(ChangeDetectorRef);

  dataSource: any[] = [];
  locationList: any[] = [];
  dealerCode: string | null = null;
  isSuperAdmin = false;
  exporting = false;

  page = 1;
  pageSize = 25;
  collectionSize = 0;

  filterFormData = {
    fromDate: '',
    toDate: '',
    locationCode: '',
    claimNo: '',
    chassisNo: '',
    status: ''
  };

  constructor() {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }
  }

  ngOnInit(): void {
    this.initDefaultDates();
    this.loadWorkShopLocations();
    this.onSearch();
  }

  private initDefaultDates(): void {
    Object.assign(this.filterFormData, getDefaultDateRange());
  }

  loadWorkShopLocations(): void {
    this.locationMasterService.getLocationByDealerCodeAndAreaId(this.dealerCode, 2).subscribe({
      next: (res: any) => {
        this.locationList = Array.isArray(res) ? res : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.locationList = [];
        this.cdr.detectChanges();
      }
    });
  }

  getLocationName(code: string): string {
    return this.locationList.find(x => x.loccode === code)?.locname || code || '-';
  }

  private getEffectiveDealerCode(): string {
    const selectedLoc = this.locationList.find(x => x.loccode === this.filterFormData.locationCode);
    return (selectedLoc ? selectedLoc.dealerCode : this.dealerCode) || '';
  }

  onSearch(): void {
    this.page = 1;
    this.loadReport();
  }

  resetFilters(): void {
    this.initDefaultDates();
    this.filterFormData = {
      fromDate: this.filterFormData.fromDate,
      toDate: this.filterFormData.toDate,
      locationCode: '',
      claimNo: '',
      chassisNo: '',
      status: ''
    };
    this.page = 1;
    this.pageSize = 25;
    this.onSearch();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadReport();
  }

  loadReport(): void {
    const selectedLoc = this.locationList.find(x => x.loccode === this.filterFormData.locationCode);
    const _dealerCode = selectedLoc ? selectedLoc.dealerCode : this.dealerCode;

    this.loader.show();
    this.reportService.getSavedClaimReport({
      dealerCode: _dealerCode || '',
      locationCode: this.filterFormData.locationCode,
      claimNo: this.filterFormData.claimNo,
      chassisNo: this.filterFormData.chassisNo,
      status: this.filterFormData.status,
      fromDate: this.filterFormData.fromDate,
      toDate: this.filterFormData.toDate,
      pageIndex: this.page,
      pageSize: this.pageSize
    }).subscribe({
      next: (res: any) => {
        this.dataSource = res?.data || [];
        this.collectionSize = res?.totalRecords || 0;
        this.loader.hide();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.loader.hide();
        this.toaster.show('Something went wrong.', { classname: 'bg-danger text-white', delay: 5000 });
        this.cdr.detectChanges();
      }
    });
  }

  exportExcel(): void {
    if (this.exporting) return;
    this.exporting = true;
    this.loader.show();

    this.reportService.exportSavedClaimReport({
      dealerCode: this.getEffectiveDealerCode(),
      locationCode: this.filterFormData.locationCode,
      claimNo: this.filterFormData.claimNo,
      chassisNo: this.filterFormData.chassisNo,
      status: this.filterFormData.status,
      fromDate: this.filterFormData.fromDate,
      toDate: this.filterFormData.toDate
    }).subscribe({
      next: (blob: Blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `NewFreeServiceClaimReport_${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.exporting = false;
        this.loader.hide();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error(err);
        this.exporting = false;
        this.loader.hide();
        this.toaster.show('Failed to export Excel.', { classname: 'bg-danger text-white', delay: 5000 });
        this.cdr.detectChanges();
      }
    });
  }
}