import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ReportService } from '../../../core/services/report.service';
import { StorageService } from '../../../core/services/storage';
import { DealerDropdownItem } from '../../../ViewModels/models/UnifiedSaleReportViewModel';
import {
  PartsDispatchReportFilter,
  PartsDispatchReportResponse,
  PartsDispatchReportRow,
  PartsDispatch
} from '../../../core/services/parts-dispatch';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';

@Component({
  selector: 'app-part-dispatch-report',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTooltipModule],
  templateUrl: './part-dispatch-report.html',
  providers: [ReportService]
})
export class PartDispatchReportComponent implements OnInit {
  private api = inject(PartsDispatch);
  private reportService = inject(ReportService);
  private storage = inject(StorageService);
  private fb = inject(FormBuilder);

  filterForm!: FormGroup;
  dealerList: DealerDropdownItem[] = [];
  isAdminOrSuperAdmin = false;

  reportData: PartsDispatchReportRow[] = [];
  totals: PartsDispatchReportResponse | null = null;
  isLoading = false;
  exporting = false;
  errorMessage: string | null = null;

  pageIndex = 1;
  pageSize = 100;
  readonly pageSizes = [50, 100, 250, 500];

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      dealerCode: [''],
      fromDate: [''],
      toDate: [''],
      invoiceNo: [''],
      partNo: [''],
      status: [''],
      saleStatus: [''],
      source: [''],
      search: ['']
    });

    const user: any = this.storage.getUser?.() || JSON.parse(localStorage.getItem('currentUser') || '{}');
    const roles: string[] = Array.isArray(user?.roles) && user.roles.length
      ? user.roles
      : (user?.role ? [user.role] : (this.storage.getRole() ? [this.storage.getRole()] : []));

    this.isAdminOrSuperAdmin =
      !!user?.employeeCode ||
      roles.some((r: string) => ['superadmin', 'admin', 'administrator'].includes((r || '').toString().trim().toLowerCase()));

    const loggedInDealerCode = this.getLoggedInDealerCode();
    if (!this.isAdminOrSuperAdmin && loggedInDealerCode) {
      this.filterForm.patchValue({ dealerCode: loggedInDealerCode });
      this.filterForm.get('dealerCode')?.disable();
    }

    this.initDates();
    this.reportService.getDealerDropdown().subscribe({
      next: res => {
        const list = res || [];
        this.dealerList = (!this.isAdminOrSuperAdmin && loggedInDealerCode)
          ? list.filter(d => (d.dealerCode || '').trim().toLowerCase() === loggedInDealerCode.toLowerCase())
          : list;

        if (!this.isAdminOrSuperAdmin && loggedInDealerCode) {
          this.filterForm.get('dealerCode')?.setValue(loggedInDealerCode);
        }
      },
      error: err => console.error('Dealer dropdown error', err)
    });

    this.loadReport();
  }

  private getLoggedInDealerCode(): string {
    const s: any = this.storage;
    const raw =
      (typeof s.getDealerCode === 'function' ? s.getDealerCode() : '') ||
      (typeof s.getUser === 'function' ? (s.getUser()?.dealerCode || s.getUser()?.DealerCode || '') : '') ||
      localStorage.getItem('dealerCode') ||
      localStorage.getItem('DealerCode') ||
      '';
    return String(raw || '').trim();
  }

  initDates(): void {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    this.filterForm.patchValue({ fromDate: this.toISO(firstDay), toDate: this.toISO(today) });
  }

  toISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private buildFilter(pageIndex: number, pageSize: number): PartsDispatchReportFilter {
    const f = this.filterForm.getRawValue();
    return {
      dealerCode: f.dealerCode || undefined,
      fromDate: f.fromDate || undefined,
      toDate: f.toDate || undefined,
      invoiceNo: f.invoiceNo?.trim() || undefined,
      partNo: f.partNo?.trim() || undefined,
      status: f.status || '',
      saleStatus: f.saleStatus || '',
      source: f.source || '',
      search: f.search?.trim() || undefined,
      pageIndex,
      pageSize
    };
  }

  loadReport(): void {
    this.isLoading = true;
    this.errorMessage = null;
    this.api.getReport(this.buildFilter(this.pageIndex, this.pageSize)).subscribe({
      next: res => {
        this.totals = res;
        this.reportData = res?.data ?? [];
        this.isLoading = false;
      },
      error: err => {
        console.error('Part dispatch report error', err);
        this.errorMessage = err?.status === 404
          ? 'API endpoint not found - rebuild and restart the API.'
          : (err?.error?.message ?? 'Could not load the part dispatch report.');
        this.reportData = [];
        this.totals = null;
        this.isLoading = false;
      }
    });
  }

  onSearch(): void {
    this.pageIndex = 1;
    this.loadReport();
  }

  onReset(): void {
    const dealerCode = !this.isAdminOrSuperAdmin ? this.getLoggedInDealerCode() : '';
    this.filterForm.reset({
      dealerCode,
      fromDate: '',
      toDate: '',
      invoiceNo: '',
      partNo: '',
      status: '',
      saleStatus: '',
      source: '',
      search: ''
    });
    if (!this.isAdminOrSuperAdmin && dealerCode) {
      this.filterForm.get('dealerCode')?.disable();
    }
    this.initDates();
    this.pageIndex = 1;
    this.loadReport();
  }

  get totalPages(): number {
    return this.totals ? Math.max(1, Math.ceil(this.totals.totalRecords / this.pageSize)) : 1;
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.pageIndex) return;
    this.pageIndex = page;
    this.loadReport();
  }

  onPageSizeChange(): void {
    this.pageIndex = 1;
    this.loadReport();
  }

  formatDate(v: any): string {
    if (!v) return '-';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '-';
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  num(v: number | null | undefined): string {
    return v == null ? '0' : new Intl.NumberFormat('en-IN').format(v);
  }

  async exportToCSV(): Promise<void> {
    if (!this.totals?.totalRecords || this.exporting) return;
    this.exporting = true;
    try {
      const res = await firstValueFrom(this.api.getReport(this.buildFilter(1, 100000)));
      const rows = res?.data ?? [];
      const headers = [
        'Sr No', 'Invoice Date', 'Invoice No', 'Dealer Code', 'Dealer Name', 'Dealer City', 'Dealer State',
        'Location Code', 'Location Name', 'Part No', 'Item Name', 'HSN Code', 'Qty', 'Rate', 'MRP',
        'Amount', 'GST %', 'Party Name', 'PO Number', 'Received Status', 'Receipt Date', 'Prefix No',
        'Document No', 'Source', 'Sale Status'
      ];
      const data = rows.map(x => [
        x.srNo,
        this.formatDate(x.invoiceDate),
        x.invoiceNo,
        x.dealerCode,
        x.dealerName,
        x.dealerCity,
        x.dealerState,
        x.locCode,
        x.locationName,
        x.partNo,
        x.itemName,
        x.itemHsnCode,
        x.itemQty,
        x.itemRate,
        x.itemMrp,
        x.amount,
        x.gstPercent,
        x.partyName,
        x.poNumber,
        x.isAccepted ? 'Received' : 'Pending',
        this.formatDate(x.receiptDate),
        x.prefixNo,
        x.documentNo,
        x.source,
        x.isSold ? 'Sold' : 'Not Sold'
      ]);
      const esc = (v: any) => `"${(v == null ? '' : String(v)).replace(/"/g, '""')}"`;
      const csv = [headers, ...data].map(r => r.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `PartDispatchReport_${this.toISO(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Part dispatch export error', err);
    } finally {
      this.exporting = false;
    }
  }
}