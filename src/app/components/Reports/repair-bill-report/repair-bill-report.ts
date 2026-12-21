// src\app\components\Reports\repair-bill-report\repair-bill-report.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ReportService } from '../../../core/services/report.service';
import { StorageService } from '../../../core/services/storage';
import { DealerDropdownItem } from '../../../ViewModels/models/job-report.model';
import {
  RepairBillReportFilterModel,
  RepairBillReportRow,
  RepairBillReportPagedResponse
} from '../../../ViewModels/models/repair-billModel';
// Same shared constants module that supplies IssueTypes for the Material
// Transfer Report — adjust path if it differs.
import { IssueTypes } from '../../../constant';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchSelect, SearchSelectOption } from '../../../shared/search-select/search-select';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
@Component({
  selector: 'app-repair-bill-report',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, SearchSelect,NgbTooltipModule],
  templateUrl: './repair-bill-report.html'
})
export class RepairBillReportComponent implements OnInit, OnDestroy {
  readonly SUBMENU_ID = 92;
  canDownload = false;

  filterForm!: FormGroup;
  reportData: RepairBillReportRow[] = [];
  dealerList: DealerDropdownItem[] = [];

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
  Math = Math;

  isDealer: boolean = false;
  loggedInDealerCode: string = '';

  pageIndex: number = 1;
  pageSize: number = 100;
  totalRecords: number = 0;
  totalItemRate: number = 0;
  totalLabourRate: number = 0;
  totalCgstAmount: number = 0;
  totalSgstAmount: number = 0;
  totalIgstAmount: number = 0;
  totalGstAmount: number = 0;
  totalDiscount: number = 0;

  isLoading: boolean = false;
  exporting: boolean = false;
  errorMessage: string = '';

  sortColumn: string = 'repairBillDate';
  sortDirection: 'asc' | 'desc' = 'desc';

  jobStatusOptions = ['Open', 'Closed'];


  // Labour dropdown properties
  showLabourDropdown: boolean = false;

  filteredLabours: {
    labourCode: string;
    labourDescription: string;
  }[] = [];

