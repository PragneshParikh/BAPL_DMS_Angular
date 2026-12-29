// src\app\components\counter-bill\counter-bill.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { CounterBillService } from '../../core/services/counter-bill-service';
import { StorageService } from '../../core/services/storage';
import { DealerService } from '../../core/services/dealer-service';
import { LoaderService } from '../../core/services/loader';
import { filterRows } from '../../shared/search/table-search';
import { PageRouteReuseStrategy } from '../../core/services/page-route-reuse-strategy';
import { readDashboardDrill } from '../../shared/dashboard-drill';
import { SearchSelect } from '../../shared/search-select/search-select';
import { getDefaultDateRange } from '../../shared/date-range';

@Component({
  selector: 'app-counter-bill',
  imports: [CommonModule, FormsModule, NgbModule, SearchSelect],
  templateUrl: './counter-bill.html',
  styleUrl: './counter-bill.scss',
})


export class CounterBill implements OnInit {

  filter = {
    fromDate: '',
    toDate: ''
  };

  /** 24.12.2026 opened from a dashboard: use its dates */
  private readonly drill = readDashboardDrill();

  searchTerm: string = '';

  page: number = 1;
  pageSize: number = 10;

  counterBills: any[] = [];
  filteredCounterBills: any[] = [];
  paginatedCounterBills: any[] = [];
  isSuperAdmin: boolean;
  dealerCode: string;
  dealers: any[] = [];
  selectedDealer: string = '';

  constructor(private router: Router, private counterBillService: CounterBillService, private loader: LoaderService,
    private storageService: StorageService, private dealerService: DealerService,
    private routeReuseStrategy: PageRouteReuseStrategy) { }
  ngOnInit(): void {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    // 24.12.2026 opened from a dashboard: its dates; otherwise the shared default range
    const def = getDefaultDateRange();
    this.filter = {
      fromDate: this.drill.from ?? def.fromDate,
      toDate: this.drill.to ?? def.toDate
    };
    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }
    else {
      this.getDealerList();
    }
    this.loadData();
  }



  getDealerList() {
    this.dealerService.getDealerDropdown(null).subscribe((res) => {
      this.dealers = res.data;
    });
  }

  onDealerSelect(dealerCode: string | null): void {
    this.selectedDealer = dealerCode ?? '';
    this.page = 1;
    this.loadData();
  }

  onSearch(): void {
    this.loadData();
    this.page = 1;
    this.updatePagination();
  }

  resetFilters(): void {
    this.filter = getDefaultDateRange();
    if (this.isSuperAdmin) {
      this.selectedDealer = '';
    }
    this.searchTerm = '';
    this.page = 1;
    this.onSearch();
  }

  onSearchChange(): void {
    this.filteredCounterBills = filterRows(this.counterBills, this.searchTerm, [
      'header.billNo', 'header.billDate', 'header.billType', 'header.partyName', 'header.mobileNo',
      'header.dealerCode', 'header.dealerName', 'header.locName', 'header.locCode', 'header.billAmount'
    ]);
    this.page = 1;
    this.updatePagination();
  }
  onSort(column: string): void {
  }

  onPageChange(pageNo: number): void {
    this.page = pageNo;
    this.updatePagination();
  }

  updatePagination(): void {
    const startIndex = (this.page - 1) * this.pageSize;
    const endIndex = startIndex + this.pageSize;

    this.paginatedCounterBills =
      this.filteredCounterBills.slice(startIndex, endIndex);
  }

  addCounterBill(): void {
    this.routeReuseStrategy.discardStoredRoute('/add-counter-bill');
    this.router.navigate(['/add-counter-bill']);
  }

    // editCounterBill(item: any): void {
  //   this.router.navigate([
  //     '/counter-bill/edit',
  //     item.header.id
  //   ]);
  // }

  editCounterBill(item: any): void {
    this.router.navigate(
      ['/counter-bill/edit'],
      {
        state: {
          counterBillId: item.header.id
        }
      }
    );
  }

  /** 29.12.2026 Print from the list (same print page as the Counter Bill form) */
  printCounterBill(item: any): void {
    const id = item?.header?.id;
    if (id) this.router.navigate(['/print-counter-bill', id]);
  }

  loadData(): void {
    this.loader.show();
    const fromDate = this.filter.fromDate ? new Date(`${this.filter.fromDate}T00:00:00`) : undefined;
    const toDate = this.filter.toDate ? new Date(`${this.filter.toDate}T00:00:00`) : undefined;

    this.counterBillService.getAllCounterBills(this.dealerCode, fromDate, toDate, this.searchTerm, this.selectedDealer)
      .subscribe({
        next: (res) => {
          this.loader.hide();

          this.counterBills = res;
          this.filteredCounterBills = [...res];
          this.updatePagination();
        },
        error: (err) => {
          this.loader.hide();
          console.error(err);
        }
      });
  }

  downloadExcel(): void {
    this.loader.show();
    let dealerCode = '';
    const isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    if (!isSuperAdmin) {
      dealerCode = this.storageService.getDealerCode();
    }
    this.counterBillService.downloadCounterBillExcel(dealerCode, this.filter.fromDate, this.filter.toDate
    )
      .subscribe({
        next: (response: Blob) => {
          this.loader.hide();
          const blob = new Blob(
            [response],
            {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            }
          );

          const url = window.URL.createObjectURL(blob);

          const link = document.createElement('a');
          link.href = url;
          link.download = 'CounterBillReport.xlsx';

          document.body.appendChild(link);
          link.click();

          document.body.removeChild(link);
          window.URL.revokeObjectURL(url);
        },
        error: (err) => {
          this.loader.hide();
          console.error(err);
        }
      });
  }
}

