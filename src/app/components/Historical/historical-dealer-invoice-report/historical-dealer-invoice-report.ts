import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { HistoricalDealerInvoiceReportService } from '../../../core/services/historical-dealer-invoice-report';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { getDefaultDateRange } from '../../../shared/date-range';

@Component({
  selector: 'app-historical-dealer-invoice-report',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltipModule],
  templateUrl: './historical-dealer-invoice-report.html',
  styleUrl: './historical-dealer-invoice-report.scss'
})
export class HistoricalDealerInvoiceReportComponent implements OnInit {
  private http = inject(HttpClient);
  private service = inject(HistoricalDealerInvoiceReportService);
  private locationMasterService = inject(LocationMasterService);
  private cdr = inject(ChangeDetectorRef);
  private readonly defaultDateRange = getDefaultDateRange();

  rows: any[] = [];
  counterRows: any[] = [];

  totalRecords = 0;
  loading = false;
  importing = false;
  dealerSearch = '';
  showDealerDropdown = false;

  dealerCode = '';
  locationCode = '';
  reportType = '';
  searchText = '';
  fromDate = this.defaultDateRange.fromDate;
  toDate = this.defaultDateRange.toDate;

  pageIndex = 1;
  pageSize = 25;

  dealers: { dealerCode: string; dealerName: string }[] = [];
  locations: { loccode: string; locname: string; dealerCode?: string }[] = [];
  isAdmin = false;

  get searchLabel(): string {
    if (this.reportType === 'Job Bill') return 'Chassis No.';
    if (this.reportType === 'Counter Bill') return 'Item';
    return 'Search';
  }

  get searchPlaceholder(): string {
    if (this.reportType === 'Job Bill') return 'Enter Chassis No.';
    if (this.reportType === 'Counter Bill') return 'Enter Item';
    return 'Select Report Type first';
  }

