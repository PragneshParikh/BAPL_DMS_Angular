// src\app\components\repair-bill\repair-bill-list\repair-bill-list.ts
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { NgbDropdown, NgbDropdownModule, NgbPagination, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

import { RepairBillSearchModel } from '../../../ViewModels/RepairBillModel';
import { StorageService } from '../../../core/services/storage';
import { RepairBillService } from '../../../core/services/repair-bill-service';
import { LocationName } from '../../../ViewModels/ReceiptEntryModel';
import { ToastService } from '../../../shared/toaster/toast-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { LoaderService } from '../../../core/services/loader';
import Swal from 'sweetalert2';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { readDashboardDrill } from '../../../shared/dashboard-drill';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-repair-bill-list',
  imports: [FormsModule, CommonModule, NgbTooltip, NgbPagination, NgbDropdownModule],
  templateUrl: './repair-bill-list.html',
  styleUrl: './repair-bill-list.scss',
})
export class RepairBillList implements OnInit, OnDestroy {
  readonly SUBMENU_ID = 51;
  canCreate = false;
  canEdit = false;
  canDelete = false;
  canDownload = false;

  locations: LocationName[] = [];
  /** 24.12.2026 false = no location list for this login (Admin / BG employee): built from the bills shown */
  private locationsFromApi = false;

  repairBillList: any[] = [];
  chassisList: any[] = [];

  filteredData: any[] = [];
  pagedData: any[] = [];

  page = 1;
  pageSize = 10;
  collectionSize = 0;
  isSuperAdmin: boolean;

  private searchTimeout: any;
  private searchRequestId = 0;
  private routeRefreshSubscription?: Subscription;
  private skippedInitialNavigationEnd = false;
  dealerCode: string;
  role: string;

  constructor(
    private router: Router,
    private storageService: StorageService,
    private repairBillService: RepairBillService,
    private toaster: ToastService,
    private locationService: LocationMasterService,
    private loader: LoaderService,
    private menuAccess: MenuAccessService
  ) {
      this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
      this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
      this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
      this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  /** 19.12.2026 opened from a dashboard: use its dates; 24.12.2026 the "Proforma" card also passes status */
  readonly drill = readDashboardDrill();
  statusFilter: string = this.drill.param('status') || '';

  private applyStatus(rows: any[]): any[] {
    const s = this.statusFilter.trim().toLowerCase();
    return s ? (rows || []).filter(r => (r?.repairBillStatus ?? '').toString().trim().toLowerCase() === s) : (rows || []);
  }

  clearStatus(): void {
    this.statusFilter = '';
    this.search();
  }

  repairbillsearchModel: RepairBillSearchModel = {
    dealerCode: '',
    fromDate: '',
    toDate: '',
    serviceLocation: '',
    jobNo: null,
    billNo: null,
    chassisNo: ''
  };

  ngOnInit(): void {

    this.routeRefreshSubscription = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd)
    ).subscribe(event => {
      if (!this.skippedInitialNavigationEnd) {
        this.skippedInitialNavigationEnd = true;
        return;
      }

      const currentPath = event.urlAfterRedirects.split(/[?#]/, 1)[0];
      if (currentPath === '/repair-bill-list') {
        this.search();
      }
    });
     
       this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
  
      if (!this.isSuperAdmin) {
        this.dealerCode = this.storageService.getDealerCode();
       
      } else {
         this.dealerCode = null;
         this.role = this.storageService.getRole();
         console.log(this.isSuperAdmin);
        
      }

    const dateRange = getDefaultDateRange();
    this.repairbillsearchModel.fromDate = this.drill.from ?? dateRange.fromDate;
    this.repairbillsearchModel.toDate = this.drill.to ?? dateRange.toDate;
    this.fetchLocations();
    this.search();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimeout);
    this.routeRefreshSubscription?.unsubscribe();
  }


  // Dealer Locations
  fetchLocations(): void {
    const dealerCode = this.isSuperAdmin ? null : this.storageService.getDealerCode();
    const loginLocationCode = this.isSuperAdmin
      ? ''
      : this.storageService.getLoginLocationCode().trim().toLowerCase();
    this.locationService.getLocationList(dealerCode as any).subscribe({
      next: (data: LocationName[]) => {
        const workingDealerCode = (dealerCode || '').trim().toLowerCase();
        this.locations = (data || []).filter(location => {
          const locationCode = String(location?.locCode || '').trim();
          const locationDealerCode = String(location?.dealerCode || '').trim().toLowerCase();
          return !!locationCode &&
            Number(location.locareadidNo) === 2 &&
            /W\d*$/i.test(locationCode) &&
            (!workingDealerCode || (locationDealerCode
              ? locationDealerCode === workingDealerCode
              : locationCode.toLowerCase().startsWith(workingDealerCode))) &&
            (!loginLocationCode || locationCode.toLowerCase() === loginLocationCode);
        });
        this.locationsFromApi = this.locations.length > 0;
      },
      error: (err) => { console.error('Error fetching locations', err); }
    });
  }

