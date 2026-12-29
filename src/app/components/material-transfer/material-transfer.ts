// src\app\components\material-transfer\material-transfer.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MaterialTransferService } from '../../core/services/material-transfer';
import { StorageService } from '../../core/services/storage';
import { LocationMasterService } from '../../core/services/location-master-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter } from 'rxjs/operators';
import { readDashboardDrill, drillStatusLabel, drillDay } from '../../shared/dashboard-drill';
import { DashboardJobCardService } from '../../core/services/dashboard-jobcard.service';

@Component({
  selector: 'app-material-transfer',
  imports: [
    SharedModule,
    NgbTooltipModule,
    ReactiveFormsModule,
    FormsModule,
    CommonModule,
    NgbPaginationModule],
  templateUrl: './material-transfer.html',
  styleUrl: './material-transfer.scss',
})
export class MaterialTransfer implements OnInit, OnDestroy {
  public searchTerm: string = '';
  dataSource: any[] = [];
  private searchSubject = new Subject<string>();
  private searchSubscription?: Subscription;
  private routeRefreshSubscription?: Subscription;
  private skippedInitialNavigationEnd = false;

  readonly SUBMENU_ID = 29;
  canCreate = false;
  canDownload = false;

  sortColumn = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  // #region pagination variables
  page = 1;
  pageSize = 10;
  collectionSize = 0;

  dealerCode: string = '';
  isSuperAdmin: boolean = false;
  selectedLocation: string = '';
  fromDate: string = '';
  toDate: string = '';

  lstLocations: any[] = [];

  // 19.12.2026 opened from a dashboard count. "MT done, RB pending" = B2C job cards dated in the dashboard range
  // with a Material Transfer and no Repair Bill: the API gives their ids, this list shows only those.
  readonly drill = readDashboardDrill();
  pendingIds: Set<number> | null = null;
  private pendingRows: any[] = [];
  drillError = '';
  get drillLabel(): string { return drillStatusLabel(this.drill.status); }
  get drillRange(): string { return `${drillDay(this.drill.from)} – ${drillDay(this.drill.to)}`; }

  clearDrill(): void {
    this.pendingIds = null;
    this.pendingRows = [];
    this.page = 1;
    this.tryLoadMaterialTransfer();
  }

  constructor(
  private router: Router,
  private loader: LoaderService,
  private toast: ToastService,
  private materialTransfterService: MaterialTransferService,
  private storageService: StorageService,
  private locationMasterService: LocationMasterService,
  private menuAccess: MenuAccessService,
  private dashboardJobCards: DashboardJobCardService,
) {
  console.log('role:', JSON.stringify(this.storageService.getRole()));
  console.log('menuRights:', this.storageService.getMenuRights());
  this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
  this.canDownload = this.menuAccess.canView(this.SUBMENU_ID);
  console.log('canCreate:', this.canCreate, 'canDownload:', this.canDownload);
}

  ngOnInit(): void {
    const defaultRange = this.getDefaultDateRange();
    this.fromDate = this.drill.from ?? defaultRange.from;
    this.toDate = this.drill.to ?? defaultRange.to;

    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }

    this.searchSubscription = this.searchSubject.pipe(
      debounceTime(200),
      distinctUntilChanged()
    ).subscribe(() => {
      this.page = 1;
      this.tryLoadMaterialTransfer();
    });

