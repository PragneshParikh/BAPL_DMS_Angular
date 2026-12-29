// src\app\components\receipt-entry\receipt-entry.ts
import { Component, OnInit } from '@angular/core';
import { ReceiptEntryService } from '../../core/services/receipt-entry-service';
import { LoaderService } from '../../core/services/loader';
import { NgbHighlight, NgbModal, NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { LocationName, ReceiptEntryModel, ReceiptFilter } from '../../ViewModels/ReceiptEntryModel';
import { FlatpickrModule, FlatpickrDefaults } from 'angularx-flatpickr';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StorageService } from '../../core/services/storage';
import { Router, RouterOutlet } from '@angular/router';
import { ToastService } from '../../shared/toaster/toast-service';
import { debounceTime, Subject, switchMap } from 'rxjs';
import { LocationMasterService } from '../../core/services/location-master-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { filterRows } from '../../shared/search/table-search';
import { readDashboardDrill } from '../../shared/dashboard-drill';
import { getDefaultDateRange } from '../../shared/date-range';
@Component({
  selector: 'app-receipt-entry',
  templateUrl: './receipt-entry.html',
  styleUrl: './receipt-entry.scss',
  imports: [CommonModule,
    FormsModule,
    NgbHighlight,
    NgbPaginationModule,
    FlatpickrModule,
    RouterOutlet,
    NgbTooltipModule
  ],
  providers: [FlatpickrDefaults, FlatpickrModule],
})
export class ReceiptEntry implements OnInit {
  readonly SUBMENU_ID = 19;
  canCreate = false;
  canDownload = false;

  receiptEntries: ReceiptEntryModel[] = [];
  filteredReceipts: ReceiptEntryModel[] = [];
  paginatedReceipts: ReceiptEntryModel[] = [];

  selectedReceipt: ReceiptEntryModel | null = null;

  searchTerm: string = '';

  page: number = 1;
  pageSize: number = 10;
  filter: ReceiptFilter = {};

  sortColumn: keyof ReceiptEntryModel = 'receiptNo';
  sortDirection: 'asc' | 'desc' = 'asc';
  locations: LocationName[] = [];
  selectedLocation: string = '';


  searchSubject = new Subject<string>();
  isSuperAdmin: boolean;
  constructor(
    private receiptEntryService: ReceiptEntryService,
    private locationService: LocationMasterService,
    private loader: LoaderService,
    private toaster: ToastService,
    private storageService: StorageService,
    private modalService: NgbModal,
    private router: Router,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  /** 19.12.2026 dashboard drill-down (dates) */
  private readonly drill = readDashboardDrill();

  ngOnInit(): void {
    this.isSuperAdmin=this.storageService.getRole().toLowerCase() === 'superadmin';
    if(!this.isSuperAdmin)
      {
        this.filter.dealerCode = this.storageService.getDealerCode();

    }
    // this.loadReceiptEntries();
    // 19.12.2026 opened from a dashboard: use its dates
    const drill = this.drill;
    const dateRange = getDefaultDateRange();
    this.filter.fromDate = drill.from ?? dateRange.fromDate;
    this.filter.toDate = drill.to ?? dateRange.toDate;
    this.setupSearch();
    this.fetchLocations();
      this.searchSubject.next(''); // initial load

  }
  fetchLocations(): void {
    const dealerCode = this.storageService.getDealerCode();

    this.locationService.getLocationList(dealerCode).subscribe({
      next: (data: LocationName[]) => {
        this.locations = (data || []).filter(location => Number(location.locareadidNo) === 1);
      },
      error: (err) => {
        console.error('Error fetching locations', err);
      }
    });
  }

  onSearch(): void {
    this.page = 1;
    this.loadReceiptEntries();
  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      ...(this.isSuperAdmin ? {} : { dealerCode: this.storageService.getDealerCode() })
    };
    this.searchTerm = '';
    this.selectedLocation = '';
    this.page = 1;
    this.onSearch();
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  onLocationChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedLocation = target.value;

  }

  refreshPage(): void {

    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.paginatedReceipts = this.filteredReceipts.slice(start, end);

  }

