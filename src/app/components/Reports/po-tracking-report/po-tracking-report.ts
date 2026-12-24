// src\app\components\Reports\po-tracking-report\po-tracking-report.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormsModule,
  ReactiveFormsModule,
  FormBuilder,
  FormGroup
} from '@angular/forms';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ReportService } from '../../../core/services/report.service';
import {
  POTrackingReportViewModel,
  POTrackingFilterModel,
  PagedResponse,
  DealerDropdownItem
} from '../../../ViewModels/models/po-tracking-report.model';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchSelect, SearchSelectOption } from '../../../shared/search-select/search-select';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';
@Component({
  selector: 'app-po-tracking-report',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule, SearchSelect],
  templateUrl: './po-tracking-report.html'
})
export class POTrackingReportComponent implements OnInit {
  readonly SUBMENU_ID = 47;
  canDownload = false;

  filterForm!: FormGroup;

  reportData: POTrackingReportViewModel[] = [];

  isLoading        : boolean = false;
  exporting        : boolean = false;
  dropdownsLoading : boolean = false;

  totalRecords: number = 0;
  pageIndex   : number = 1;
  pageSize    : number = 20;

  // ── Dropdown lists ──────────────────────────────────────
  dealerList  : DealerDropdownItem[] = [];

  // 26.11.2026 searchable dealer filter (name + code). The list comes from getDealerDropdown(), which the API
  // now scopes: admins get every dealer, a dealer its own, a BG employee only the dealers mapped to them.
  private _dlSrc: any = null;
  private _dlOpts: SearchSelectOption[] = [];
  get dealerOptions(): SearchSelectOption[] {
    if (this._dlSrc !== this.dealerList) {
      this._dlSrc = this.dealerList;
      this._dlOpts = (this.dealerList || []).map((d: any) => ({ value: d.dealerCode, label: d.dealerName || d.dealerCode, sub: d.dealerCode }));
    }
    return this._dlOpts;
  }
  poTypeList  : string[]             = [];

  // ✅ Fixed — always exactly Active / Inactive (bool field)
  poStatusList: string[] = ['Active', 'Inactive'];

  // The backend already forces dealerCode for a dealer login regardless of
  // what this filter sends — hiding it is purely cosmetic, since a dealer
  // user's own dropdown selection would never actually change their results.
  isDealerUser = false;

  constructor(private fb: FormBuilder, private reportService: ReportService, private menuAccess: MenuAccessService) {
    this.filterForm = this.fb.group({
      dealerCode: [''],
      fromDate  : [''],
      toDate    : [''],
      poType    : [''],
      poStatus  : ['']   // '' = All, 'Active', 'Inactive'
    });
  }

  ngOnInit(): void {
    this.isDealerUser = this.checkIsDealerUser();
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);

    this.initializeDates();
    this.loadAllDropdowns();
    this.loadReport();