  // Search Delay
  onSearchChange(): void {
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => { this.search(); }, 200);
  }

  search(): void {
    const requestId = ++this.searchRequestId;
    this.page = 1;

    const payload = {
      locationCode: this.repairbillsearchModel.serviceLocation || null,
      billNo: this.repairbillsearchModel.billNo || null,
      jobNo: this.repairbillsearchModel.jobNo || null,
      chassisNo: this.repairbillsearchModel.chassisNo || null,
      dateFrom: this.repairbillsearchModel.fromDate || null,
      dateTo: this.repairbillsearchModel.toDate || null
    };

    this.loader.show();
    this.repairBillService.getAllRepairBillList(payload).subscribe({
      next: (res: any[]) => {
        if (requestId !== this.searchRequestId) {
          return;
        }

        const rows = Array.isArray(res) ? res : [];
        this.repairBillList = rows;
        // 24.12.2026 no dealer location list (Admin / BG employee): offer the locations of the bills loaded
        if (!this.locationsFromApi && !this.repairbillsearchModel.serviceLocation) {
          const codes = [...new Set(rows.map((x: any) => (x?.locationCode ?? '').toString().trim()).filter((c: string) => !!c))].sort();
          this.locations = codes.map((c: string) => ({ locareadidNo: 0, locname: c, locCode: c } as LocationName));
        }
        this.filteredData = this.applyStatus(rows);
        this.collectionSize = this.filteredData.length;
        this.loader.hide();
        this.refreshTable();
      },
      error: (err) => {
        if (requestId !== this.searchRequestId) {
          return;
        }

        console.error('Repair Bill Search Error', err);
        this.loader.hide();
        this.repairBillList = [];
        this.filteredData = [];
        this.pagedData = [];
        this.collectionSize = 0;
      }
    });
  }

  clearSearch(): void {
    clearTimeout(this.searchTimeout);
    const dateRange = getDefaultDateRange();
    this.repairbillsearchModel = {
      dealerCode: '', ...dateRange,
      serviceLocation: '', jobNo: null, billNo: null, chassisNo: ''
    };
    this.page = 1;
    this.search();
  }

  pageChange(page: number): void {
    this.page = page;
    this.refreshTable();
  }

  refreshTable(): void {
    const start = (this.page - 1) * this.pageSize;
    this.pagedData = this.filteredData.slice(start, start + this.pageSize);
  }

  onNavigate(): void {
    this.router.navigate(['/repair-bill']);
  }

  editRepairBill(item: any): void {

    this.router.navigate(['/repair-bill', item.id]);
  }
  deleteRepairbill(id: number) {
      console.log('Delete Id:', id);
       this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
  
      if (!this.isSuperAdmin) {
        this.dealerCode = this.storageService.getDealerCode();
       
      } else {
         this.dealerCode = null;
         this.role = this.storageService.getRole();
         console.log(this.isSuperAdmin);
        
      }
      //const dealerCode = this.storageService.getDealerCode();
      Swal.fire({
        title: 'Are you sure?',
        text: 'You will not be able to recover this RepairBill!',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Yes, delete it!',
        cancelButtonText: 'Cancel',
        width: '350px'
      }).then((result) => {
  
        if (result.isConfirmed) {
  
          this.repairBillService.deleteRepairbill(id,this.role).subscribe({
            next: (res: any) => {
  
              Swal.fire({
                icon: 'success',
                title: 'Deleted!',
                text: 'Repair Bill deleted successfully',
                width: '350px'
              });
  
              this.search();
  
            },
            error: (err) => {
              console.error(err);
  
              Swal.fire({
                icon: 'error',
                title: 'Error',
                text: err?.error || 'Delete failed',
                width: '300px'
              });
            }
          });
  
        }
      });
    }
  printInvoice(item: any): void {
    this.router.navigate(['/repair-bill-invoice', item.id]);
  }
}