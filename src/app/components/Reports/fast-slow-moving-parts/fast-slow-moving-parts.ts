import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import * as XLSX from 'xlsx';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { DealerService } from '../../../core/services/dealer-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import {
  StockAgingMovementService,
  StockAgingMovementRow,
  MovementBucket
} from '../../../core/services/stock-aging-movement';
import { ReportDealerOption, ReportLocationOption } from '../../../ViewModels/models/stock-reports.model';

@Component({
  selector: 'app-fast-slow-moving-parts',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltip],
  templateUrl: './fast-slow-moving-parts.html',
  styleUrl: './fast-slow-moving-parts.scss'
})
export class FastSlowMovingParts implements OnInit {
  readonly SUBMENU_ID = 183;

  dealerCode = '';
  isSuperAdmin = false;
  canDownload = false;

  allRows: StockAgingMovementRow[] = [];
  activeTab: 'All' | MovementBucket = 'All';

  dealerList: ReportDealerOption[] = [];
  locationList: ReportLocationOption[] = [];

  filterData: {
    selectedDealerCode: string;
    selectedLocation: ReportLocationOption | null;
    partCode: string;
  } = {
    selectedDealerCode: '',
    selectedLocation: null,
    partCode: ''
  };

  constructor(
    private storageService: StorageService,
    private loader: LoaderService,
    private toaster: ToastService,
    private dealerMasterService: DealerService,
    private locationMasterService: LocationMasterService,
    private menuAccess: MenuAccessService,
    private reportService: StockAgingMovementService
  ) {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }
  }

  get isMultiDealer(): boolean {
    return (this.dealerCode || '').includes(',');
  }

  get filteredRows(): StockAgingMovementRow[] {
    return this.activeTab === 'All'
      ? this.allRows
      : this.allRows.filter(r => r.movementBucket === this.activeTab);
  }

  get counts() {
    return {
      all: this.allRows.length,
      fast: this.allRows.filter(r => r.movementBucket === 'Fast').length,
      medium: this.allRows.filter(r => r.movementBucket === 'Medium').length,
      slow: this.allRows.filter(r => r.movementBucket === 'Slow').length
    };
  }

  ngOnInit(): void {
    this.getDealerList();
  }

  getDealerList(): void {
    this.loader.show();
    this.dealerMasterService.getDealerDropdown(this.dealerCode).subscribe({
      next: (res: any) => {
        this.loader.hide();
        this.dealerList = res?.data ?? [];
        if (!this.dealerCode || this.isMultiDealer) {
          this.dealerList.unshift({
            dealerCode: 'ALL',
            dealerName: this.isMultiDealer ? 'All My Dealers' : 'All'
          });
        }
        this.filterData.selectedDealerCode =
          this.isMultiDealer ? 'ALL' : (this.dealerCode || (this.isSuperAdmin ? 'ALL' : ''));
        this.loadLocationList();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Unable to load dealers.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  onDealerChange(): void {
    this.filterData.selectedLocation = null;
    this.loadLocationList();
  }

  private loadLocationList(): void {
    const selectedDealerCode = this.filterData.selectedDealerCode;
    const dealerCode = selectedDealerCode && selectedDealerCode !== 'ALL' ? selectedDealerCode : null;

    this.locationList = [];
    this.loader.show();
    this.locationMasterService.getLocationDropdownByDealerCode(dealerCode).subscribe({
      next: (locations: ReportLocationOption[]) => {
        this.loader.hide();
        this.locationList = (locations ?? [])
          .filter(loc => Number(loc.locareaidno) === 2)
          .filter(loc => !this.isMultiDealer || this.dealerList.some(d => d.dealerCode === loc.dealercode))
          .map(loc => ({
            ...loc,
            dealerName: this.dealerList.find(d => d.dealerCode === loc.dealercode)?.dealerName
          }));
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Unable to load locations.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  getLocationLabel(location: ReportLocationOption): string {
    const name = location.locname || location.loccode || 'Unknown location';
    return this.filterData.selectedDealerCode === 'ALL'
      ? `${location.dealerName || location.dealercode} - ${name}`
      : name;
  }

  searchReport(): void {
    const dealerCode =
      this.filterData.selectedDealerCode === 'ALL' ? null : this.filterData.selectedDealerCode;

    this.loader.show();
    this.reportService.getReport({
      dealerCode: this.filterData.selectedLocation?.dealercode ?? dealerCode,
      locCode: this.filterData.selectedLocation?.loccode ?? null,
      partCode: this.filterData.partCode
    }).subscribe({
      next: (res) => {
        this.loader.hide();
        this.allRows = (res ?? []).map(r => ({
          ...r,
          dealerName: this.dealerList.find(d => d.dealerCode === r.dealerCode)?.dealerName || r.dealerName || r.dealerCode
        }));
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Unable to load Fast / Slow Moving Parts report.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  resetForm(): void {
    this.filterData.selectedDealerCode =
      this.isMultiDealer ? 'ALL' : (this.dealerCode || (this.isSuperAdmin ? 'ALL' : ''));
    this.filterData.selectedLocation = null;
    this.filterData.partCode = '';
    this.activeTab = 'All';
    this.allRows = [];
    this.loadLocationList();
  }

  exportExcel(): void {
    if (!this.filteredRows.length) {
      this.toaster.show('No data available to export.', { classname: 'bg-warning text-dark', delay: 3000 });
      return;
    }

    const excelData = this.filteredRows.map((r, i) => ({
      'Sr No': i + 1,
      'Dealer Name': r.dealerName || 'Unknown',
      'Dealer Code': r.dealerCode,
      'Location Code': r.locCode,
      'Invoice No': r.invoiceNo,
      'Part Code': r.partCode,
      'Part Name': r.partName,
      'Inward Qty': r.inwardQty,
      'Total Sold Qty': r.totalSoldQty,
      'Last Sale Date': r.lastSaleDate ?? '',
      'Days Since Inward': r.daysSinceInward,
      'Days Since Last Sale': r.daysSinceLastSale ?? '',
      'Movement Bucket': r.movementBucket
    }));

    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `FastSlow_${this.activeTab}`);
    XLSX.writeFile(wb, `FastSlowMovingParts_${this.activeTab}.xlsx`);
  }
}