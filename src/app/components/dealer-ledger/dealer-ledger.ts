import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import autoTable from 'jspdf-autotable';
import { jsPDF } from 'jspdf';
import { from } from 'rxjs';
import { map, mergeMap, toArray } from 'rxjs/operators';
import { ReportService } from '../../core/services/report.service';
import { StorageService } from '../../core/services/storage';
import { DealerLedgerService } from './dealer-ledger.service';
import { buildDealerLedgerStatement, DealerLedgerDealer, DealerLedgerEntry } from './dealer-ledger.model';
import { SearchSelect } from '../../shared/search-select/search-select';
import { exportExcelFile } from '../../shared/excel-export';
import { getDefaultDateRange } from '../../shared/date-range';

@Component({
  selector: 'app-dealer-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule, SearchSelect],
  templateUrl: './dealer-ledger.html',
  styleUrl: './dealer-ledger.scss'
})
export class DealerLedger implements OnInit {
  private defaultDateRange = getDefaultDateRange();
  readonly isAdmin: boolean;
  entries: DealerLedgerEntry[] = [];

  dealers: DealerLedgerDealer[] = [];
  readonly pageSizeOptions = [10, 25, 50, 100];
  page = 1;
  pageSize = 25;
  selectedDealerCode = '';
  fromDate = this.defaultDateRange.fromDate;
  toDate = this.defaultDateRange.toDate;
  isLoadingDealers = false;
  isSearching = false;
  exporting = false;
  errorMessage = '';
  private readonly loggedInDealerCode: string;
  get paginatedEntries(): DealerLedgerEntry[] {
    const start = (this.page - 1) * this.pageSize;
    return this.entries.slice(start, start + this.pageSize);
  }

  get pageStart(): number {
    return this.entries.length ? (this.page - 1) * this.pageSize + 1 : 0;
  }

  get pageEnd(): number {
    return Math.min(this.page * this.pageSize, this.entries.length);
  }

  constructor(
    private readonly reportService: ReportService,
    private readonly dealerLedgerService: DealerLedgerService,
    storage: StorageService
  ) {
    const role = (storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.loggedInDealerCode = storage.getDealerCode().trim();
    if (!this.isAdmin) this.selectedDealerCode = this.loggedInDealerCode;
  }

  ngOnInit(): void {
    if (!this.isAdmin && !this.loggedInDealerCode) {
      this.errorMessage = 'Your login is not mapped to a dealer account.';
      return;
    }
    this.loadDealers();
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

    const selectedCode = this.isAdmin ? this.selectedDealerCode : this.loggedInDealerCode;
    const selectedDealer = this.dealers.find(dealer =>
      dealer.dealerCode.toLowerCase() === selectedCode.toLowerCase()
    );
    if (!selectedDealer) {
      this.errorMessage = 'Select a dealer before searching the ledger.';
      return;
    }
    this.entries = [];
    this.page = 1;
    this.isSearching = true;
    from([selectedDealer]).pipe(
      mergeMap(dealer => {
        const partyCode = dealer.erpPartyCode?.trim() || dealer.dealerCode;
        return this.dealerLedgerService.getLedger(this.fromDate, this.toDate, partyCode).pipe(
          map(rows => buildDealerLedgerStatement(rows, this.fromDate, this.toDate, dealer))
        );
      }, 4),
      toArray(),
      map(groups => groups.flat())
    ).subscribe({
      next: entries => {
        this.entries = entries;
        this.page = 1;
        this.isSearching = false;
      },
      error: (error: unknown) => {
        const requestError = error instanceof HttpErrorResponse ? error : null;
        console.error('Unable to load the Dealer Ledger from ERP.', requestError
          ? {
            status: requestError.status,
            statusText: requestError.statusText,
            url: requestError.url,
            message: requestError.message
          }
          : error);
        const failedRequest = 'ERP ledger request';
        this.errorMessage = requestError?.status === 401 || requestError?.status === 403
          ? `${failedRequest} was denied (HTTP ${requestError.status}). Verify ERP access for this login.`
          : requestError?.status === 0
            ? `Could not connect to the ${failedRequest}. Check network or ERP CORS access.`
            : requestError
              ? `${failedRequest} failed (HTTP ${requestError.status}).`
              : 'Could not load the Dealer Ledger from ERP. Please try again.';
        this.isSearching = false;
      }
    });
  }

  resetFilters(): void {
    this.defaultDateRange = getDefaultDateRange();
    this.fromDate = this.defaultDateRange.fromDate;
    this.toDate = this.defaultDateRange.toDate;
    this.selectedDealerCode = this.isAdmin ? '' : this.loggedInDealerCode;
    this.entries = [];
    this.page = 1;
    this.errorMessage = '';
  }

  exportExcel(): void {
    if (!this.entries.length) {
      this.errorMessage = 'There are no ledger transactions to export.';
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['Voucher No.', 'Voucher Date', 'Particulars', 'DR Amount', 'CR Amount',
          'Closing Amount', 'Branch', 'Product Group'],
        this.entries.map(entry => [
          entry.voucherNo ?? '',
          this.formatDisplayDate(entry.voucherDate),
          entry.particulars ?? '',
          Number(entry.drAmt) || 0,
          Number(entry.crAmt) || 0,
          Number(entry.closingAmt) || 0,
          entry.branchName ?? '',
          entry.productGroupName ?? ''
        ]),
        `Dealer_Ledger_${this.selectedDealerCode}_${this.fromDate}_to_${this.toDate}`,
        'Dealer Ledger'
      );
      this.errorMessage = '';
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Could not export the dealer ledger.';
    } finally {
      this.exporting = false;
    }
  }

