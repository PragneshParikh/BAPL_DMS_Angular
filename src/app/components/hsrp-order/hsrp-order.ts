// src\app\components\hsrp-order\hsrp-order.ts
import { Component, OnInit } from '@angular/core';
import { HsrpService } from '../../core/services/hsrp-service';
import { StorageService } from '../../core/services/storage';
import { CommonModule } from '@angular/common';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { FormsModule } from '@angular/forms';
import { FlatpickrDefaults, FlatpickrModule } from 'angularx-flatpickr';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';
import { ActivatedRoute, Route, Router } from '@angular/router';
import { PrefixService } from '../../core/services/prefix';
import { log } from 'console';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { filterRows } from '../../shared/search/table-search';
import { getDefaultDateRange } from '../../shared/date-range';
@Component({
  selector: 'app-hsrp-order',
  imports: [CommonModule, NgbModule, FormsModule, FlatpickrModule],
  templateUrl: './hsrp-order.html',
  styleUrl: './hsrp-order.scss',
  providers: [FlatpickrDefaults, FlatpickrModule],
})
export class HSRPOrder implements OnInit {
  selectedType: string = "order";
  selectAll = false;
  readonly SUBMENU_ID = 48;
  canCreate = false;
  canEdit = false;
  model = {
    orderNo: '',
    orderDate: new Date().toISOString().substring(0, 10),
    supplierLedgerId: ''
  };

  isSuperAdmin = false;
  isEditMode = false;

  orders: any[] = [];
  filteredOrders: any[] = [];
  paginatedOrders: any[] = [];

  searchTerm = '';
  page = 1;
  pageSize = 10;

  filter: { fromDate: Date | string | null; toDate: Date | string | null } = {
    fromDate: null,
    toDate: null
  };

  Suppliers: any[] = [];
  isIndeterminate = false;
  orderId: string;

  constructor(
    private hsrpService: HsrpService,
    private storageService: StorageService,
    private ledgerService: LedgerMasterService,
    private toasterService: ToastService,
    private loaderService: LoaderService,
    private route: ActivatedRoute,
    private router: Router,
    private prefixService: PrefixService,
    private menuAccess: MenuAccessService
  ) { 
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }

  async ngOnInit() {
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: new Date(`${dateRange.fromDate}T00:00:00`),
      toDate: new Date(`${dateRange.toDate}T00:00:00`)
    };
    this.orderId = this.route.snapshot.paramMap.get('id');

    this.isSuperAdmin =
      this.storageService.getRole()?.toLowerCase() === 'superadmin';

