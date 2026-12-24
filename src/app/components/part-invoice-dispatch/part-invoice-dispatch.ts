// src\app\components\part-invoice-dispatch\part-invoice-dispatch.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import {
  InvoiceDispatchService,
  InvoiceDispatchFilter
} from '../../core/services/invoice-dispatchservice';
import { DealerService } from '../../core/services/dealer-service';
import { SearchSelect } from '../../shared/search-select/search-select';
import { getDefaultDateRange } from '../../shared/date-range';

@Component({
  selector: 'app-part-invoice-dispatch',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule, SearchSelect],
  templateUrl: './part-invoice-dispatch.html'
})
export class PartInvoiceDispatch implements OnInit {
  dispatchList: any[] = [];
  totalCount = 0;

  page = 1;
  pageSize = 25;

  dealerCode: string | null = null;
  dealers: any[] = [];
  fromDate: string | null = null;
  toDate: string | null = null;

  isLoading = false;
  errorMessage: string | null = null;
  dealerOptionsError: string | null = null;

  constructor(
    private invoiceDispatchService: InvoiceDispatchService,
    private dealerService: DealerService
  ) { }

  ngOnInit(): void {
    this.setDefaultDates();
    this.loadDealers();
    this.loadList();
  }

  private loadDealers(): void {
    this.dealerService.getDealerDropdown(null).subscribe({
      next: response => this.dealers = response?.data ?? [],
      error: error => {
        console.error('Failed to load dealer options for part dispatch.', error);
        this.dealerOptionsError = 'Failed to load dealer options.';
      }
    });
  }

  loadList(): void {
    this.isLoading = true;
    this.errorMessage = null;

    const filter: InvoiceDispatchFilter = {
      dealerCode: this.dealerCode,
      fromDate: this.fromDate ? new Date(`${this.fromDate}T00:00:00`) : null,
      toDate: this.toDate ? new Date(`${this.toDate}T00:00:00`) : null,
      pageIndex: this.page,
      pageSize: this.pageSize
    };

    this.invoiceDispatchService.getPartDispatchList(filter).subscribe({
      next: (res) => {
        this.dispatchList = res?.data ?? [];
        this.totalCount = res?.totalCount ?? 0;
        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'Failed to load part dispatch list.';
        this.isLoading = false;
      }
    });
  }

  onSearch(): void {
    this.page = 1;
    this.loadList();
  }

  onReset(): void {
    this.dealerCode = null;
    this.setDefaultDates();
    this.page = 1;
    this.loadList();
  }

  private setDefaultDates(): void {
    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadList();
  }

  onPageSizeChange(): void {
    this.page = 1;
    this.loadList();
  }
}