  ngOnInit(): void {
    this.detectRoleAndDealer();
    if (this.isAdmin) {
      this.loadDealers();
    }
    this.loadLocations();
    if (this.reportType) {
      this.search(true);
    }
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
          loggedInDealer = parsed?.dealerCode || parsed?.DealerCode || parsed?.dealer_code || '';
        } catch {
          // ignore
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

  private loadLocations(): void {
    this.locationMasterService.getLocationByDealerCodeAndAreaId(this.dealerCode || null, 2).subscribe({
      next: (res: any) => {
        this.locations = Array.isArray(res) ? res : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.locations = [];
        this.cdr.detectChanges();
      }
    });
  }

 search(resetPage = false): void {
    if (resetPage) this.pageIndex = 1;
    this.loading = true;

    const hasSearchText = !!this.searchText?.trim();
    const effectiveFromDate = hasSearchText ? '' : this.fromDate;
    const effectiveToDate = hasSearchText ? '' : this.toDate;

    this.service
      .getList({
        dealerCode: this.dealerCode,
        locationCode: this.locationCode,
        reportType: this.reportType,
        searchText: this.searchText,
        fromDate: effectiveFromDate,
        toDate: effectiveToDate,
        pageIndex: this.pageIndex,
        pageSize: this.pageSize
      })
      .subscribe({
        next: (res) => {
          this.rows = res?.data || [];
          this.counterRows = this.rows.map((item: any) => this.mapCounterBillRow(item));
          this.totalRecords = res?.totalRecords ?? 0;
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.loading = false;
          this.cdr.detectChanges();
          alert(err?.error?.message || 'Failed to load Dealer Invoice Report.');
        }
      });
  }

  resetFilters(): void {
    this.dealerCode = this.isAdmin ? '' : this.dealerCode;
    this.dealerSearch = '';
    this.showDealerDropdown = false;
    this.locationCode = '';
    this.reportType = '';
    this.searchText = '';
    this.fromDate = this.defaultDateRange.fromDate;
    this.toDate = this.defaultDateRange.toDate;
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
        if (this.reportType) {
          this.search(true);
        }
      },
      error: async (err) => {
        this.importing = false;
        this.cdr.detectChanges();
        input.value = '';

        let detail = '';
        if (err?.error instanceof Blob) {
          const text = await err.error.text();
          try {
            detail = JSON.parse(text)?.message || text;
          } catch {
            detail = text;
          }
        } else {
          detail = err?.error?.message || (typeof err?.error === 'string' ? err.error : '');
        }

        alert(detail || `Import failed (Status: ${err?.status || 'Unknown'}).`);
      }
    });
  }

 exportExcel(): void {
    const hasSearchText = !!this.searchText?.trim();

    this.service
      .exportExcel({
        dealerCode: this.dealerCode,
        locationCode: this.locationCode,
        reportType: this.reportType,
        searchText: this.searchText,
        fromDate: hasSearchText ? '' : this.fromDate,
        toDate: hasSearchText ? '' : this.toDate
      })
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `DealerInvoiceReport_${new Date().toISOString().slice(0, 10)}.xlsx`;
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

  private mapCounterBillRow(r: any) {
    return {
      dealerCode: this.pickString(r, ['dealerCode', 'DealerCode']),
      dealerName: this.pickString(r, ['dealerName', 'DealerName']),
      dealerState: this.pickString(r, ['dealerState', 'DealerState']),
      location: this.pickString(r, ['location', 'Location', 'locName', 'LocName']),
      locCode: this.pickString(r, ['locationCode', 'locCode', 'LocationCode', 'LocCode']),
      date: r?.date ?? r?.Date ?? r?.billDate ?? r?.BillDate ?? null,
      billNo: this.pickString(r, ['billNo', 'Bill_No', 'bill_No', 'BillNo']),
      type: this.pickString(r, ['type', 'Type']),
      partyName: this.pickString(r, ['partyName', 'PartyName', 'Party Name']),
      item: this.pickString(r, ['item', 'Item', 'itemCode', 'ItemCode']),
      itemDesc: this.pickString(r, ['itemDesc', 'description', 'ItemDesc', 'Description', 'Item Desc']),
      itemType: this.pickString(r, ['itemType', 'ItemType', 'Item Type']),
      qty: this.pickNumber(r, ['qty', 'Qty']),
      rate: this.pickNumber(r, ['rate', 'Rate']),
      txblTotal: this.pickNumber(r, ['txblTotal', 'TxblTotal', 'taxableTotal', 'TaxableTotal']),
      cgstPercent: this.pickNumber(r, ['cgstPercent', 'cgstPer', 'CGST%', 'CgstPercent']),
      cgstAmt: this.pickNumber(r, ['cgstAmt', 'CGST Amt', 'CgstAmt']),
      sgstPercent: this.pickNumber(r, ['sgstPercent', 'sgstPer', 'SGST%', 'SgstPercent']),
      sgstAmt: this.pickNumber(r, ['sgstAmt', 'SGST Amt', 'SgstAmt']),
      igstPercent: this.pickNumber(r, ['igstPercent', 'igstPer', 'IGST%', 'IgstPercent']),
      igstAmt: this.pickNumber(r, ['igstAmt', 'IGST Amt', 'IgstAmt']),
      discount: this.pickNumber(r, ['discount', 'Discount']),
      total: this.pickNumber(r, ['total', 'Total', 'netTotal', 'NetTotal'])
    };
  }

  private pickString(obj: any, keys: string[]): string {
    if (!obj) return '';
    for (const key of keys) {
      const val = obj[key];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return '';
  }

  private pickNumber(obj: any, keys: string[]): number | null {
    if (!obj) return null;
    for (const key of keys) {
      const val = obj[key];
      if (val !== undefined && val !== null && val !== '') {
        const num = Number(val);
        if (!Number.isNaN(num)) {
          return num;
        }
      }
    }
    return null;
  }

  onReportTypeChange(): void {
    this.rows = [];
    this.counterRows = [];
    this.searchText = '';
    this.totalRecords = 0;
    this.pageIndex = 1;

    if (this.reportType === 'Job Bill' || this.reportType === 'Counter Bill') {
      this.search(true);
    }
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
  // Option वर click होण्यासाठी थोडा delay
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