    if (this.orderId) {
      this.isEditMode = true;

      // edit mode
      await this.getSupplierList();
      this.loadOrderForEdit(this.orderId);

    } else {

      // create mode
      this.generateNewOrderNo();
      this.getSupplierList();
      this.getPendingHSRPOrder();
    }
  }

  // ---------------- SUPPLIER ----------------
  getSupplierList() {
    this.ledgerService.getLedgerByType('supplier').subscribe(res => {
      this.Suppliers = res || [];
      if (!this.isEditMode) {
        this.model.supplierLedgerId = this.Suppliers[0].id;
      }

      // if (this.isEditMode && this.orders.length > 0) {
      //   this.model.supplierLedgerId = this.orders[0].supplierLedgerId;
      // }

      // default for create mode
      // if (!this.orderId && this.Suppliers.length > 0) {
      //   this.model.supplierLedgerId = this.Suppliers[0].ledgerId;
      // }
    });
  }

  // ---------------- NEW ORDER NO ----------------
  generateNewOrderNo() {
    const dealerCode = this.storageService.getDealerCode();

    this.prefixService
      .getPrefixByDealerByModule(dealerCode, 'hsrp_order')
      .subscribe({
        next: (res: string) => {
          this.model.orderNo = res;
        },
        error: (err) => {
          console.error('Error fetching prefix:', err);
        }
      });
  }
  onFilterChange() {
    this.getPendingHSRPOrder();
  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: new Date(`${dateRange.fromDate}T00:00:00`),
      toDate: new Date(`${dateRange.toDate}T00:00:00`)
    };
    this.searchTerm = '';
    this.selectedType = 'order';
    this.page = 1;
    this.getPendingHSRPOrder();
  }

  onTypeChange() {
    if (this.selectedType === "inward") {
      this.router.navigate(['/hsrp-inward']);
    }
  }
  // ---------------- LIST ----------------
  getPendingHSRPOrder(): void {

    let dealerCode = '';

    if (!this.isSuperAdmin) {
      dealerCode = this.storageService.getDealerCode();
    }

    // 29.12.2026 search fixed: after a date was picked the model holds a "yyyy-MM-dd" string (not a Date), formatDate()
    // failed on it and no search was sent. Also: back to page 1 and the search box text kept after every load.
    this.loaderService.show();
    this.hsrpService.getPendingHSRPOrders(dealerCode, this.formatDate(this.filter.fromDate), this.formatDate(this.filter.toDate)).subscribe({
      next: (res: any) => {
        this.loaderService.hide();
        this.orders = (res || []).map(item => ({
          ...item,
          isFrontPlate: item.isFrontPlate ?? true,
          isRearPlate: item.isRearPlate ?? true
        }));

        this.page = 1;
        this.selectAll = false;
        this.isIndeterminate = false;
        if (this.searchTerm?.trim()) this.onSearchChange();
        else { this.filteredOrders = [...this.orders]; this.updatePagination(); }
      },
      error: (err) => {
        this.loaderService.hide();
        console.error(err);
        this.toasterService.show(err?.error?.message || 'Could not load pending HSRP orders.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  formatDate(value: Date | string | null): string | undefined {
    if (!value) return undefined;
    // flatpickr gives a "yyyy-MM-dd" string once a date is picked (dateFormat Y-m-d), a Date before that
    if (typeof value === 'string') {
      const s = value.trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
      const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);   // d-m-Y
      if (m) return `${m[3]}-${m[2]}-${m[1]}`;
      const parsed = new Date(s);
      if (isNaN(parsed.getTime())) return undefined;
      value = parsed;
    }
    const date = value as Date;
    if (isNaN(date.getTime())) return undefined;

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; // yyyy-MM-dd
  }

  // ---------------- EDIT ----------------
  loadOrderForEdit(id: any) {
    this.hsrpService.getHSRPById(id).subscribe({
      next: (res: any) => {

        this.orders = Array.isArray(res) ? res : [res];
        this.filteredOrders = [...this.orders];

        if (this.orders.length > 0) {
          const first = this.orders[0];

          // order no (fallback if empty)
          this.model.orderNo = first.orderNo || this.model.orderNo;

          this.model.orderDate = first.orderDate
            ? new Date(first.orderDate).toISOString().substring(0, 10)
            : '';

          // supplier
          this.model.supplierLedgerId = first.supplierLedgerId;
        }

        this.updatePagination();
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  // ---------------- SEARCH ----------------
  onSearchChange(): void {
    this.filteredOrders = filterRows(this.orders, this.searchTerm, [
      'chassisNo', 'regNo', 'invoiceNo', 'invoiceDate', 'saleBillNo', 'customerName', 'customerMobile', 'modelName',
      'colour', 'hsrpStatus', 'hsrpstatus', 'hsrpResponse', 'supplierName', 'orderNo'
    ]);
    this.page = 1;
    this.updatePagination();
  }

  // ---------------- PAGINATION ----------------
  onPageChange(page: number): void {
    this.page = page;
    this.updatePagination();
  }

  updatePagination(): void {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedOrders = this.filteredOrders.slice(start, end);
  }

  // ---------------- SELECT ----------------
  toggleSelectAll() {
    this.paginatedOrders.forEach(item => {
      item.selected = this.selectAll;
    });
    this.isIndeterminate = false;
  }

  onRowSelectionChange() {
    const selectedCount = this.paginatedOrders.filter(x => x.selected).length;

    this.selectAll = selectedCount === this.paginatedOrders.length;
    this.isIndeterminate =
      selectedCount > 0 && selectedCount < this.paginatedOrders.length;
  }

  // ---------------- SAVE ----------------
  submitHSRPOrder() {
    this.loaderService.show();
    let hasError = false;

    this.paginatedOrders.forEach(item => {
      if (item.selected &&
        (item.isFrontPlate == null || item.isRearPlate == null)) {
        item.hasError = true;
        hasError = true;
      } else {
        item.hasError = false;
      }
    });

    if (hasError) {
      this.loaderService.hide();
      this.toasterService.show('Please complete plate selection for highlighted rows.', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }

    const dealerCode = this.storageService.getDealerCode();
    const selectedItems = this.paginatedOrders.filter(x => x.selected);

    const missingRegistration = selectedItems.filter(x => !x.regNo || x.regNo.trim() === '');
    if (missingRegistration.length > 0) {
      this.loaderService.hide();
      const chassisList = selectedItems.filter(x => !x.regNo || x.regNo.trim() === '').map(x => x.chassisNo);
      this.toasterService.show(`Registration number is missing for chassis: ${chassisList.join(', ')}`, {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }

    if (selectedItems.length === 0) {
      this.loaderService.hide();
      this.toasterService.show('Please select atleast one row', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }

    const payload = selectedItems.map(item => ({
      id: item.id ?? null,
      dealerCode: dealerCode,
      chassisNo: item.chassisNo,
      customerName: item.customerName,
      regNo: item.regNo,
      invoiceNo: item.invoiceNo,
      isFrontPlate: item.isFrontPlate,
      isRearPlate: item.isRearPlate,
      isTlpsticker: false,
      customerLedgerId: item.customerLedgerId,
      saleBillDetailsId: item.saleBillDeailsId,
      saleBillNo: item.saleBillNo,
      supplierLedgerId: this.model.supplierLedgerId,
      orderDate: this.model.orderDate,
      orderNo: this.model.orderNo
    }));
    if (this.isEditMode) {
      this.hsrpService.updateBulkHSRPOrder(payload).subscribe({
        next: (res) => {

          this.loaderService.hide();

          this.toasterService.show('HSRP Order Saved', {
            classname: 'bg-success text-white',
            delay: 5000
          });

          this.getPendingHSRPOrder();
        },
        error: () => {
          this.loaderService.hide();
          this.toasterService.show('Error saving order', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      });
    }
    else {

      this.hsrpService.createBulkHSRPOrder(payload).subscribe({
        next: (res) => {
          if (Array.isArray(res)) {
            const failed = res.find(
              x => x.hsrpstatus?.trim().toLowerCase() === 'failed'
            );

            if (failed) {
              this.loaderService.hide();
              this.toasterService.show(
                failed.hsrpresponse || 'HSRP order failed',
                {
                  classname: 'bg-danger text-white',
                  delay: 5000
                }
              );
              return;
            }
          }

          this.loaderService.hide();
          this.toasterService.show('HSRP Order Saved', {
            classname: 'bg-success text-white',
            delay: 5000
          });

          this.getPendingHSRPOrder();
        },
        error: () => {
          this.loaderService.hide();   // 29.12.2026 the loader stayed on after a failed save
          this.toasterService.show('Error saving order', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      });
    }
  }

  hasSelection(): boolean {
    return this.filteredOrders.some(x => x.selected);
  }

  navigateToListingPage() {
    this.router.navigate(['/hsrp-order-list']);
  }
}