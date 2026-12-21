// src\app\components\vehicle-invoice-dispatch\vehicle-invoice-dispatch.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import {
  InvoiceDispatchService,
  InvoiceDispatchFilter
} from '../../core/services/invoice-dispatchservice';

@Component({
  selector: 'app-vehicle-invoice-dispatch',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule],
  templateUrl: './vehicle-invoice-dispatch.html'
})
export class VehicleInvoiceDispatch implements OnInit {
  dispatchList: any[] = [];
  totalCount = 0;

  page = 1;
  pageSize = 25;

  dealerCode: string | null = null;
  fromDate: string | null = null;
  toDate: string | null = null;

  isLoading = false;
  errorMessage: string | null = null;

  constructor(private invoiceDispatchService: InvoiceDispatchService) { }

  ngOnInit(): void {
    this.setDefaultDates();
    this.loadList();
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

    this.invoiceDispatchService.getVehicleDispatchList(filter).subscribe({
      next: (res) => {
        this.dispatchList = res?.data ?? [];
        this.totalCount = res?.totalCount ?? 0;
        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'Failed to load vehicle dispatch list.';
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
    const today = new Date();
    this.fromDate = this.formatDate(new Date(today.getFullYear(), today.getMonth(), 1));
    this.toDate = this.formatDate(today);
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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