    // ✅ Watch poStatus change → reload report immediately
    this.filterForm
      .get('poStatus')!
      .valueChanges
      .subscribe(() => {
        this.pageIndex = 1;
        this.loadReport();
      });
  }

  // NOTE: assumes the JWT is stored in localStorage under the key 'token' —
  // adjust that key if this project's auth service uses a different one.
  // Fails safe: if anything here doesn't match, the filter just stays
  // visible rather than being hidden incorrectly.
  private checkIsDealerUser(): boolean {
    try {
      const token = localStorage.getItem('token');
      if (!token) return false;

      const payload = JSON.parse(atob(token.split('.')[1]));
      const role =
        payload.role ??
        payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ??
        payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role'];

      return typeof role === 'string' && role.toLowerCase() === 'dealer';
    } catch {
      return false;
    }
  }

  // ── Fetch dealer + poType from API in parallel ──────────
  loadAllDropdowns(): void {

    this.dropdownsLoading = true;

    forkJoin({
      dealers: this.reportService.getDealerDropdown(),
      poTypes: this.reportService.getPOTypeDropdown()
    }).subscribe({

      next: ({ dealers, poTypes }) => {
        this.dealerList       = dealers;
        this.poTypeList       = poTypes;
        this.dropdownsLoading = false;
      },

      error: (err) => {
        console.error('Error loading dropdowns', err);
        this.dropdownsLoading = false;
      }
    });
  }

  initializeDates(): void {
    this.filterForm.patchValue(getDefaultDateRange());
  }

  loadReport(): void {

    this.isLoading = true;

    const filter = this.buildFilter(this.pageIndex, this.pageSize);

    this.reportService
      .getPOTrackingReport(filter)
      .subscribe({

        next: (response: PagedResponse<POTrackingReportViewModel>) => {
          this.reportData   = response.data;
          this.totalRecords = response.totalRecords;
          this.isLoading    = false;
        },

        error: (error) => {
          console.error(error);
          this.isLoading = false;
        }
      });
  }

  onSearch(): void {
    this.pageIndex = 1;
    this.loadReport();
  }

  onReset(): void {

    this.filterForm.reset({
      dealerCode: '',
      fromDate  : '',
      toDate    : '',
      poType    : '',
      poStatus  : ''
    });

    this.initializeDates();
    this.pageIndex = 1;
    this.loadReport();
  }

  parseDate(dateString: string): Date | undefined {
    return dateString ? new Date(dateString) : undefined;
  }

  private buildFilter(pageIndex: number, pageSize: number): POTrackingFilterModel {
    return {
      dealerCode: this.filterForm.get('dealerCode')?.value || '',
      fromDate: this.parseDate(this.filterForm.get('fromDate')?.value),
      toDate: this.parseDate(this.filterForm.get('toDate')?.value),
      poType: this.filterForm.get('poType')?.value || '',
      poStatus: this.filterForm.get('poStatus')?.value || '',
      pageIndex,
      pageSize
    };
  }

  formatDate(date: any): string {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-IN');
  }

  firstPage(): void {
    if (this.pageIndex !== 1) {
      this.pageIndex = 1;
      this.loadReport();
    }
  }

  previousPage(): void {
    if (this.pageIndex > 1) {
      this.pageIndex--;
      this.loadReport();
    }
  }

  nextPage(): void {
    if (this.pageIndex * this.pageSize < this.totalRecords) {
      this.pageIndex++;
      this.loadReport();
    }
  }

  lastPage(): void {
    const last = Math.ceil(this.totalRecords / this.pageSize);
    if (this.pageIndex !== last) {
      this.pageIndex = last;
      this.loadReport();
    }
  }

    exportToCSV(): void {

      const headers = [
        'SR NO',
        'DEALER NAME',
        'DEALER CODE',
        'LOCATION NAME',
        'ORDER NUMBER',
        'ORDER DATE',
        'SUBMIT TO ERP DATE',
        'PO TYPE',
        'PO QTY',
        'BILLED QTY',
        'PENDING QTY',
        'ARCHIVED',
        'PO PRICE',
        'BILLED PRICE',
        'PENDING PO PRICE',
        'ARCHIVED PRICE EXCL GST',
        'PO STATUS',
        'UNIQUE ID',
        'DEALER PO NO',
        'WALLET DEBIT',
        'PG DEBIT',
        'PG STATUS',
        'PAYMENT LINK',
        'PAYMENT TYPE',
        'TEMP PO NO',
        'MERCHANT ORDER NO',
        'MERCHANT ORDER STATUS'
      ];

      const rows = this.reportData.map(x => [
        x.srNo,
        x.dealerName        ?? '',
        x.dealerCode        ?? '',
        x.locationName      ?? '',
        x.orderNumber       ?? '',
        this.formatDate(x.orderDate),
        this.formatDate(x.submitToERPDate),
        x.poType            ?? '',
        x.poQty,
        x.billedQty,
        x.pendingQty,
        x.archived,
        x.poPrice,
        x.billedPrice,
        x.pendingPOPrice,
        x.archivedPriceExclGST,
        x.poStatus          ?? '',
        x.uniqueId          ?? '',
        x.dealerPONo        ?? '',
        x.walletDebit,
        x.pgDebit,
        x.pgStatus          ?? '',
        x.paymentLink       ?? '',
        x.paymentType       ?? '',
        x.tempPONo          ?? '',
        x.merchantOrderNo   ?? '',
        x.merchantOrderStatus ?? ''
      ]);

      const csvContent = [headers, ...rows]
        .map(row =>
          row.map(cell => {
            // ✅ Wrap in quotes if cell contains comma, quote, or newline
            const val = String(cell ?? '');
            return val.includes(',') || val.includes('"') || val.includes('\n')
              ? `"${val.replace(/"/g, '""')}"`
              : val;
          }).join(',')
        )
        .join('\n');

      const blob = new Blob(
        [csvContent],
        { type: 'text/csv;charset=utf-8;' }
      );

      const link = document.createElement('a');
      link.setAttribute('href', URL.createObjectURL(blob));
      link.setAttribute('download', 'po-tracking-report.csv');
      link.click();
    }

  async exportToExcel(): Promise<void> {
    if (this.exporting || this.isLoading) return;
    if (!this.totalRecords) {
      window.alert('There are no rows to export for the selected filters.');
      return;
    }

    this.exporting = true;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    try {
      const pageSize = 1000;
      const firstPage = await firstValueFrom(this.reportService.getPOTrackingReport(this.buildFilter(1, pageSize)));
      const rows = [...firstPage.data];
      for (let pageIndex = 2; rows.length < firstPage.totalRecords; pageIndex++) {
        const response = await firstValueFrom(this.reportService.getPOTrackingReport(this.buildFilter(pageIndex, pageSize)));
        if (!response.data.length) {
          throw new Error(`PO tracking export ended before all ${firstPage.totalRecords} rows were retrieved.`);
        }
        rows.push(...response.data);
      }
      if (rows.length !== firstPage.totalRecords) {
        throw new Error(`Expected ${firstPage.totalRecords} PO tracking rows but received ${rows.length}.`);
      }

      const headers = [
        'SR NO', 'DEALER NAME', 'DEALER CODE', 'LOCATION NAME', 'ORDER NUMBER',
        'ORDER DATE', 'SUBMIT TO ERP DATE', 'PO TYPE', 'PO QTY', 'BILLED QTY',
        'PENDING QTY', 'ARCHIVED', 'PO PRICE', 'BILLED PRICE', 'PENDING PO PRICE',
        'ARCHIVED PRICE EXCL GST', 'PO STATUS', 'UNIQUE ID', 'DEALER PO NO',
        'WALLET DEBIT', 'PG DEBIT', 'PG STATUS', 'PAYMENT LINK', 'PAYMENT TYPE',
        'TEMP PO NO', 'MERCHANT ORDER NO', 'MERCHANT ORDER STATUS'
      ];
      const exportRows = rows.map(row => [
        row.srNo,
        row.dealerName ?? '',
        row.dealerCode ?? '',
        row.locationName ?? '',
        row.orderNumber ?? '',
        this.formatDate(row.orderDate),
        this.formatDate(row.submitToERPDate),
        row.poType ?? '',
        row.poQty,
        row.billedQty,
        row.pendingQty,
        row.archived,
        row.poPrice,
        row.billedPrice,
        row.pendingPOPrice,
        row.archivedPriceExclGST,
        row.poStatus ?? '',
        row.uniqueId ?? '',
        row.dealerPONo ?? '',
        row.walletDebit,
        row.pgDebit,
        row.pgStatus ?? '',
        row.paymentLink ?? '',
        row.paymentType ?? '',
        row.tempPONo ?? '',
        row.merchantOrderNo ?? '',
        row.merchantOrderStatus ?? ''
      ]);
      const { fromDate, toDate } = this.filterForm.getRawValue();
      exportExcelFile(headers, exportRows, `POTracking_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`, 'PO Tracking');
    } catch (error) {
      console.error('Failed to export PO tracking report.', error);
      window.alert('Unable to export all PO tracking rows. Please try again.');
    } finally {
      this.exporting = false;
    }
  }
}