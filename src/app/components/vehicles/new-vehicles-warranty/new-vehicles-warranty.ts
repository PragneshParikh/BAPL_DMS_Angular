import { SearchSelect } from '../../../shared/search-select/search-select';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { getDefaultDateRange } from '../../../shared/date-range';

interface NewVehicleWarrantyRow {
  id: number;
  dealerCode: string;
  dealerName: string;
  city: string;
  state: string;
  chassisNo: string;
  itemCode: string;
  displayName: string;
  modelName: string;
  customerName: string;
  customerMobileNo?: string;
  dateOfSale?: string;
  vehicleType: string;
  vehicleStandardWarrantyMonths?: number;
  vehicleStandardWarrantyOdo?: number;
  vehicleExtendedWarrantyName?: string;
  vehicleExtendedWarrantyMonths?: number;
  vehicleExtendedWarrantyOdo?: number;
  dateOfStandardWarrantyExpiry?: string;
  dateOfExtendedWarrantyExpiry?: string;
  lastOdoReadingDate?: string;
  odoReadingAsPerLastDate?: number;
  currentWarrantyStatusAsPerDate: string;
  currentWarrantyStatusAsPerOdo: string;
  finalWarrantyStatus: string;
}

interface WarrantyDealer {
  dealerCode: string;
  dealerName: string;
}

@Component({
  selector: 'app-new-vehicles-warranty',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbTooltipModule, SearchSelect],
  templateUrl: './new-vehicles-warranty.html',
  styleUrl: './new-vehicles-warranty.scss'
})
export class NewVehiclesWarrantyComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly apiUrl = `${environment.apiUrl}/new-vehicle-warranty`;

  rows: NewVehicleWarrantyRow[] = [];
  dealers: WarrantyDealer[] = [];
  dealerCode = '';
  fromDate = '';
  toDate = '';
  searchText = '';
  pageIndex = 1;
  pageSize = 25;
  totalRecords = 0;
  loading = false;
  importing = false;
  isAdmin = false;

  ngOnInit(): void {
    const role = (localStorage.getItem('role') || localStorage.getItem('Role') || '').toLowerCase();
    this.isAdmin = role.includes('admin');
    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;
    if (this.isAdmin) this.loadDealers();
    this.search();
  }

  search(resetPage = false): void {
    if (resetPage) this.pageIndex = 1;
    this.loading = true;
    this.http.get<{ data: NewVehicleWarrantyRow[]; totalRecords: number }>(
      `${this.apiUrl}/list`,
      { params: this.buildParams(true) }
    ).subscribe({
      next: response => {
        this.rows = response?.data ?? [];
        this.totalRecords = response?.totalRecords ?? 0;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: error => {
        this.loading = false;
        this.cdr.detectChanges();
        alert(error?.error?.message || 'Failed to load New Vehicles Warranty data.');
      }
    });
  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.dealerCode = '';
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;
    this.searchText = '';
    this.pageIndex = 1;
    this.search(true);
  }

  loadDealers(): void {
    this.http.get<any>(`${environment.apiUrl}/DealerMaster/getDealerDropdown`).subscribe({
      next: response => {
        const dealers = Array.isArray(response) ? response : (response?.data ?? response?.items ?? []);
        this.dealers = dealers
          .map(dealer => ({
            dealerCode: String(dealer.dealerCode ?? dealer.DealerCode ?? dealer.code ?? dealer.value ?? '').trim(),
            dealerName: String(dealer.dealerName ?? dealer.DealerName ?? dealer.name ?? dealer.text ?? dealer.label ?? '').trim()
          }))
          .filter(dealer => dealer.dealerCode)
          .sort((left, right) => left.dealerName.localeCompare(right.dealerName));
      },
      error: error => alert(error?.error?.message || 'Failed to load dealers.')
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);
    this.importing = true;
    let params = new HttpParams();
    if (this.dealerCode) params = params.set('dealerCode', this.dealerCode);
    this.http.post<{ message: string }>(
      `${this.apiUrl}/import`,
      formData,
      { params }
    ).subscribe({
      next: response => {
        this.importing = false;
        input.value = '';
        alert(response?.message || 'Warranty values imported successfully.');
        this.search(true);
      },
      error: error => {
        this.importing = false;
        input.value = '';
        alert(error?.error?.message || 'Excel import failed.');
      }
    });
  }

  exportExcel(): void {
    this.loading = true;
    this.http.get(`${this.apiUrl}/export`, {
      params: this.buildParams(false),
      responseType: 'blob'
    }).subscribe({
      next: blob => {
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `NewVehiclesWarranty_${this.localDateString()}.xlsx`;
        link.click();
        window.URL.revokeObjectURL(url);
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        alert(error?.error?.message || 'Failed to export Excel.');
      }
    });
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages) return;
    this.pageIndex = page;
    this.search();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
  }

  private buildParams(includePaging: boolean): HttpParams {
    let params = new HttpParams();
    if (includePaging) {
      params = params.set('pageIndex', this.pageIndex).set('pageSize', this.pageSize);
    }
    if (this.dealerCode) params = params.set('dealerCode', this.dealerCode);
    if (this.fromDate) params = params.set('fromDate', this.fromDate);
    if (this.toDate) params = params.set('toDate', this.toDate);
    if (this.searchText.trim()) params = params.set('search', this.searchText.trim());
    return params;
  }

  private localDateString(date = new Date()): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
