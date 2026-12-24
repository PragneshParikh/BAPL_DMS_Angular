// src\app\components\hsrp-order\hsrporder-list\hsrporder-list.ts
import { Component, OnInit } from '@angular/core';
import { HsrpService } from '../../../core/services/hsrp-service';
import { StorageService } from '../../../core/services/storage';
import { FlatpickrDefaults, FlatpickrModule } from 'angularx-flatpickr';
import { CommonModule } from '@angular/common';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { filterRows } from '../../../shared/search/table-search';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-hsrporder-list',
  imports: [CommonModule, NgbModule, FormsModule, FlatpickrModule],
  templateUrl: './hsrporder-list.html',
  styleUrl: './hsrporder-list.scss',
  providers: [FlatpickrDefaults, FlatpickrModule],
})
export class HSRPOrderList implements OnInit {
  filter: {
    fromDate: Date,
    toDate: Date
  };
  isSuperAdmin: boolean = false;
  readonly SUBMENU_ID = 48;
  canDownload = false;
  orders: any[] = [];
  filteredOrders: any[] = [];
  paginatedOrders: any[] = [];

  searchTerm: string = '';

  page: number = 1;
  pageSize: number = 10;

  // selection
  selectAll: boolean = false;
  isIndeterminate: boolean = false;

  constructor(
    private hsrpService: HsrpService,
    private storageService: StorageService,
    private router: Router,
    private menuAccess: MenuAccessService
  ) {
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);  
   }

  ngOnInit(): void {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: new Date(`${dateRange.fromDate}T00:00:00`),
      toDate: new Date(`${dateRange.toDate}T00:00:00`)
    };
    this.getHSRPOrders();
  }

  getHSRPOrders(): void {

    let dealerCode = '';

    if (!this.isSuperAdmin) {
      dealerCode = this.storageService.getDealerCode();
    }

    this.hsrpService.getAllHSRPOrders(dealerCode, this.formatDate(this.filter.fromDate), this.formatDate(this.filter.toDate)).subscribe({
      next: (res: any) => {

        this.orders = (res || []).map((x: any) => ({
          ...x,
          isFrontPlate: x.isFrontPlate ?? false,
          isRearPlate: x.isRearPlate ?? false,
          selected: false
        }));

        this.filteredOrders = [...this.orders];

        this.page = 1;
        this.updatePagination();
      },
      error: (err) => console.error(err)
    });
  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: new Date(`${dateRange.fromDate}T00:00:00`),
      toDate: new Date(`${dateRange.toDate}T00:00:00`)
    };
    this.searchTerm = '';
    this.page = 1;
    this.getHSRPOrders();
  }

  updatePagination(): void {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedOrders = this.filteredOrders.slice(start, end);
  }

  onPageChange(page: number): void {
    this.page = page;
    this.updatePagination();
  }

  // SEARCH
  onSearchChange(): void {
    this.filteredOrders = filterRows(this.orders, this.searchTerm, [
      'chassisNo', 'regNo', 'orderNo', 'orderDate', 'saleBillNo', 'invoiceNo', 'customerName', 'customerMobile',
      'supplierName', 'colour', 'hsrpStatus', 'hsrpstatus', 'hsrpResponse', 'inwardStatus', 'inwardResponse'
    ]);
    this.page = 1;
    this.updatePagination();
  }

  // SELECT ALL
  toggleSelectAll(): void {
    this.filteredOrders.forEach(x => x.selected = this.selectAll);
    this.isIndeterminate = false;
  }

  formatDate(date: Date | null): string | undefined {
    if (!date) return undefined;

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  // ROW SELECT
  onRowSelectionChange(): void {

    const selectedCount = this.filteredOrders.filter(x => x.selected).length;

    this.selectAll = selectedCount === this.filteredOrders.length;
    this.isIndeterminate = selectedCount > 0 && !this.selectAll;
  }

  hasSelection(): boolean {
    return this.filteredOrders.some(x => x.selected);
  }

  goToDetails(item: any) {

    this.router.navigate(['/hsrp-order', item.id]);
  }

  navigateToAdd() {
    this.router.navigate(['/hsrp-order']);
  }
  downloadHSRPExcel() {
    this.isSuperAdmin = this.storageService.getRole() === 'SuperAdmin';
    const dealerCode = this.storageService.getDealerCode();

    this.hsrpService.downloadHSRPExcel(this.isSuperAdmin, dealerCode, this.filter.fromDate, this.filter.toDate)
      .subscribe((response: Blob) => {

        const blob = new Blob([response], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const url = window.URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        a.download = 'HSRPList.xlsx';
        a.click();

        window.URL.revokeObjectURL(url);
      });
  }
}
