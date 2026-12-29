import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { ReportService } from '../../../core/services/report.service';
import { getDefaultDateRange } from '../../../shared/date-range';



@Component({
  selector: 'app-stock-bill-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './stock-bill-list.html',
  styleUrl: './stock-bill-list.scss'
})
export class StockBillListComponent implements OnInit {

  fromDate = '';
  toDate = '';
  dealerCode = '';
  isAdmin = false;

  locationList: any[] = [];
  selectedLocation = '';


  stockBillList: any[] = [];

  constructor(
    private router: Router,
    private storageService: StorageService,
    private locationMasterService: LocationMasterService,
    private loader: LoaderService,
    private toast: ToastService,
    private reportService: ReportService
  ) { }

  ngOnInit(): void {
    const role = this.storageService
      .getRole()
      .trim()
      .toLowerCase()
      .replace(/[\s_-]/g, '');
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.dealerCode = this.storageService.getDealerCode();

    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;

    this.loadLocations();

  }

  loadLocations(): void {
    this.loader.show();

    const allowedDealerCodes = this.dealerCode
      .split(',')
      .map(code => code.trim().toLowerCase())
      .filter(Boolean);
    const locationRequest = !this.isAdmin && allowedDealerCodes.length === 1
      ? this.locationMasterService.getLocationByDealerCode(this.dealerCode.trim())
      : this.locationMasterService.getAllLocationMaster();

    locationRequest.subscribe({
      next: (res: any) => {
        this.loader.hide();

        const responseLocations = Array.isArray(res)
          ? res
          : res?.data ?? res?.Data;
        if (!Array.isArray(responseLocations)) {
          console.error('Unexpected location response.', res);
          this.toast.show('Unable to read the location list.', {
            classname: 'bg-danger text-light',
            delay: 5000
          });
          return;
        }

        const loginLocationCode = this.storageService.getLoginLocationCode().trim().toLowerCase();
        const mustFilterDealerCodes = !this.isAdmin && allowedDealerCodes.length > 1;

        this.locationList = (responseLocations || [])
          .map((location: any) => ({
            ...location,
            loccode: location.loccode ?? location.Loccode ?? location.locCode ?? location.LocationCode,
            locname: location.locname ?? location.Locname ?? location.locationName ?? location.LocationName,
            dealerCode: location.dealerCode ?? location.DealerCode ?? location.dealercode ?? location.Dealercode,
            locareaidno: location.locareaidno ?? location.Locareaidno ?? location.locAreaIdNo
          }))
          .filter((location: any) => {
            const locationCode = String(location.loccode || '').trim();
            const locationDealerCode = String(location.dealerCode || '').trim().toLowerCase();
            const dealerMatches = this.isAdmin || !allowedDealerCodes.length ||
              (locationDealerCode
                ? allowedDealerCodes.includes(locationDealerCode)
                : !mustFilterDealerCodes);

            return Number(location.locareaidno) === 2 &&
              /W\d*$/i.test(locationCode) &&
              dealerMatches &&
            (this.isAdmin || !loginLocationCode || locationCode.toLowerCase() === loginLocationCode);
          });

        const defaultLocation = this.locationList.find(location =>
          String(location.loccode).trim().toLowerCase() === loginLocationCode
        ) ?? (!this.isAdmin || this.locationList.length === 1 ? this.locationList[0] : null);

        if (defaultLocation) {
          this.selectedLocation = defaultLocation.loccode;
          this.search();
        }

      },
      error: (err: any) => {

        this.loader.hide();

        console.error(err);

        this.toast.show(
          'Unable to load locations.',
          {
            classname: 'bg-danger text-light',
            delay: 5000
          }
        );

      }
    });

  }


  search(): void {

    this.reportService
      .getStockAdjustmentList(
        this.fromDate,
        this.toDate,
        this.selectedLocation
      )
      .subscribe({
        next: (res: any) => {

          this.stockBillList = res ?? [];
          this.currentPage = 1;

        },
        error: (err: any) => {

          console.error(err);
          this.stockBillList = [];

        }
      });

  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;
    this.selectedLocation = '';
    this.currentPage = 1;
    this.search();
  }

  exportExcel(): void {

    this.reportService
      .exportStockAdjustmentExcel(
        this.fromDate,
        this.toDate,
        this.selectedLocation
      )
      .subscribe({

        next: (blob: Blob) => {

          const url =
            window.URL.createObjectURL(blob);

          const a =
            document.createElement('a');

          a.href = url;

          a.download =
            'StockAdjustmentList.xlsx';

          a.click();

          window.URL.revokeObjectURL(url);
        },

        error: (err: any) => {

          console.error(err);

          this.toast.show(
            'Unable to export excel.',
            {
              classname: 'bg-danger text-light',
              delay: 5000
            }
          );
        }

      });
  }


  editItem(item: any): void {

    this.router.navigate(
      ['/stock-adjustment'],
      {
        queryParams: {
          id: item.id
        }
      }
    );

  }

  goToMainPage(): void {
    this.router.navigate(['/stock-adjustment']);
  }



  deleteItem(item: any): void {

    if (!confirm('Are you sure you want to delete this record?')) {
      return;
    }

    this.reportService
      .deleteStockAdjustment(item.id)
      .subscribe({

        next: () => {

          this.stockBillList =
            this.stockBillList.filter(
              x => x.id !== item.id
            );

          this.toast.show(
            'Record Deleted Successfully',
            {
              classname: 'bg-success text-light',
              delay: 3000
            }
          );

        },

        error: (err: any) => {

          console.error(err);

          this.toast.show(
            'Unable to delete record.',
            {
              classname: 'bg-danger text-light',
              delay: 5000
            }
          );

        }

      });

  }

  currentPage = 1;
  pageSize = 10;

  get totalPages(): number {
    return Math.ceil(this.stockBillList.length / this.pageSize) || 1;
  }

  get paginatedStockBillList(): any[] {
    const start = (this.currentPage - 1) * this.pageSize;
    return this.stockBillList.slice(start, start + this.pageSize);
  }

  goToFirstPage(): void {
    this.currentPage = 1;
  }

  goToPreviousPage(): void {
    if (this.currentPage > 1) {
      this.currentPage--;
    }
  }

  goToNextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.currentPage++;
    }
  }

  goToLastPage(): void {
    this.currentPage = this.totalPages;
  }

}