  allLabours: {
    labourCode: string;
    labourDescription: string;
  }[] = [];
  private issueTypeLabels: Record<number, string> = Object.fromEntries(
    IssueTypes.map((t: any) => [t.id, t.name])
  );

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private reportService: ReportService,
    private storageService: StorageService,
    private menuAccess: MenuAccessService
  ) {
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    this.filterForm = this.fb.group({
      dealerCode: [''],
      fromDate: [''],
      toDate: [''],
      billNo: [null],
      jobNo: [null],
      chassisNo: [''],
      partyName: [''],
      partCode: [''],
      labourCode: [''],
      jobStatus: [''],
      search: ['']
    });
  }

  ngOnInit(): void {
    this.setDefaultDates();
    const storedRole = (this.storageService.getRole() ?? '').trim().toLowerCase();
    this.loggedInDealerCode = this.storageService.getDealerCode() ?? '';

    const adminRoles = ['superadmin', 'admin', 'administrator'];
    this.isDealer = !adminRoles.includes(storedRole);
    // 26.11.2026 BG employee with several dealers: pick from their dealers (the API keeps the scope)
    if (this.isDealer && (this.loggedInDealerCode || '').includes(',')) this.isDealer = false;

    if (this.isDealer) {
      this.filterForm.get('dealerCode')?.setValue(this.loggedInDealerCode);
      this.filterForm.get('dealerCode')?.disable();
    } else {
      this.loadDealerDropdown();
    }

    this.loadReport();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadDealerDropdown(): void {
    this.reportService.getDealerDropdown()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data: DealerDropdownItem[]) => (this.dealerList = data),
        error: () => (this.dealerList = [])
      });
  }

  loadReport(): void {
    if (this.filterForm.invalid) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    const filter = this.buildFilterModel();

    this.reportService.getRepairBillReport(filter)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: RepairBillReportPagedResponse) => {
          this.reportData = response.data;
          this.totalRecords = response.totalRecords;
          this.pageIndex = response.pageIndex;
          this.pageSize = response.pageSize;
          this.totalItemRate = response.totalItemRate;
          this.totalLabourRate = response.totalLabourRate;
          this.totalCgstAmount = response.totalCgstAmount;
          this.totalSgstAmount = response.totalSgstAmount;
          this.totalIgstAmount = response.totalIgstAmount;
          this.totalGstAmount = response.totalGstAmount;
          this.totalDiscount = response.totalDiscount;
          this.isLoading = false;
        },
        error: (error) => {
          this.errorMessage = error?.error?.message || 'Failed to load repair bill report.';
          this.reportData = [];
          this.totalRecords = 0;
          this.isLoading = false;
        }
      });
  }

  filterLabours(): void {
    const searchValue = String(
      this.filterForm.get('labourCode')?.value ?? ''
    ).trim().toLowerCase();

    this.filteredLabours = this.allLabours.filter(labour =>
      (labour.labourCode ?? '').toLowerCase().includes(searchValue) ||
      (labour.labourDescription ?? '').toLowerCase().includes(searchValue)
    );

    this.showLabourDropdown = true;
  }

  toggleLabourDropdown(): void {
    if (!this.showLabourDropdown) {
      this.filterLabours();
    } else {
      this.showLabourDropdown = false;
    }
  }

  selectLabour(labour: {
    labourCode: string;
    labourDescription: string;
  }): void {
    this.filterForm.patchValue({
      labourCode: labour.labourCode
    });

    this.showLabourDropdown = false;
  }
  onSearch(): void {
    this.pageIndex = 1;
    this.loadReport();
  }

  onReset(): void {
    this.filterForm.reset();
    this.setDefaultDates();

    if (this.isDealer) {
      this.filterForm.get('dealerCode')?.setValue(this.loggedInDealerCode);
      this.filterForm.get('dealerCode')?.disable();
    }

    this.pageIndex = 1;
    this.loadReport();
  }

  private setDefaultDates(): void {
    const today = new Date();
    const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    this.filterForm.patchValue({
      fromDate: this.formatDateForInput(firstOfMonth),
      toDate: this.formatDateForInput(today)
    }, { emitEvent: false });
  }

  private formatDateForInput(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  onSort(column: string): void {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.reportData.sort((a, b) => {
      const aValue = (a as any)[this.sortColumn];
      const bValue = (b as any)[this.sortColumn];
      if (aValue < bValue) return this.sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return this.sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  getIssueTypeLabel(issueType: number | null | undefined): string {
    if (issueType === null || issueType === undefined) return '-';
    return this.issueTypeLabels[issueType] ?? `Type ${issueType}`;
  }

  exportToExcel(): void {
    this.exporting = true;
    this.errorMessage = '';

    const filter: RepairBillReportFilterModel = {
      ...this.buildFilterModel(),
      pageIndex: 1,
      pageSize: 100000
    };

    this.reportService.exportRepairBillReport(filter)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => {
          this.exporting = false;

          if (!data || data.length === 0) {
            this.errorMessage = 'No data available to export.';
            return;
          }

          this.generateCsv(data);
        },
        error: (error) => {
          this.exporting = false;
          this.errorMessage = error?.error?.message || 'Failed to export repair bill report.';
        }
      });
  }

  private generateCsv(data: RepairBillReportRow[]): void {
    const headers = [
      'Sr No', 'Dealer Code', 'Dealer Name', 'Dealer Location', 'City', 'State',
      'Job Date', 'Job No', 'Job Type', 'Service Head', 'Service Type',   // ← Job No inserted
      'Customer Name', 'Customer Mobile', 'Chassis No', 'Model Details', 'Job Status',
      'Repair Bill No', 'Repair Bill Date',
      'Part Code', 'Part Code Description',
      'Issue Type',
      'Item Rate',
      'CGST %', 'CGST Amt', 'SGST %', 'SGST Amt', 'IGST %', 'IGST Amt', 'Total GST',
      'Discount', 'Discount Type',
      'Labour Code', 'Labour Description',
      'Technician Name'
    ];

    const fmt = (d: any) => d ? new Date(d).toLocaleDateString('en-IN') : '';

    const csvRows = [
      headers,
      ...data.map(row => [
        row.srNo, row.dealerCode, row.dealerName, row.dealerLocation, row.city, row.state,
        fmt(row.jobDate), row.jobType, row.serviceHead, row.serviceType,
        row.customerName, row.customerMobile, row.chassisNo, row.modelDetails, row.jobStatus,
        row.repairBillNo, fmt(row.repairBillDate),
        row.partCode, row.partCodeDescription,
        this.getIssueTypeLabel(row.issueType),
        row.itemRate,
        row.cgstPercent, row.cgstAmount, row.sgstPercent, row.sgstAmount, row.igstPercent, row.igstAmount, row.totalGstAmount,
        row.discount, row.discountType,
        row.labourCode, row.labourDescription,
        row.technicianName
      ])
    ];

    const csvString = csvRows
      .map(r => r.map(cell => `"${cell ?? ''}"`).join(','))
      .join('\n');

    const blob = new Blob([csvString], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair-bill-report-${new Date().getTime()}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.pageIndex = page;
    this.loadReport();
  }

  firstPage(): void { this.goToPage(1); }
  previousPage(): void { this.goToPage(this.pageIndex - 1); }
  nextPage(): void { this.goToPage(this.pageIndex + 1); }
  lastPage(): void { this.goToPage(this.totalPages); }

  private buildFilterModel(): RepairBillReportFilterModel {
    const raw = this.filterForm.getRawValue();
    return {
      dealerCode: raw.dealerCode || undefined,
      fromDate: raw.fromDate || undefined,
      toDate: raw.toDate || undefined,
      billNo: raw.billNo,
      jobNo: raw.jobNo,
      chassisNo: raw.chassisNo,
      partyName: raw.partyName,
      partCode: raw.partCode,
      labourCode: raw.labourCode,
      jobStatus: raw.jobStatus || undefined,
      search: raw.search,
      pageIndex: this.pageIndex,
      pageSize: this.pageSize
    };
  }

  formatDate(date: any): string {
    if (!date) return '-';
    const d = new Date(date);
    return isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-IN');
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(value ?? 0);
  }
}