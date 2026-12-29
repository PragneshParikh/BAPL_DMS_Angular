// src\app\components\vehicle-stock-transfer\vehicle-stock-transfer-list\vehicle-stock-transfer-list.ts
import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { VehicleStockTransferService } from '../../../core/services/vehicle-stock-transfer-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { StorageService } from '../../../core/services/storage';
import { Router } from '@angular/router';
import { FlatpickrModule } from 'angularx-flatpickr';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { filterRows } from '../../../shared/search/table-search';
import { getDefaultDateRange } from '../../../shared/date-range';
@Component({
  selector: 'app-vehicle-stock-transfer-list',
  imports: [CommonModule, FormsModule, NgbPaginationModule, FlatpickrModule, NgbTooltipModule],
  templateUrl: './vehicle-stock-transfer-list.html',
  styleUrl: './vehicle-stock-transfer-list.scss',
})
export class VehicleStockTransferList implements OnInit {
  readonly SUBMENU_ID = 57;
  canCreate = false;
  canDownload = false;
  transferList: any[] = [];
  filteredTransfers: any[] = [];
  paginatedTransfers: any[] = [];
  locationList: any[] = [];
  searchTerm = '';
  page = 1;
  pageSize = 10;
  filter = {
    fromDate: '',
    toDate: '',
    receivingLocation: '',
    issuingLocation: '',
    dealerCode: ''
  };
  selectedTransfer: any;
  expandedTransfer: any;
  isSuperAdmin: boolean;

  constructor(
    private vehicleStockTransferService: VehicleStockTransferService,
    private locationMasterService: LocationMasterService,
    private storageService: StorageService,
    private router: Router,
    private loader: LoaderService,
    private toaster:ToastService,
    private menuAccess: MenuAccessService
  ) { 
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  ngOnInit(): void {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    Object.assign(this.filter, getDefaultDateRange());
    if (!this.isSuperAdmin) {
      this.filter.dealerCode = this.storageService.getDealerCode();
    }
    this.getLocations();
    this.loadTransfers();
  }

  getLocations() {
let dealerCode = '';
    if (!this.isSuperAdmin) {
      dealerCode = this.storageService.getDealerCode();
    } else {
      dealerCode = this.filter.dealerCode || '';
    }

    this.locationMasterService.getLocationList(dealerCode)
      .subscribe({
        next: (data) => {
          this.locationList = (data || []).filter((location: any) =>
            Number(location.locareadidNo ?? location.locAreaIdNo ?? location.locareaidno) === 1
          );
        }
      });
  }

  loadTransfers() {
    this.loader.show();
    this.vehicleStockTransferService.getVehicleStockTransferList(this.filter)
      .subscribe({
        next: (data) => {
          this.transferList = data;
          this.filteredTransfers = data;
          this.updatePagination();
          this.loader.hide();
        },
        error: (err) => {
          this.loader.hide();
          console.error('Error fetching transfer list', err);
          this.toaster.show('Error fetching list',{
            classname:'bg-danger text-white',
            delay:5000
          });
        },
        complete: () => {
        }
      });
  }

  onSearch() {

    this.loadTransfers();
    this.page = 1;
    this.updatePagination();
  }

  resetFilters(): void {
    this.filter = {
      ...getDefaultDateRange(),
      receivingLocation: '',
      issuingLocation: '',
      dealerCode: this.isSuperAdmin ? '' : this.storageService.getDealerCode()
    };
    this.searchTerm = '';
    this.page = 1;
    this.getLocations();
    this.loadTransfers();
  }

  onSearchChange() {
    this.filteredTransfers = filterRows(this.transferList, this.searchTerm, [
      'transferNo', 'transferDate', 'issuingLocationName', 'issuingStaffName', 'receivingLocationName',
      'receivingStaffName', 'remarks', 'transferTotal',
      'vehicleStockTransferDetailsViewModel.chassisNo', 'vehicleStockTransferDetailsViewModel.modelName'
    ]);
    this.page = 1;
    this.updatePagination();
  }

  onPageChange(page: number) {
    this.page = page;
    this.updatePagination();
  }

  updatePagination() {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedTransfers = this.filteredTransfers.slice(start, end);
  }

  navigateToAddTransfer() {
    this.router.navigate(['/add-vehicle-stock-transfer']);
  }

  editTransfer(item: any) {
    this.router.navigate(['/vehicle-stock-transfer/edit', item.id]);
  }

  downloadExcel() {
    this.loader.show();
    this.vehicleStockTransferService.downloadExcel(
      this.filter.fromDate || undefined,
      this.filter.toDate || undefined,
      this.filter.issuingLocation,
      this.filter.receivingLocation,
      this.searchTerm,
      this.filter.dealerCode
    )
      .subscribe({
        next: (blob: Blob) => {
          const url = window.URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = 'TransferStock.xlsx';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);
          this.loader.hide();
        },
        error: (err) => {
          this.loader.hide();
          console.error('Excel download failed', err);
          alert('Failed to download Excel');
        }
      });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    this.expandedTransfer = null;
  }

  toggleChassis(item: any, event: Event) {
    event.stopPropagation();

    this.expandedTransfer = this.expandedTransfer === item ? null : item;
  }
  closePopup() {
    this.expandedTransfer = null;
  }
}


