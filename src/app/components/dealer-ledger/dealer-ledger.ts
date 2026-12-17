import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReportService } from '../../core/services/report.service';
import { StorageService } from '../../core/services/storage';
import { DealerLedgerDealer, DealerLedgerEntry } from './dealer-ledger.model';

@Component({
  selector: 'app-dealer-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dealer-ledger.html',
  styleUrl: './dealer-ledger.scss'
})
export class DealerLedger implements OnInit {
  readonly isAdmin: boolean;
  entries: DealerLedgerEntry[] = [];

  dealers: DealerLedgerDealer[] = [];
  selectedDealerCode = '*';
  fromDate = this.getDefaultFromDate();
  toDate = this.getDefaultToDate();
  isLoadingDealers = false;
  errorMessage = '';
  infoMessage = 'Connect the third-party ledger API to load and export ledger records.';

  constructor(
    private readonly reportService: ReportService,
    storage: StorageService
  ) {
    const role = (storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = role === 'admin' || role === 'superadmin';
  }

  ngOnInit(): void {
    if (this.isAdmin) this.loadDealers();
  }

  search(): void {
    this.errorMessage = '';
    if (!this.fromDate || !this.toDate) {
      this.errorMessage = 'Select both a from date and a to date.';
      return;
    }
    if (this.fromDate > this.toDate) {
      this.errorMessage = 'The from date must be on or before the to date.';
      return;
    }

    this.infoMessage = 'Date and dealer filters are ready. Ledger search will be available after the API is connected.';
  }

  resetFilters(): void {
    this.fromDate = this.getDefaultFromDate();
    this.toDate = this.getDefaultToDate();
    this.selectedDealerCode = '*';
    this.errorMessage = '';
    this.infoMessage = 'Connect the third-party ledger API to load and export ledger records.';
  }

  downloadPdf(): void {
    if (!this.entries.length || typeof window === 'undefined') return;
    window.print();
  }

  private loadDealers(): void {
    this.isLoadingDealers = true;
    this.reportService.getDealerDropdown().subscribe({
      next: dealers => {
        this.dealers = (dealers ?? []).map(dealer => ({
          dealerCode: dealer.dealerCode,
          dealerName: dealer.dealerName
        }));
        this.isLoadingDealers = false;
      },
      error: error => {
        console.error('Unable to load dealers for the Dealer Ledger filter.', error);
        this.errorMessage = 'Could not load the dealer list. Please try again.';
        this.isLoadingDealers = false;
      }
    });
  }

  private getDefaultFromDate(): string {
    const now = new Date();
    return this.formatDate(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  private getDefaultToDate(): string {
    return this.formatDate(new Date());
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
