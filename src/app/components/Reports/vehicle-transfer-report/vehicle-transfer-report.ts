import { SearchSelect } from '../../../shared/search-select/search-select';
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import { DealerService } from '../../../core/services/dealer-service';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { StorageService } from '../../../core/services/storage';
import { VehicleStockTransferService } from '../../../core/services/vehicle-stock-transfer-service';
import { ToastService } from '../../../shared/toaster/toast-service';
import { getDefaultDateRange } from '../../../shared/date-range';
import {
  VehicleStockTransferDetail,
  VehicleStockTransferFilter,
  VehicleStockTransferListItem
} from '../../../ViewModels/VehicleStockTransferViewModel';

interface DealerOption {
  dealerCode: string;
  dealerName: string;
}

interface LocationOption {
  locCode: string;
  locName: string;
}

type VehicleTransferReportRow = VehicleStockTransferListItem & VehicleStockTransferDetail;

@Component({
  selector: 'app-vehicle-transfer-report',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule, SearchSelect],
  templateUrl: './vehicle-transfer-report.html'
})
export class VehicleTransferReportComponent implements OnInit {
  readonly SUBMENU_ID = 57;
  canDownload = false;
  isAdmin = false;
  isLoading = false;
  isExporting = false;
  page = 1;
  pageSize = 25;

  dealers: DealerOption[] = [];
  locations: LocationOption[] = [];
  rows: VehicleTransferReportRow[] = [];
  filter: VehicleStockTransferFilter = {
    fromDate: '',
    toDate: '',
    dealerCode: '',
    issuingLocation: '',
    receivingLocation: '',
    search: ''
  };

  private loadSequence = 0;

  constructor(
    private transferService: VehicleStockTransferService,
    private dealerService: DealerService,
    private locationService: LocationMasterService,
    private storage: StorageService,
    private menuAccess: MenuAccessService,
    private toaster: ToastService
  ) {}

  ngOnInit(): void {
    const role = (this.storage.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);

    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      dealerCode: this.isAdmin ? '' : this.storage.getDealerCode(),
      issuingLocation: '',
      receivingLocation: '',
      search: ''
    };

    if (this.isAdmin) this.loadDealers();
    this.loadLocations();
    this.loadReport();
  }

  get pagedRows(): VehicleTransferReportRow[] {
    const start = (this.page - 1) * this.pageSize;
    return this.rows.slice(start, start + this.pageSize);
  }

  onDealerChange(): void {
    this.filter.issuingLocation = '';
    this.filter.receivingLocation = '';
    this.page = 1;
    this.loadLocations();
    this.loadReport();
  }

  onSearch(): void {
    this.page = 1;
    this.loadReport();
  }

  onReset(): void {
    const dateRange = getDefaultDateRange();
    this.filter = {
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      dealerCode: this.isAdmin ? '' : this.storage.getDealerCode(),
      issuingLocation: '',
      receivingLocation: '',
      search: ''
    };
    this.page = 1;
    this.loadLocations();
    this.loadReport();
  }

  loadReport(): void {
    this.isLoading = true;
    const requestId = ++this.loadSequence;
    this.transferService.getVehicleStockTransferList(this.filter).subscribe({
      next: (transfers: VehicleStockTransferListItem[]) => {
        if (requestId !== this.loadSequence) return;
        this.rows = (transfers || []).flatMap(transfer =>
          (transfer.vehicleStockTransferDetailsViewModel || []).map((detail: VehicleStockTransferDetail) => ({
            ...transfer,
            ...detail
          }))
        );
        this.isLoading = false;
      },
      error: error => {
        if (requestId !== this.loadSequence) return;
        console.error('Unable to load vehicle transfer report.', error);
        this.rows = [];
        this.isLoading = false;
        this.toaster.show('Unable to load vehicle transfer report.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  downloadExcel(): void {
    this.isExporting = true;
    this.transferService.downloadExcel(
      this.filter.fromDate || undefined,
      this.filter.toDate || undefined,
      this.filter.issuingLocation,
      this.filter.receivingLocation,
      this.filter.search,
      this.filter.dealerCode
    ).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'VehicleTransferReport.xlsx';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        this.isExporting = false;
      },
      error: error => {
        console.error('Vehicle transfer report export failed.', error);
        this.isExporting = false;
        this.toaster.show('Unable to download vehicle transfer report.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private loadDealers(): void {
    this.dealerService.getDealerDropdown(null).subscribe({
      next: (response: any) => {
        const dealers = Array.isArray(response) ? response : (response?.data ?? []);
        this.dealers = dealers.map((dealer: any) => ({
          dealerCode: dealer.dealerCode ?? dealer.Dealercode ?? dealer.dealercode ?? '',
          dealerName: dealer.dealerName ?? dealer.compname ?? dealer.Compname ?? ''
        })).filter((dealer: DealerOption) => dealer.dealerCode);
      },
      error: error => {
        console.error('Unable to load dealers for vehicle transfer report.', error);
        this.toaster.show('Unable to load dealers.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private loadLocations(): void {
    const dealerCode = this.filter.dealerCode || this.storage.getDealerCode();
    const locationRequest = this.isAdmin && !dealerCode
      ? this.locationService.getAllLocationMaster()
      : this.locationService.getLocationList(dealerCode || '');

    locationRequest.subscribe({
      next: (response: any) => {
        const locations = Array.isArray(response) ? response : (response?.data ?? []);
        this.locations = locations
          .filter((location: any) =>
            Number(location.locareadidNo ?? location.locAreaIdNo ?? location.locareaidno) === 1
          )
          .map((location: any) => ({
            locCode: location.locCode ?? location.loccode ?? location.Loccode ?? '',
            locName: location.locName ?? location.locname ?? location.Locname ?? ''
          }))
          .filter((location: LocationOption) => location.locCode);
      },
      error: error => {
        console.error('Unable to load locations for vehicle transfer report.', error);
        this.locations = [];
        this.toaster.show('Unable to load locations.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private toDateInput(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
