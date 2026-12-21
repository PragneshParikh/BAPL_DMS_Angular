import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { HistoricalEbwReportService } from '../../../core/services/historical-ebw-report-service';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { monthToDateInputRange } from '../../../shared/date-range';

type Dealer = { dealerCode: string; dealerName: string };

@Component({
  selector: 'app-historical-ebw-report',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltipModule],
  templateUrl: './historical-ebw-report.html',
})
export class HistoricalEbwReport implements OnInit {
  private api = inject(HistoricalEbwReportService);
  private cdr = inject(ChangeDetectorRef);
  private request?: Subscription;
  private readonly defaultDateRange = monthToDateInputRange();

  rows: any[] = [];
  dealers: Dealer[] = [];
  dealerSearch = '';
  showDealerDropdown = false;
  status = '';
  totalRecords = 0;
  loading = false;
  importing = false;
  pageSizes = [10, 20, 30, 40, 50];
  isAdmin = (localStorage.getItem('role') || localStorage.getItem('Role') || '').toLowerCase().includes('admin');
 // filter = { dealerCode: '', fromDate: '', toDate: '', search: '', pageIndex: 1, pageSize: 10 };
  filter = {
    dealerCode: '',
    fromDate: this.defaultDateRange.fromDate,
    toDate: this.defaultDateRange.toDate,
    search: '',
    pageIndex: 1,
    pageSize: 10,
  };
  get totalPages() { return Math.max(1, Math.ceil(this.totalRecords / this.filter.pageSize)); }

  get filteredDealers() {
    const q = this.dealerSearch.trim().toLowerCase();
    if (!q || this.filter.dealerCode) return this.dealers;
    return this.dealers.filter(d => `${d.dealerCode} - ${d.dealerName}`.toLowerCase().includes(q));
  }

  ngOnInit() {
    if (!this.isAdmin) return;
    this.api.dealers().subscribe(res => {
      const list = Array.isArray(res) ? res : (res?.data || res?.items || []);
      this.dealers = list
        .map((d: any) => ({
          dealerCode: String(d.dealerCode ?? d.DealerCode ?? d.code ?? d.value ?? '').trim(),
          dealerName: String(d.dealerName ?? d.DealerName ?? d.name ?? d.text ?? d.label ?? '').trim(),
        }))
        .filter((d: Dealer) => d.dealerCode);
      this.cdr.detectChanges();
    });
  }

  load(page = 1) {
    this.request?.unsubscribe();
    this.filter.pageIndex = page;

    if (!this.status) {
      this.rows = [];
      this.totalRecords = 0;
      this.loading = false;
      return;
    }

    this.loading = true;
    this.request = this.api.list(this.filter).subscribe({
      next: r => { this.rows = r.data; this.totalRecords = r.totalRecords; this.loading = false; this.cdr.detectChanges(); },
      error: e => { this.loading = false; this.cdr.detectChanges(); alert(e?.error?.message || 'Failed to load data.'); },
    });
  }

  onDealerInput() {
    this.filter.dealerCode = '';
    this.showDealerDropdown = true;
  }

  onDealerBlur() {
    setTimeout(() => { this.showDealerDropdown = false; this.cdr.detectChanges(); }, 180);
  }

  selectDealer(d: Dealer | null) {
    this.filter.dealerCode = d?.dealerCode ?? '';
    this.dealerSearch = d ? `${d.dealerCode} - ${d.dealerName}` : '';
    this.showDealerDropdown = false;
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    this.importing = true;
    this.api.import(file).subscribe({
      next: r => { this.importing = false; this.cdr.detectChanges(); alert(r.message); this.load(); },
      error: e => { this.importing = false; this.cdr.detectChanges(); alert(e?.error?.message || 'Import failed.'); },
    });
  }

  exportExcel() {
    this.api.export(this.filter).subscribe({
      next: blob => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'Historical_EBW_Report.xlsx';
        a.click();
        URL.revokeObjectURL(a.href);
      },
      error: () => alert('Failed to export.'),
    });
  }
}