import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import {
  B2BHistoricalJobcardsService,
  B2BHistoricalJobReportRequest
} from '../../../core/services/b2b-historical-jobcards';
import { getDefaultDateRange } from '../../../shared/date-range';

interface Col {
  key: string;
  label: string;
  type?: 'date' | 'num' | 'int';
}

@Component({
  selector: 'app-historical-b2b-job-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbTooltipModule],
  templateUrl: './historical-b2b-job-report.html',
  styleUrl: './historical-b2b-job-report.scss'
})
export class HistoricalB2bJobReport implements OnInit {
  private defaultDateRange = getDefaultDateRange();
  fromDate = this.defaultDateRange.fromDate;
  toDate = this.defaultDateRange.toDate;

  rows: any[] = [];
  totalCount = 0;
  page = 1;
  pageSize = 10;
  loading = false;
  exporting = false;
  importing = false;

  dealerCode = '';
  status = 'ALL';
  searchText = '';

  columns: Col[] = [
    { key: 'id', label: 'Id' },
    { key: 'jobCardNumber', label: 'JobCardNumber' },
    { key: 'jobNo', label: 'JobNo' },
    { key: 'dealerCode', label: 'DealerCode' },
    { key: 'dealerName', label: 'DealerName' },
    { key: 'baplServiceLocationCode', label: 'BaplServiceLocationCode' },
    { key: 'baplServiceLocation', label: 'BaplServiceLocation' },
    { key: 'status', label: 'Status' },
    { key: 'serviceType', label: 'ServiceType' },
    { key: 'source', label: 'Source' },
    { key: 'priority', label: 'Priority' },
    { key: 'odometerAtCheckIn', label: 'OdometerAtCheckIn', type: 'num' },
    { key: 'expectedDeliveryAt', label: 'ExpectedDeliveryAt', type: 'date' },
    { key: 'actualDeliveryAt', label: 'ActualDeliveryAt', type: 'date' },
    { key: 'closedAt', label: 'ClosedAt', type: 'date' },
    { key: 'createdAt', label: 'CreatedAt', type: 'date' },
    { key: 'updatedAt', label: 'UpdatedAt', type: 'date' },
    { key: 'baplJobType', label: 'BaplJobType' },
    { key: 'baplSupervisorName', label: 'BaplSupervisorName' },
    { key: 'baplTechnicianName', label: 'BaplTechnicianName' },
    { key: 'assignedTechnicianName', label: 'AssignedTechnicianName' },
    { key: 'baplServiceHeadName', label: 'BaplServiceHeadName' },
    { key: 'baplJobNo', label: 'BaplJobNo', type: 'int' },
    { key: 'baplCouponNo', label: 'BaplCouponNo' },
    { key: 'createdFrom', label: 'CreatedFrom' }
  ];

  constructor(private svc: B2BHistoricalJobcardsService) {}

  ngOnInit(): void {
    this.search();
  }

  private buildReq(): B2BHistoricalJobReportRequest {
    const trimmed = this.searchText?.trim();
    const dc = this.dealerCode?.trim();
    return {
      dealerCode: dc ? dc : undefined,
      status: this.status && this.status !== 'ALL' ? this.status : undefined,
      fromDate: this.fromDate || undefined,
      toDate: this.toDate || undefined,
      searchText: trimmed ? trimmed : undefined,
      pageIndex: this.page,
      pageSize: this.pageSize
    };
  }

  cell(row: any, col: Col): string {
    const v = row[col.key];
    if (v === null || v === undefined || v === '') return '';
    if (col.type === 'date') {
      const s = String(v).substring(0, 10);
      const parts = s.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts;
        return `${d}-${m}-${y}`;
      }
      return s;
    }
    if (col.type === 'num') {
      const n = Number(v);
      return Number.isNaN(n)
        ? String(v)
        : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    if (col.type === 'int') {
      const n = Number(v);
      return Number.isNaN(n) ? String(v) : n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
    }
    return String(v);
  }

  onSearch(): void {
    this.page = 1;
    this.search();
  }

  resetFilters(): void {
    this.defaultDateRange = getDefaultDateRange();
    this.fromDate = this.defaultDateRange.fromDate;
    this.toDate = this.defaultDateRange.toDate;
    this.dealerCode = '';
    this.status = 'ALL';
    this.searchText = '';
    this.page = 1;
    this.pageSize = 10;
    this.search();
  }

  search(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      alert('From Date cannot be greater than To Date.');
      return;
    }

    this.loading = true;
    this.svc.getList(this.buildReq()).subscribe({
      next: (res) => {
        this.rows = res.data ?? [];
        this.totalCount = res.totalRecords ?? 0;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.rows = [];
        this.totalCount = 0;
        alert('Failed to load B2B historical job cards. Please try again.');
      }
    });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalCount / this.pageSize));
  }

  goTo(p: number): void {
    if (p < 1 || p > this.totalPages) return;
    this.page = p;
    this.search();
  }

  onPageSizeChange(): void {
    this.page = 1;
    this.search();
  }

  exportExcel(): void {
    this.exporting = true;
    this.svc.exportExcel(this.buildReq()).subscribe({
      next: (blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `B2BHistoricalJobCards_${this.fromDate || 'all'}_${this.toDate || 'all'}.xlsx`;
        a.click();
        URL.revokeObjectURL(a.href);
        this.exporting = false;
      },
      error: () => {
        this.exporting = false;
        alert('Failed to download Excel. Please try again.');
      }
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.importing = true;
    this.svc.importExcel(file).subscribe({
      next: (res) => {
        this.importing = false;
        input.value = '';
        alert(res?.message || 'Imported successfully.');
        this.page = 1;
        this.search();
      },
      error: (err) => {
        this.importing = false;
        input.value = '';
        alert(err?.error?.message || 'Import failed.');
      }
    });
  }
}