  onPageSizeChange(): void {
    this.page = 1;
  }

  downloadPdf(): void {
    if (!this.entries.length || typeof window === 'undefined') return;

    const headers = [
      'Voucher No.',
      'Voucher Date',
      'Particulars',
      'DR Amount',
      'CR Amount',
      'Closing Amount',
      'Branch',
      'Product Group'
    ];
    const rows = this.entries.map(entry => [
      entry.voucherNo ?? '',
      this.formatDisplayDate(entry.voucherDate),
      entry.particulars ?? '',
      this.formatAmount(entry.drAmt),
      this.formatAmount(entry.crAmt),
      this.formatAmount(entry.closingAmt),
      entry.branchName ?? '',
      entry.productGroupName ?? ''
    ]);

    try {
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      pdf.setProperties({ title: 'Dealer Ledger' });
      autoTable(pdf, {
        head: [headers],
        body: rows,
        startY: 28,
        margin: { top: 28, right: 8, bottom: 13, left: 8 },
        styles: { font: 'helvetica', fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
        headStyles: { fillColor: [35, 78, 121], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [246, 248, 251] },
        didParseCell: data => {
          if (data.section === 'body' && this.entries[data.row.index]?.isOpeningBalance) {
            data.cell.styles.fillColor = [225, 238, 249];
            data.cell.styles.fontStyle = 'bold';
          }
        },
        didDrawPage: data => {
          const pageWidth = pdf.internal.pageSize.getWidth();
          const pageHeight = pdf.internal.pageSize.getHeight();
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(14);
          pdf.text('Dealer Ledger', 8, 10);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          const dealerLabel = this.dealers.find(dealer =>
            dealer.dealerCode.toLowerCase() === this.selectedDealerCode.toLowerCase()
          )?.dealerName ?? this.selectedDealerCode;
          pdf.text(
            `${this.formatDisplayDate(this.fromDate)} to ${this.formatDisplayDate(this.toDate)} | ${dealerLabel}`,
            8,
            16
          );
          pdf.text(`Page ${data.pageNumber}`, pageWidth - 8, pageHeight - 5, { align: 'right' });
        }
      });

      const filename = `dealer-ledger-${this.fileNamePart(this.selectedDealerCode)}-${this.fromDate}-to-${this.toDate}.pdf`;
      pdf.save(filename);
      this.errorMessage = '';
    } catch (error) {
      console.error('Unable to generate the Dealer Ledger PDF.', error);
      this.errorMessage = 'Could not generate the Dealer Ledger PDF. Please try again.';
    }
  }

  private formatDisplayDate(value: string | null): string {
    if (!value) return '';
    const date = value.slice(0, 10);
    const [year, month, day] = date.split('-');
    return year && month && day ? `${day}-${month}-${year}` : value;
  }

  private formatAmount(value: number | null): string {
    return value === null ? '' : value.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  private fileNamePart(value: string): string {
    return value.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '') || 'ledger';
  }

  private loadDealers(): void {
    this.isLoadingDealers = true;
    this.reportService.getDealerDropdown().subscribe({
      next: dealers => {
        this.dealers = (dealers ?? []).map(dealer => ({
          dealerCode: String(dealer.dealerCode ?? '').trim(),
          dealerName: dealer.dealerName,
          erpPartyCode: dealer.erpPartyCode ?? null
        })).filter(dealer => !!dealer.dealerCode)
          .sort((left, right) =>
            left.dealerCode.localeCompare(right.dealerCode, undefined, {
              numeric: true,
              sensitivity: 'base'
            })
          );
        this.isLoadingDealers = false;
        if (!this.isAdmin) {
          const dealer = this.dealers.find(item =>
            item.dealerCode.toLowerCase() === this.loggedInDealerCode.toLowerCase()
          );
          if (!dealer) {
            this.errorMessage = 'Your dealer account was not returned by Dealer Master.';
          } else {
            this.search();
          }
        }
      },
      error: error => {
        console.error('Unable to load dealers for the Dealer Ledger filter.', error);
        this.errorMessage = 'Could not load the dealer list. Please try again.';
        this.isLoadingDealers = false;
      }
    });
  }

}
