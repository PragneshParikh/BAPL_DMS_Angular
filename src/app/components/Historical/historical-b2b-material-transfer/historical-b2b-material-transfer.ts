import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import * as XLSX from 'xlsx';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { StorageService } from '../../../core/services/storage';
import { getDefaultDateRange } from '../../../shared/date-range';
import {
  B2bHistoricalMaterialTransferService,
  B2BMaterialTransferDocRow,
  B2BMaterialTransferDocItemRow
} from '../../../core/services/b2b-historical-material-transfer';

@Component({
  selector: 'app-historical-b2b-material-transfer',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTooltipModule],
  templateUrl: './historical-b2b-material-transfer.html',
  styleUrl: './historical-b2b-material-transfer.scss'
})
export class HistoricalB2bMaterialTransfer implements OnInit, OnDestroy {
  filterForm!: FormGroup;
  rows: B2BMaterialTransferDocRow[] = [];
  Math = Math;

  isDealer = false;
  loggedInDealerId = '';

  pageIndex = 1;
  pageSize = 100;
  totalRecords = 0;

  isLoading = false;
  isExporting = false;
  errorMessage = '';

  expandedId: string | null = null;
  detailItems: Record<string, B2BMaterialTransferDocItemRow[]> = {};
  detailLoading: Record<string, boolean> = {};

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    private storageService: StorageService,
    private api: B2bHistoricalMaterialTransferService
  ) {
    const dateRange = getDefaultDateRange();
    this.filterForm = this.fb.group({
      dealerId: [''],
      fromDate: [dateRange.fromDate],
      toDate: [dateRange.toDate],
      itemDescription: ['']
    });
  }

  ngOnInit(): void {
    const storedRole = (this.storageService.getRole() ?? '').trim().toLowerCase();
    this.loggedInDealerId = (this.storageService.getDealerCode() ?? '').trim();

    const adminRoles = ['superadmin', 'admin', 'administrator'];
    this.isDealer = !adminRoles.includes(storedRole);

    if (this.isDealer) {
      this.filterForm.get('dealerId')?.setValue(this.loggedInDealerId);
      this.filterForm.get('dealerId')?.disable();
    }

    this.loadReport();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadReport(): void {
    const v = this.filterForm.getRawValue();
    if (v.fromDate && v.toDate && v.fromDate > v.toDate) {
      this.errorMessage = 'From Date cannot be after To Date.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.expandedId = null;

    this.api.list({
      fromDate: v.fromDate,
      toDate: v.toDate,
      dealerId: (v.dealerId || '').trim() || undefined,
      itemDescription: (v.itemDescription || '').trim() || undefined,
      pageIndex: this.pageIndex,
      pageSize: this.pageSize
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.rows = res.data ?? [];
          this.totalRecords = res.totalRecords ?? 0;
          this.isLoading = false;
        },
        error: (err) => {
          this.rows = [];
          this.totalRecords = 0;
          this.isLoading = false;
          this.errorMessage =
            (typeof err?.error === 'string' ? err.error : err?.error?.message)
            || 'Failed to load B2B historical material transfers.';
        }
      });
  }

  onSearch(): void {
    this.pageIndex = 1;
    this.loadReport();
  }

  onReset(): void {
    const dateRange = getDefaultDateRange();
    this.filterForm.patchValue({
      dealerId: this.isDealer ? this.loggedInDealerId : '',
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      itemDescription: ''
    });
    this.pageIndex = 1;
    this.loadReport();
  }

  trackById(_: number, r: B2BMaterialTransferDocRow): string {
    return r.id;
  }

  toggleDetail(r: B2BMaterialTransferDocRow): void {
    if (this.expandedId === r.id) {
      this.expandedId = null;
      return;
    }

    this.expandedId = r.id;
    if (this.detailItems[r.id]) return;

    this.detailLoading[r.id] = true;
    this.api.details([r.id])
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.detailItems[r.id] = (res?.items ?? []).filter(i => i.materialTransferDocId === r.id);
          this.detailLoading[r.id] = false;
        },
        error: () => {
          this.detailItems[r.id] = [];
          this.detailLoading[r.id] = false;
        }
      });
  }

  exportToExcel(): void {
    const v = this.filterForm.getRawValue();
    if (v.fromDate && v.toDate && v.fromDate > v.toDate) {
      this.errorMessage = 'From Date cannot be after To Date.';
      return;
    }

    this.isExporting = true;
    this.errorMessage = '';

    this.api.exportExcel({
      fromDate: v.fromDate,
      toDate: v.toDate,
      dealerId: (v.dealerId || '').trim() || undefined,
      itemDescription: (v.itemDescription || '').trim() || undefined
    })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (data) => {
          this.isExporting = false;
          if (!data || data.length === 0) {
            this.errorMessage = 'No data available to export.';
            return;
          }

          const worksheet = XLSX.utils.json_to_sheet(data);
          const workbook: XLSX.WorkBook = {
            Sheets: { 'B2B_MaterialTransferDocs': worksheet },
            SheetNames: ['B2B_MaterialTransferDocs']
          };

          const today = new Date().toISOString().slice(0, 10);
          XLSX.writeFile(workbook, `B2B_Historical_Material_Transfer_${today}.xlsx`);
        },
        error: (err) => {
          this.isExporting = false;
          this.errorMessage =
            (typeof err?.error === 'string' ? err.error : err?.error?.message)
            || 'Failed to export Excel file.';
        }
      });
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
}