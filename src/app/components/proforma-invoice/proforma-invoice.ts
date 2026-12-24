// src\app\components\proforma-invoice\proforma-invoice.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProformaInvoiceService } from '../../core/services/proforma-invoice-service';
import { NgbPaginationModule, NgbHighlight } from '@ng-bootstrap/ng-bootstrap';
import { FlatpickrDefaults, FlatpickrModule } from 'angularx-flatpickr';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { filterRows } from '../../shared/search/table-search';
import { getDefaultDateRange } from '../../shared/date-range';
@Component({
  selector: 'app-proforma-invoice',
  imports: [CommonModule, FormsModule, NgbPaginationModule,
    NgbHighlight, FlatpickrModule],
  templateUrl: './proforma-invoice.html',
  styleUrl: './proforma-invoice.scss',
  providers: [FlatpickrDefaults]
})
export class ProformaInvoice implements OnInit {
  readonly SUBMENU_ID = 22;
  canCreate = false;
  canDownload = false;

  invoices: any[] = [];
  filteredInvoices: any[] = [];
  paginatedInvoices: any[] = [];

  searchTerm: string = '';

  page = 1;
  pageSize = 10;

  filter: {
    fromDate: Date | null;
    toDate: Date | null;
    documentNo: string;
    customerName: string;
  } = {
    fromDate: null,
    toDate: null,
    documentNo: '',
    customerName: ''
  };

  constructor(
    private invoiceService: ProformaInvoiceService,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  ngOnInit() {
    this.setDefaultDateRange();
    this.loadInvoices();
  }

  private setDefaultDateRange(): void {
    const dateRange = getDefaultDateRange();
    this.filter.fromDate = new Date(`${dateRange.fromDate}T00:00:00`);
    this.filter.toDate = new Date(`${dateRange.toDate}T00:00:00`);
  }

  //    API CALL
  loadInvoices() {
    this.invoiceService.getAll().subscribe({
      next: (res: any) => {
        this.invoices = res;
        this.onSearch();
      },
      error: (err) => {
        console.error(err);                 // full object
      }
    });
  }

  //    FILTER BUTTON
  onSearch() {
    const from = this.filter.fromDate ? new Date(this.filter.fromDate).setHours(0, 0, 0, 0) : null;
    const to = this.filter.toDate ? new Date(this.filter.toDate).setHours(23, 59, 59, 999) : null;
    this.filteredInvoices = this.invoices.filter(x =>
      (!from || new Date(x.createdDate).getTime() >= from) &&
      (!to || new Date(x.createdDate).getTime() <= to) &&
      (!this.filter.documentNo || x.documentNo?.includes(this.filter.documentNo)) &&
      (!this.filter.customerName || x.customerName?.toLowerCase().includes(this.filter.customerName.toLowerCase()))
    );
    this.page = 1;
    this.updatePagination();
  }

  resetFilters(): void {
    this.filter = {
      fromDate: null,
      toDate: null,
      documentNo: '',
      customerName: ''
    };
    this.setDefaultDateRange();
    this.searchTerm = '';
    this.page = 1;
    this.onSearch();
  }

  //    GLOBAL SEARCH
  onSearchChange() {
    this.filteredInvoices = filterRows(this.invoices, this.searchTerm, [
      'documentNo', 'createdDate', 'customerName', 'invoiceType', 'serviceType', 'status', 'taxAmount', 'netAmount', 'totalAmount'
    ]);
    this.page = 1;
    this.updatePagination();
  }

  //    SORTING
  onSort(field: string) {
    this.filteredInvoices.sort((a, b) => {
      const valA = a[field] ?? '';
      const valB = b[field] ?? '';
      return valA > valB ? 1 : -1;
    });

    this.updatePagination();
  }

  //    PAGINATION
  updatePagination() {
    const start = (this.page - 1) * this.pageSize;
    this.paginatedInvoices = this.filteredInvoices.slice(start, start + this.pageSize);
  }

  onPageChange(page: number) {
    this.page = page;
    this.updatePagination();
  }

  //    ROW CLICK
  editInvoice(item: any) {
    // TODO: navigate to edit page
  }

  //    ADD BUTTON
  navigateToAddInvoice() {
    // TODO: router navigation
  }

  //    EXPORT
  exportExcel() {
    // TODO: implement export
  }
}