    loadReceiptEntries(): void {
      
      this.loader.show();
      if(!this.isSuperAdmin)
      {
          this.filter.dealerCode =this.storageService.getDealerCode();
      }
    const cleanFilter = this.cleanFilter(this.filter);

    // if (cleanFilter.fromDate) {
    //   cleanFilter.fromDate = this.formatDate(cleanFilter.fromDate);
    // }
    // if (cleanFilter.toDate) {
    //   cleanFilter.toDate = this.formatDate(cleanFilter.toDate);
    // }

    this.receiptEntryService.getReceiptEntryList(cleanFilter)
      .subscribe({
        next: (data) => {
          this.receiptEntries = data ?? [];
          this.filteredReceipts = [...this.receiptEntries];
          this.updatePagination();
          this.loader.hide();
        },
        error: (err) => {
          this.loader.hide();
           this.toaster.show('Failed to fetch receipt entries!', {
            classname: 'bg-warning text-white',
            delay: 5000
          });
        }
      });
  }

  private cleanFilter(filter: ReceiptFilter): ReceiptFilter {
    const cleaned: any = {};

    Object.keys(filter).forEach(key => {
      const value = filter[key as keyof ReceiptFilter];
      if (value !== null && value !== undefined && value !== '') {
        cleaned[key] = value;
      }
    });

    return cleaned;
  }


  applyFilter(): void {
    const term = this.searchTerm.toLowerCase();

    this.filteredReceipts = this.receiptEntries.filter(item =>
      item.receiptNo.toLowerCase().includes(term) ||
      (item.partyName?.toLowerCase().includes(term) ?? false) ||
      item.productCode.toLowerCase().includes(term)
    );

    this.page = 1;
    this.updatePagination();
  }

  onSort(column: keyof ReceiptEntryModel): void {

    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.filteredReceipts.sort((a, b) => {
      const valA = a[column] ?? '';
      const valB = b[column] ?? '';

      if (valA < valB) return this.sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return this.sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    this.updatePagination();
  }

  // Pagination
  updatePagination(): void {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.paginatedReceipts = this.filteredReceipts.slice(start, end);
  }

  onPageChange(page: number): void {
    this.page = page;
    this.updatePagination();
  }

  //  Modal Open
  openEditModal(content: unknown, item: ReceiptEntryModel): void {
    this.selectedReceipt = { ...item }; // clone safely
    this.modalService.open(content, { size: 'lg' });
  }

  // Save
  saveReceipt(modal: { close: () => void }): void {
    if (!this.selectedReceipt) return;



    modal.close();
  }

  //call add-receipt entry
  navigateToAddReceiptEntry(item?: any) {
  if (item && item.id) {
    // EDIT
    this.router.navigate(['/receipt-entry/edit', item.id]);
  } else {
    // ADD
    this.router.navigate(['/receipt-entry/add']);
  }
}

downloadReceiptExcel(): void {
  this.loader.show();

  this.receiptEntryService.downloadReceiptExcel().subscribe({
    next: (data: Blob) => {

      const blob = new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'ReceiptList.xlsx';
      link.click();

      window.URL.revokeObjectURL(url);

      //  Success toaster
      this.toaster.show('Excel downloaded successfully!', {
        classname: 'bg-success text-white',
        delay: 3000
      });

      this.loader.hide();
    },

    error: (err) => {
      console.error('Download error:', err);

      // Error toaster
      this.toaster.show('Failed to download Excel!', {
        classname: 'bg-danger text-white',
        delay: 5000
      });

      this.loader.hide();
    }
  });
}

 setupSearch() {

  this.searchSubject.pipe(
    debounceTime(300),
    switchMap(search => {

      this.loader.show();

      let dealerCode = '';

      if (!this.isSuperAdmin) {
        dealerCode = this.storageService.getDealerCode();
      }

      return this.receiptEntryService.getReceiptList(
        search || '',
        this.filter.fromDate,
        this.filter.toDate,
        dealerCode
      );
    })
  ).subscribe({
    next: (data) => {

      this.receiptEntries = data || [];
      this.filteredReceipts = [...this.receiptEntries];

      this.page = 1;
      this.updatePagination();

      this.loader.hide();
    },

    error: (err) => {

      this.loader.hide();
      console.error('Error fetching receipts', err);
    }
  });
}

 
  onSearchChange() {
    this.filteredReceipts = filterRows(this.receiptEntries, this.searchTerm, [
      'receiptNo', 'receiptDate', 'partyName', 'mobileNo', 'email', 'location', 'productName', 'saleType',
      'financier', 'salesExecutive', 'bookingId', 'refNo', 'narration', 'totalAmount'
    ]);
    this.page = 1;
    this.updatePagination();
  }

}