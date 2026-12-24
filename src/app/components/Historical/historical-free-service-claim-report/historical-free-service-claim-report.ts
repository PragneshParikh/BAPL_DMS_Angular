import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import {
  FreeServiceClaimReportService,
  FreeServiceClaimReportRow
} from '../../../core/services/historical-free-service-claim-report-service';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { getDefaultDateRange } from '../../../shared/date-range';

@Component({
  selector: 'app-historical-free-service-claim-report',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltipModule],
  templateUrl: './historical-free-service-claim-report.html',
  styleUrl: './historical-free-service-claim-report.scss'
})
export class HistoricalFreeServiceClaimReportComponent implements OnInit {
  private http = inject(HttpClient);
  private service = inject(FreeServiceClaimReportService);
  private cdr = inject(ChangeDetectorRef);
  private readonly defaultDateRange = getDefaultDateRange();

  rows: FreeServiceClaimReportRow[] = [];
  totalRecords = 0;
  loading = false;
  importing = false;
  dealerSearch = '';
  showDealerDropdown = false;

  dealerCode = '';
  fromDate = this.defaultDateRange.fromDate;
  toDate = this.defaultDateRange.toDate;
  chassisNumber = '';
  searchText = '';
  pageIndex = 1;
  pageSize = 25;

  dealers: { dealerCode: string; dealerName: string }[] = [];
  isAdmin = false;

  ngOnInit(): void {
    this.detectRoleAndDealer();
    if (this.isAdmin) {
      this.loadDealers();
    }
    this.search(true);
  }

  private detectRoleAndDealer(): void {
    const rawRole = [
      localStorage.getItem('role'),
      localStorage.getItem('Role'),
      localStorage.getItem('roleName'),
      localStorage.getItem('userRole')
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    this.isAdmin = rawRole.includes('admin');

    let loggedInDealer =
      localStorage.getItem('dealerCode') ||
      localStorage.getItem('DealerCode') ||
      localStorage.getItem('userCode') ||
      '';

    if (!loggedInDealer) {
      const rawUser = localStorage.getItem('user') || localStorage.getItem('currentUser');
      if (rawUser) {
        try {
          const parsed = JSON.parse(rawUser);
          loggedInDealer =
            parsed?.dealerCode ||
            parsed?.DealerCode ||
            parsed?.dealer_code ||
            '';
        } catch {
          // ignore non-JSON string
        }
      }
    }

    if (!this.isAdmin) {
      this.dealerCode = String(loggedInDealer || '').trim();
    }
  }

  private loadDealers(): void {
    this.http.get<any>(`${environment.apiUrl}/DealerMaster/getDealerDropdown`).subscribe({
      next: (res) => {
        const list = Array.isArray(res) ? res : (res?.data || res?.items || []);
        this.dealers = list
          .map((d: any) => ({
            dealerCode: String(d.dealerCode ?? d.DealerCode ?? d.code ?? d.value ?? '').trim(),
            dealerName: String(d.dealerName ?? d.DealerName ?? d.name ?? d.text ?? d.label ?? '').trim()
          }))
          .filter((d: any) => d.dealerCode);
        this.cdr.detectChanges();
      },
      error: () => {
        this.dealers = [];
        this.cdr.detectChanges();
      }
    });
  }

  search(resetPage = false): void {
    if (resetPage) this.pageIndex = 1;
    this.loading = true;

    this.service
      .getList({
        dealerCode: this.dealerCode,
        fromDate: this.fromDate,
        toDate: this.toDate,
        chassisNumber: this.chassisNumber,
        search: this.searchText,
        pageIndex: this.pageIndex,
        pageSize: this.pageSize
      })
      .subscribe({
        next: (res) => {
          this.rows = res?.data || [];
          this.totalRecords = res?.totalRecords ?? res?.totalCount ?? 0;
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.detectChanges();
          alert(err?.error?.message || 'Failed to load Free Service Claim Report.');
        }
      });
  }

  resetFilters(): void {
    this.dealerCode = this.isAdmin ? '' : this.dealerCode;
    this.dealerSearch = '';
    this.showDealerDropdown = false;
    this.fromDate = this.defaultDateRange.fromDate;
    this.toDate = this.defaultDateRange.toDate;
    this.chassisNumber = '';
    this.searchText = '';
    this.pageIndex = 1;
    this.search(true);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.importing = true;
    this.service.importFile(file).subscribe({
      next: (res) => {
        this.importing = false;
        this.cdr.detectChanges();
        input.value = '';
        alert(res?.message || 'Imported successfully.');
        this.search(true);
      },
      error: (err) => {
        this.importing = false;
        this.cdr.detectChanges();
        input.value = '';
        const msg =
          err?.error?.message ||
          (typeof err?.error === 'string' ? err.error : null) ||
          `Import failed (Status: ${err?.status || 'Unknown'}).`;
        alert(msg);
      }
    });
  }

  exportExcel(): void {
    this.service
      .exportExcel({
        dealerCode: this.dealerCode,
        fromDate: this.fromDate,
        toDate: this.toDate,
        chassisNumber: this.chassisNumber,
        search: this.searchText
      })
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `FreeServiceClaimReport_${new Date().toISOString().slice(0, 10)}.xlsx`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: () => alert('Failed to export Excel.')
      });
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.pageIndex = page;
    this.search();
  }


  get filteredDealers(): { dealerCode: string; dealerName: string }[] {
  const q = (this.dealerSearch || '').trim().toLowerCase();
  if (!q) return this.dealers;

  return this.dealers.filter(
    (d) =>
      d.dealerCode.toLowerCase().includes(q) ||
      d.dealerName.toLowerCase().includes(q)
  );
}

onDealerSearchFocus(): void {
  this.showDealerDropdown = true;
}

onDealerSearchBlur(): void {
  setTimeout(() => {
    this.showDealerDropdown = false;
    this.cdr.detectChanges();
  }, 180);
}

selectDealer(d: { dealerCode: string; dealerName: string } | null): void {
  if (!d) {
    this.dealerCode = '';
    this.dealerSearch = '';
  } else {
    this.dealerCode = d.dealerCode;
    this.dealerSearch = `${d.dealerCode} - ${d.dealerName}`;
  }
  this.showDealerDropdown = false;
  this.cdr.detectChanges();
}

onDealerSearchChange(): void {
  this.showDealerDropdown = true;
  if (!this.dealerSearch.trim()) {
    this.dealerCode = '';
  }
}
}