    this.routeRefreshSubscription = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd)
    ).subscribe(event => {
      if (!this.skippedInitialNavigationEnd) {
        this.skippedInitialNavigationEnd = true;
        return;
      }

      const currentPath = event.urlAfterRedirects.split(/[?#]/, 1)[0];
      if (currentPath === '/material-transfer') {
        this.page = 1;
        this.tryLoadMaterialTransfer();
      }
    });

    this.loadWorkShopLocations();

    if (this.isSuperAdmin) this.selectedLocation = 'ALL';

    // 19.12.2026 from a dashboard: load straight away (Super Admin: all locations)
    if (this.drill.from || this.drill.status) {
      if (this.drill.status === 'mtPending' && this.drill.from && this.drill.to) {
        this.dashboardJobCards.b2cIds(this.drill.from, this.drill.to, 'mtPending').subscribe({
          next: r => { this.pendingIds = new Set((r?.ids ?? []).map(Number)); this.page = 1; this.tryLoadMaterialTransfer(); },
          error: e => { this.drillError = e?.error?.message || 'Could not apply the dashboard filter - showing all material transfers.'; this.tryLoadMaterialTransfer(); }
        });
      } else {
        this.tryLoadMaterialTransfer();
      }
    } else if (this.hasUsableSearchContext()) {
      this.tryLoadMaterialTransfer();
    }
  }

  ngOnDestroy(): void {
    this.searchSubscription?.unsubscribe();
    this.routeRefreshSubscription?.unsubscribe();
  }

  private getDefaultDateRange(): { from: string; to: string } {
    const today = new Date();
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    return {
      from: this.formatDateForInput(firstDayOfMonth),
      to: this.formatDateForInput(today)
    };
  }

  private formatDateForInput(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  onSearchChange() {
    this.searchSubject.next(this.searchTerm);
  }

  searchMaterialTransfers(): void {
    this.page = 1;
    this.tryLoadMaterialTransfer();
  }

  addMaterialTransfer() {
    this.router.navigate(['/material-transfer/add']);
  }

  onMaterialClick(row: any) {
    const materialId = row.id || 0;
    const value = Date.now() + '|' + materialId;
    const encMaterialId = btoa(value);
    this.router.navigate(['/material-transfer', encMaterialId]);
  }

  onPageChange(page: number) {
    // 19.12.2026 the list is paged by the API: load the chosen page (the dashboard MT-pending view is paged here)
    this.page = page;
    if (this.pendingIds) { this.showPendingPage(); return; }
    if (this.hasUsableSearchContext()) this.getMaterialTransfer(this.getSelectedDealerCode());
  }

  private showPendingPage(): void {
    const start = (this.page - 1) * this.pageSize;
    this.dataSource = this.pendingRows.slice(start, start + this.pageSize);
    this.collectionSize = this.pendingRows.length;
  }

  onSort(column: string) {
    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.dataSource.sort((a, b) => {
      let valueA = a[column] ?? '';
      let valueB = b[column] ?? '';

      const result = valueA > valueB ? 1 : valueA < valueB ? -1 : 0;
      return this.sortDirection === 'asc' ? result : -result;
    });
  }

  getMaterialTransfer(dealerCode: string) {
    this.loader.show();
    const pending = this.pendingIds;
    // MT-pending view: every transfer made since the dashboard's first day (a job card's MT is never older
    // than the job card), then only the dashboard's job cards; paged here
    this.materialTransfterService.getByDealer(
      this.searchTerm,
      dealerCode,
      pending ? 1 : this.page,
      pending ? 5000 : this.pageSize,
      pending ? this.drill.from : (this.fromDate || null),
      pending ? null : (this.toDate || null)
    ).subscribe({
      next: (res: any) => {
        this.loader.hide();
        if (pending) {
          this.pendingRows = (res?.data ?? []).filter((r: any) => pending.has(Number(r?.id)));
          this.showPendingPage();
          return;
        }
        this.dataSource = res.data;
        this.collectionSize = res.totalRecords;
      },
      error: (err: any) => {
        this.loader.hide()
        console.error(err);
        this.toast.show('Something went wrong.', { classname: 'bg-danger text-light', delay: 5000 });
      }
    })
  }

  downloadExcel() {
    this.loader.show();
    this.materialTransfterService.downloadExcel().subscribe({
      next: (data: Blob) => {

        const blob = new Blob([data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const url = window.URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = 'MaterialTransferList.xlsx';
        link.click();

        window.URL.revokeObjectURL(url);
        this.loader.hide();
        this.toast.show('File downloaded successfully', { classname: 'bg-success text-light', delay: 5000 });
      },
      error: (err: any) => {
        this.loader.hide();
        console.error('Failed to download material transfer Excel:', err);
        this.toast.show('Excel download failed. Please try again.', { classname: 'bg-danger text-light', delay: 5000 });
      }
    });
  }

  loadWorkShopLocations() {
    this.loader.show();
    this.locationMasterService.getLocationByDealerCodeAndAreaId(this.dealerCode, 2).subscribe({
      next: (res: any) => {
        const workingDealerCode = (this.dealerCode || '').trim().toLowerCase();
        const loginLocationCode = this.isSuperAdmin
          ? ''
          : this.storageService.getLoginLocationCode().trim().toLowerCase();
        this.lstLocations = (res?.data || res?.Data || res || [])
          .map((location: any) => ({
            ...location,
            loccode: location.loccode ?? location.Loccode ?? location.locCode ?? location.LocationCode,
            locname: location.locname ?? location.Locname ?? location.locationName ?? location.LocationName,
            dealerCode: location.dealerCode ?? location.DealerCode ?? location.dealercode ?? location.Dealercode
          }))
          .filter((location: any) => {
            const locationCode = String(location.loccode || '').trim();
            const locationDealerCode = String(location.dealerCode || '').trim().toLowerCase();
            return Number(location.locareaidno ?? location.Locareaidno ?? 2) === 2 &&
              /W\d*$/i.test(locationCode) &&
              (this.isSuperAdmin || !workingDealerCode || locationDealerCode === workingDealerCode) &&
              (!loginLocationCode || locationCode.toLowerCase() === loginLocationCode);
          });

        this.loader.hide();
        if (!this.hasUsableSearchContext() && this.lstLocations.length > 0) {
          const defaultLocation = this.lstLocations.find(location =>
            String(location.loccode).trim().toLowerCase() === loginLocationCode
          ) ?? this.lstLocations[0];
          this.selectedLocation = defaultLocation.loccode;
          this.page = 1;
          this.getMaterialTransfer(defaultLocation.dealerCode);
        }
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    })
  }

onChangeLocation(event: any) {
  const locCode = (event.target as HTMLSelectElement).value;

  if (locCode === 'ALL') {
    this.page = 1;
    this.getMaterialTransfer('');
    return;
  }

  const match = this.lstLocations.find(x => x.loccode === locCode);
  if (!match) {
    return; // "-- Select --" placeholder chosen
  }

  this.page = 1;
  this.getMaterialTransfer(match.dealerCode);
}


  deleteMaterialTransfer(row: any) {
    if (!row?.id) {
      return;
    }

    const isBilled = row.jobCardStatus === 'Closed';

    if (isBilled && !this.isSuperAdmin) {
      this.toast.show('This job card is already billed and cannot be deleted.', { classname: 'bg-warning text-dark', delay: 5000 });
      return;
    }

    const confirmMessage = isBilled
      ? `Job No ${row.jobNo} is already billed. As Super Admin you can still delete its material transfer — stock will be returned to inventory, its repair bill will be removed and the job card goes back to Open. Continue?`
      : `Delete all materials issued for Job No ${row.jobNo}? Stock will be returned to inventory and the job card goes back to Open. This cannot be undone.`;

    if (!confirm(confirmMessage)) {
      return;
    }

    this.loader.show();
    this.materialTransfterService.deleteByJobId(row.id).subscribe({
    next: (result: any) => {
        this.loader.hide();
        this.toast.show('Material transfer deleted successfully.', { classname: 'bg-success text-light', delay: 5000 });
        console.log('Stock reversed:', result?.reversedItems);
        this.getMaterialTransfer(this.getSelectedDealerCode());
      },
      error: (err: any) => {
        this.loader.hide();
        console.error(err);
        const message = err?.error?.message || 'Something went wrong while deleting.';
        this.toast.show(message, { classname: 'bg-danger text-light', delay: 5000 });
      }
    });
  }

  onDateRangeChange() {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.toast.show('From date cannot be after To date.', { classname: 'bg-warning text-dark', delay: 4000 });
      return;
    }
    this.pendingIds = null;   // own dates chosen: leave the dashboard view

    this.page = 1;
    this.tryLoadMaterialTransfer();
  }

  resetFilters(): void {
    const defaultRange = this.getDefaultDateRange();
    this.searchSubscription?.unsubscribe();
    this.searchTerm = '';
    this.fromDate = defaultRange.from;
    this.toDate = defaultRange.to;
    this.selectedLocation = this.isSuperAdmin ? 'ALL' : '';
    this.pendingIds = null;
    this.pendingRows = [];
    this.page = 1;
    this.tryLoadMaterialTransfer();
  }

  private getSelectedDealerCode(): string {
    if (this.selectedLocation === 'ALL') {
      return ''; // combined with hasUsableSearchContext(), this only reaches the API for Super Admin
    }

    const loc = this.lstLocations.find(x => x.loccode === this.selectedLocation);
    return loc ? loc.dealerCode : (this.dealerCode || '');
  }

  private hasUsableSearchContext(): boolean {
    if (this.selectedLocation === 'ALL') {
      return this.isSuperAdmin;
    }
    return !!this.getSelectedDealerCode();
  }

  private tryLoadMaterialTransfer(): void {
    if (!this.hasUsableSearchContext()) {
      this.toast.show('Please select a location before searching.', { classname: 'bg-warning text-dark', delay: 4000 });
      return;
    }

    this.getMaterialTransfer(this.getSelectedDealerCode());
  }
}