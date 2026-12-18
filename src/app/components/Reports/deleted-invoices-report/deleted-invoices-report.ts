import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';

import { ReportService } from '../../../core/services/report.service';
import { StorageService } from '../../../core/services/storage';
import { DealerDropdownItem } from '../../../ViewModels/models/UnifiedSaleReportViewModel';
import {
  DeletedInvoices,
  DeletedInvoicesReportFilter,
  DeletedInvoicesReportResponse,
  DeletedInvoicesReportRow
} from '../../../core/services/deleted-invoices';

@Component({
  selector: 'app-deleted-invoices-report',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './deleted-invoices-report.html',
  styleUrl: './deleted-invoices-report.scss',
  providers: [ReportService]
})
export class DeletedInvoicesReportComponent implements OnInit {
  private api = inject(DeletedInvoices);
  private reportService = inject(ReportService);
  private storage = inject(StorageService);
  private fb = inject(FormBuilder);

  readonly moduleTypes = ['Sell Invoice', 'Part Invoice', 'D2D', 'EBW', 'Part D2D'];
  readonly pageSizes = [50, 100, 250, 500];

  filterForm!: FormGroup;
  dealerList: DealerDropdownItem[] = [];
  isAdminOrSuperAdmin = false;

  reportData: DeletedInvoicesReportRow[] = [];
  totals: DeletedInvoicesReportResponse | null = null;
  isLoading = false;
  exporting = false;
  errorMessage: string | null = null;

  pageIndex = 1;
  pageSize = 100;

  selectedRow: DeletedInvoicesReportRow | null = null;
  selectedDetails: any[] = [];

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      moduleType: [''],
     // deletedFrom: [''],
      dealerCode: [''],
      invoiceNo: [''],
      fromDate: [''],
      toDate: [''],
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

  private buildFilter(pageIndex: number, pageSize: number): DeletedInvoicesReportFilter {
    const f = this.filterForm.getRawValue();
    return {
      moduleType: f.moduleType || undefined,
    //  deletedFrom: f.deletedFrom || undefined,
      dealerCode: f.dealerCode || undefined,
      invoiceNo: f.invoiceNo?.trim() || undefined,
      fromDate: f.fromDate || undefined,
      toDate: f.toDate || undefined,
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
        console.error('Deleted invoices report error', err);
        this.errorMessage = err?.status === 404
          ? 'API endpoint not found - rebuild and restart the API.'
          : (err?.error?.message ?? 'Could not load the deleted invoices report.');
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
      moduleType: '',
     // deletedFrom: '',
      dealerCode,
      invoiceNo: '',
      fromDate: '',
      toDate: '',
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

  // openDetails(row: DeletedInvoicesReportRow): void {
  //   this.selectedRow = row;
  //   try {
  //     this.selectedDetails = row.rawDetailsJson ? JSON.parse(row.rawDetailsJson) : [];
  //   } catch {
  //     this.selectedDetails = [];
  //   }
  // }

  // closeDetails(): void {
  //   this.selectedRow = null;
  //   this.selectedDetails = [];
  // }

  formatDateTime(v: any): string {
    if (!v) return '-';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '-';
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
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
        'Sr No', 'Deleted Date', 'Invoice Type', 'Deleted From', 'Invoice No', 'Invoice Date',
        'Dealer Code', 'Dealer Name', 'Location Code', 'Items', 'Amount', 'Deleted By'
      ];
      const data = rows.map(x => [
        x.srNo,
        this.formatDateTime(x.deletedDate),
        x.moduleType,
       // x.deletedFrom,
        x.invoiceNo,
        this.formatDate(x.invoiceDate),
        x.dealerCode,
        x.dealerName,
        x.locCode,
        x.itemCount,
        x.totalAmount ?? 0,
        x.deletedBy
      ]);
      const esc = (v: any) => `"${(v == null ? '' : String(v)).replace(/"/g, '""')}"`;
      const csv = [headers, ...data].map(r => r.map(esc).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `InvoicesDeletedReport_${this.toISO(new Date())}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Deleted invoices export error', err);
    } finally {
      this.exporting = false;
    }
  }

  detailColumns: string[] = [];

openDetails(row: DeletedInvoicesReportRow): void {
  this.selectedRow = row;
  try {
    const parsed = row.rawDetailsJson ? JSON.parse(row.rawDetailsJson) : [];
    this.selectedDetails = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    this.selectedDetails = [];
  }

  const keys = new Set<string>();
  for (const item of this.selectedDetails) {
    if (item && typeof item === 'object') {
      Object.keys(item).forEach(k => keys.add(k));
    }
  }
  this.detailColumns = Array.from(keys);
}

closeDetails(): void {
  this.selectedRow = null;
  this.selectedDetails = [];
  this.detailColumns = [];
}
}