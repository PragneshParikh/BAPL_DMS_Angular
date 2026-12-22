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
  selector: 'app-stock-aging-movement',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltip],
  templateUrl: './stock-aging-movement.html',
  styleUrl: './stock-aging-movement.scss'
})
export class StockAgingMovement implements OnInit {
  readonly SUBMENU_ID = 182;

  dealerCode = '';
  isSuperAdmin = false;
  canDownload = false;

  

  rows: StockAgingMovementRow[] = [];
  dealerList: ReportDealerOption[] = [];
  locationList: ReportLocationOption[] = [];

  filterData: {
    selectedDealerCode: string;
    selectedLocation: ReportLocationOption | null;
    invoiceNo: string;
    partCode: string;
    fromDate: string;
    toDate: string;
    movementBucket: '' | MovementBucket;
  } = {
    selectedDealerCode: '',
    selectedLocation: null,
    invoiceNo: '',
    partCode: '',
    fromDate: '',
    toDate: '',
    movementBucket: ''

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

  ngOnInit(): void {
    this.initDefaultDates();
    this.getDealerList();
  }

  private toLocalDateInput(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  initDefaultDates(): void {
    const to = new Date();
    const from = new Date(to.getFullYear(), to.getMonth(), 1);
    this.filterData.toDate = this.toLocalDateInput(to);
    this.filterData.fromDate = this.toLocalDateInput(from);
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
      invoiceNo: this.filterData.invoiceNo,
      partCode: this.filterData.partCode,
      fromDate: this.filterData.fromDate,
      toDate: this.filterData.toDate,
      movementBucket: this.filterData.movementBucket
    }).subscribe({
      next: (res) => {
        this.loader.hide();
        this.rows = (res ?? []).map(r => ({
          ...r,
          dealerName: this.dealerList.find(d => d.dealerCode === r.dealerCode)?.dealerName || r.dealerName || r.dealerCode
        }));
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Unable to load Stock Aging & Movement report.', {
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
    this.filterData.invoiceNo = '';
    this.filterData.partCode = '';
    this.filterData.movementBucket = '';
    this.initDefaultDates();
    this.rows = [];
    this.loadLocationList();
  }

  exportExcel(): void {
    if (!this.rows.length) {
      this.toaster.show('No data available to export.', { classname: 'bg-warning text-dark', delay: 3000 });
      return;
    }

    const excelData = this.rows.map((r, i) => ({
      'Sr No': i + 1,
      'Dealer Name': r.dealerName || 'Unknown',
      'Dealer Code': r.dealerCode,
      'Location Code': r.locCode,
      'Invoice No': r.invoiceNo,
      'Part Code': r.partCode,
      'Part Name': r.partName,
      'Inward Date': this.formatDateOnly(r.inwardDate),
      'Inward Qty': r.inwardQty,
      'Rate': r.purchaseRate,
      'SGST': r.sgst,
      'CGST': r.cgst,
      'IGST': r.igst,
      'Taxable Amount': r.taxableAmount,
      'Net Amount': r.netAmount,
      'Total Sold Qty': r.totalSoldQty,
      // 'First Sale Date': r.firstSaleDate ?? '',
      // 'Last Sale Date': r.lastSaleDate ?? '',
      'First Sale Date': this.formatDateOnly(r.firstSaleDate),
      'Last Sale Date': this.formatDateOnly(r.lastSaleDate),
      'Days Since Inward': r.daysSinceInward,
      'Days to First Sale': r.initialNoMovementDays ?? '',
      'Days Since Last Sale': r.daysSinceLastSale ?? '',
      'Stock Speed': r.movementBucket
    }));

    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Parts Movement & Sales Report');
    XLSX.writeFile(wb, 'PartsMovementAndSalesReport.xlsx');
  }


  private formatDateOnly(value?: string | Date | null): string {
  if (!value) return '';

  if (typeof value === 'string') {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}-${match[2]}-${match[1]}`; // dd-MM-yyyy
    }
  }

  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}
}