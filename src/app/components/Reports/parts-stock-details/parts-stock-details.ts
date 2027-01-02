import { SearchSelect } from '../../../shared/search-select/search-select';
// src\app\components\Reports\parts-stock-details\parts-stock-details.ts
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule, NgForm, ReactiveFormsModule } from '@angular/forms';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ReportService } from '../../../core/services/report.service';
import { ToastService } from '../../../shared/toaster/toast-service';
import { DealerService } from '../../../core/services/dealer-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import * as XLSX from 'xlsx';
import {
  PartsStockDetailsReportRow,
  ReportDealerOption,
  ReportLocationOption
} from '../../../ViewModels/models/stock-reports.model';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-parts-stock-details',
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgbTooltip, SearchSelect],
  templateUrl: './parts-stock-details.html',
  styleUrl: './parts-stock-details.scss',
})
export class PartsStockDetails implements OnInit, OnDestroy {
  @ViewChild('stockReportFilterForm') stockReportFilterForm!: NgForm
  dealerCode: string = '';
  isSuperAdmin: boolean = false;
  isDealer: boolean = false;
  readonly SUBMENU_ID = 93;
  /** 29.12.2026 read live: rights load after the page opens (sidebar refresh) and the page stays alive in its tab */
  get canDownload(): boolean { return this.menuAccess.canDownload(this.SUBMENU_ID); }

  partsStockData: PartsStockDetailsReportRow[] = [];
  dealerList: ReportDealerOption[] = [];
  locationList: ReportLocationOption[] = [];

  stockReportFilterFormData: {
    selectedDealerCode: string;
    selectedLocation: ReportLocationOption | null;
    fromDate: string;
    toDate: string;
  } = {
    selectedDealerCode: '',
    selectedLocation: null,
    fromDate: '',
    toDate: '',
  }

  constructor(
    private storageService: StorageService,
    private loader: LoaderService,
    private reportService: ReportService,
    private toaster: ToastService,
    private dealerMasterService: DealerService,
    private locationMasterService: LocationMasterService,
    private menuAccess: MenuAccessService,
    private router: Router
  ) {
    const role = (this.storageService.getRole() || '').trim().toLowerCase();
    this.isSuperAdmin = role === 'superadmin';
    this.isDealer = role === 'dealer';

    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }

  }


  /** 26.11.2026 BG employee mapped to several dealers (dealer code is a comma list) */
  get isMultiDealer(): boolean { return (this.dealerCode || '').includes(','); }

  // 29.12.2026 the page stays open in its tab (page tabs keep it alive): coming back to it after a Counter Bill /
  // Material Transfer / Stock Adjustment showed the old figures until Search was clicked. Now it reloads on return,
  // with the same filters.
  private navSub?: Subscription;
  private loadedOnce = false;

  ngOnInit(): void {
    this.initDefaultDates();
    this.getDealerList();
    this.navSub = this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe(e => {
      const path = (e.urlAfterRedirects || '').split('?')[0].replace(/\/+$/, '').toLowerCase();
      if (!this.loadedOnce || !path.endsWith('/parts-stock-details')) return;
      this.getPartsStockDetails();
    });
  }

  ngOnDestroy(): void {
    this.navSub?.unsubscribe();
  }

  initDefaultDates() {
    Object.assign(this.stockReportFilterFormData, getDefaultDateRange());
  }

  getDealerList() {
    this.loader.show();
    this.dealerMasterService.getDealerDropdown(this.dealerCode).subscribe({
      next: (res) => {
        this.loader.hide();
        this.dealerList = res.data ?? [];

        if (!this.dealerCode || this.isMultiDealer) {
          this.dealerList.unshift({ dealerCode: 'ALL', dealerName: this.isMultiDealer ? 'All My Dealers' : '' });
        }
        this.stockReportFilterFormData.selectedDealerCode =
          (this.isMultiDealer ? 'ALL' : (this.dealerCode || (this.isSuperAdmin ? 'ALL' : '')));
        this.loadLocationList();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    })
  }

  // onDealerChange(): void {
  //   this.stockReportFilterFormData.selectedLocation = null;
  //   this.loadLocationList();
  // }

  // private loadLocationList(): void {
  //   const selectedDealerCode = this.stockReportFilterFormData.selectedDealerCode;
  //   const dealerCode = selectedDealerCode && selectedDealerCode !== 'ALL'
  //     ? selectedDealerCode
  //     : null;

  //   this.locationList = [];
  //   this.loader.show();
  //   this.locationMasterService.getLocationDropdownByDealerCode(dealerCode).subscribe({
  //     next: (locations: ReportLocationOption[]) => {
  //       this.loader.hide();
  //       this.locationList = (locations ?? [])
  //        .filter(location => Number(location.locareaidno) === 2)
  //        .filter(location => !this.isMultiDealer || this.dealerList.some(d => d.dealerCode === location.dealercode)).map(location => ({
  //         ...location,
  //         dealerName: this.dealerList.find(dealer => dealer.dealerCode === location.dealercode)?.dealerName
  //       }));
  //       if (this.isDealer) {
  //         this.getPartsStockDetails();
  //       }
  //     },
  //     error: (err) => {
  //       this.loader.hide();
  //       console.error(err);
  //       this.toaster.show("Unable to load locations.", { classname: 'bg-danger text-white', delay: 5000 });
  //     }
  //   });
  // }

  onDealerChange(dealerCode?: string): void {
  if (dealerCode !== undefined) {
    this.stockReportFilterFormData.selectedDealerCode = dealerCode || 'ALL';
  }
  this.stockReportFilterFormData.selectedLocation = null;
  this.locationList = [];
  this.loadLocationList();
}

private loadLocationList(): void {
  const rawDealer = (this.stockReportFilterFormData.selectedDealerCode || '').trim();
  const selectedDealerUpper = rawDealer.toUpperCase();
  const dealerCode = rawDealer && selectedDealerUpper !== 'ALL' ? rawDealer : null;

  const allowedDealers = new Set(
    this.dealerList
      .map(d => (d.dealerCode || '').trim().toUpperCase())
      .filter(code => code && code !== 'ALL')
  );

  this.locationList = [];
  this.stockReportFilterFormData.selectedLocation = null;
  this.loader.show();

  this.locationMasterService.getLocationDropdownByDealerCode(dealerCode).subscribe({
    next: (locations: ReportLocationOption[]) => {
      this.loader.hide();

      const rows = Array.isArray(locations) ? locations : [];
      this.locationList = rows
        .filter(loc => Number(loc.locareaidno) === 2)
        .map(loc => {
          const locDealer = (loc.dealercode || '').trim();
          const matchedDealer = this.dealerList.find(
            d => (d.dealerCode || '').trim().toUpperCase() === locDealer.toUpperCase()
          );
          return {
            ...loc,
            dealercode: matchedDealer?.dealerCode || locDealer,
            dealerName: matchedDealer?.dealerName
          };
        })
        .filter(loc => {
          const locDealerUpper = (loc.dealercode || '').trim().toUpperCase();
          if (dealerCode) {
            return locDealerUpper === selectedDealerUpper;
          }
          if (this.isMultiDealer) {
            return allowedDealers.has(locDealerUpper);
          }
          return true;
        });

      if (this.isDealer && this.locationList.length === 1) {
        this.stockReportFilterFormData.selectedLocation = this.locationList[0];
      }

      if (this.isDealer) {
        this.getPartsStockDetails();
      }
    },
    error: (err) => {
      this.loader.hide();
      console.error(err);
      this.toaster.show('Unable to load locations.', { classname: 'bg-danger text-white', delay: 5000 });
    }
  });
}

compareLocations = (a: ReportLocationOption | null, b: ReportLocationOption | null): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  return (a.loccode || '').trim().toUpperCase() === (b.loccode || '').trim().toUpperCase();
};

  getLocationLabel(location: ReportLocationOption): string {
    const name = location.locname || location.loccode || 'Unknown location';
    return this.stockReportFilterFormData.selectedDealerCode === 'ALL'
      ? `${location.dealerName || location.dealercode} - ${name}`
      : name;
  }

  getPartsStockDetails() {
    this.loader.show();
    const dealerCode = this.stockReportFilterFormData.selectedDealerCode === "ALL" ? null : this.stockReportFilterFormData.selectedDealerCode;
    const selectedLocation = this.stockReportFilterFormData.selectedLocation;
    const fromDate = new Date(this.stockReportFilterFormData.fromDate);
    const toDate = new Date(this.stockReportFilterFormData.toDate);

    this.reportService.getPartsStockDetailsByDealer(
      0,
      fromDate,
      toDate,
      dealerCode,
      selectedLocation?.loccode ?? null,
      selectedLocation?.dealercode ?? null
    ).subscribe({
      next: (res) => {
        this.loader.hide();
        this.loadedOnce = true;
        this.partsStockData = res;
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  resetForm() {
    this.stockReportFilterFormData = {
      selectedDealerCode: (this.isMultiDealer ? 'ALL' : (this.dealerCode || (this.isSuperAdmin ? 'ALL' : ''))),
      selectedLocation: null,
      fromDate: this.stockReportFilterFormData.fromDate,
      toDate: this.stockReportFilterFormData.toDate,
    }
    this.initDefaultDates();
    this.stockReportFilterForm?.control.markAsUntouched();
    this.loadLocationList();
  }

  onFilterRecords(form: any) {

    if (form.invalid) {
      form.control.markAllAsTouched();
      return
    }

    this.getPartsStockDetails();
  }

  getTotalRate(): number {
    return this.partsStockData.reduce((sum, item) => sum + (Number(item.dlrprice) || 0), 0);
  }

  exportExcel(): void {
    if (!this.partsStockData.length) {
      this.toaster.show('No data available to export.', { classname: 'bg-warning text-dark', delay: 3000 });
      return;
    }

    const rows = this.partsStockData.map(item => ({
      'Sr No': item.srNo,
      'Dealer Name': item.dealerName || 'Unknown',
      'Dealer Code': item.vendorCode || '',
      'Location Name': item.locname || 'Unknown',
      'Location Code': item.dealerLocation,
      'Part Code': item.itemcode,
      'Part Description': item.itemdesc,
      'Item Type': item.groupType,
      'Opening Bal.': item.openingBalance,  
      'Pur.Qty': item.purchaseCount,
      'D2D Out': item.d2DOutgoingQty,
      'Sale Qty': item.saleCount,
      'Sdj.': item.stockAdjustmentQty,
      'Bal.Qty': item.batchClosingQty,
      'HSN Code': item.hsncode,
      'Rate': item.dlrprice,
      'NDP': item.mrp,
      'MRP': item.custprice,
      'GST': item.gst
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Parts Stock Details');
    XLSX.writeFile(workbook, 'PartsStockDetails.xlsx');
  }

  onImportExcel(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const dealerCode = (this.stockReportFilterFormData.selectedDealerCode || '').trim();
  if (!dealerCode || dealerCode === 'ALL') {
    this.toaster.show('Please select a Dealer before importing.', { classname: 'bg-warning text-dark', delay: 4000 });
    input.value = '';
    return;
  }

 // const locationCode = (this.stockReportFilterFormData.selectedLocation?.loccode || '').trim() || null;

 const locationCode = (this.stockReportFilterFormData.selectedLocation?.loccode || '').trim();
  if (!locationCode) {
    this.toaster.show('Please select a Location before importing.', { classname: 'bg-warning text-dark', delay: 4000 });
    input.value = '';
    return;
  }

  this.loader.show();
  this.reportService.importPartsStockDetailsExcel(file, dealerCode, locationCode).subscribe({
    next: (res: any) => {
      this.loader.hide();
      input.value = '';
      this.toaster.show(
        res?.message || `Imported ${res?.importedCount ?? 0} row(s) successfully.`,
        { classname: 'bg-success text-white', delay: 4000 }
      );
      this.getPartsStockDetails();
    },
    error: (err) => {
      this.loader.hide();
      input.value = '';
      console.error(err);
      this.toaster.show(
        err?.error?.message || 'Unable to import Parts Stock Details Excel.',
        { classname: 'bg-danger text-white', delay: 5000 }
      );
    }
  });
}
}
