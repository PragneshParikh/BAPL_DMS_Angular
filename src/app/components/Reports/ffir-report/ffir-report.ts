import { SearchSelect } from '../../../shared/search-select/search-select';
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { DealerService } from '../../../core/services/dealer-service';
import { FFIRService } from '../../../core/services/ffirservice';
import { StorageService } from '../../../core/services/storage';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';

@Component({
  selector: 'app-ffir-report',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchSelect],
  templateUrl: './ffir-report.html',
  styleUrl: './ffir-report.scss'
})
export class FFIRReport implements OnInit {
  dealers: any[] = [];
  rows: any[] = [];
  page = 1;
  readonly pageSize = 25;
  searched = false;
  loading = false;
  exporting = false;
  isDealerUser = false;
  filters = {
    fromDate: '',
    toDate: '',
    dealerCode: ''
  };

  constructor(
    private readonly ffirService: FFIRService,
    private readonly dealerService: DealerService,
    private readonly storageService: StorageService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    if (!this.isAuthorizedRole(this.storageService.getRole())) {
      void Swal.fire('Access denied', 'FFIR Reports is available only to dealers, BG Employees, Admins, and Superadmins.', 'error');
      void this.router.navigate(['/']);
      return;
    }

    this.isDealerUser = this.isDealerRole(this.storageService.getRole());
    if (this.isDealerUser) {
      this.filters.dealerCode = this.storageService.getDealerCode().trim();
      if (!this.filters.dealerCode) {
        void Swal.fire('Access denied', 'No dealer code is associated with this account.', 'error');
        void this.router.navigate(['/']);
        return;
      }
    }

    Object.assign(this.filters, getDefaultDateRange());
    if (this.isDealerUser) {
      this.dealers = [{ dealerCode: this.filters.dealerCode, dealerName: this.filters.dealerCode }];
    } else {
      this.loadDealers();
    }
  }

  get pagedRows(): any[] {
    const start = (this.page - 1) * this.pageSize;
    return this.rows.slice(start, start + this.pageSize);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.rows.length / this.pageSize));
  }

  loadDealers(dealerCode: string | null = null): void {
    this.dealerService.getDealerDropdown(dealerCode).subscribe({
      next: (response: any) => this.dealers = response?.data ?? [],
      error: (error) => {
        console.error('Failed to load dealers for FFIR report', error);
        void Swal.fire('Error', error?.error?.message || 'Could not load dealer list.', 'error');
      }
    });
  }

  search(): void {
    if (this.filters.fromDate && this.filters.toDate && this.filters.fromDate > this.filters.toDate) {
      void Swal.fire('Invalid date range', 'Date From cannot be after Date To.', 'warning');
      return;
    }

    this.loading = true;
    this.searched = true;
    this.ffirService.getVerificationList({
      ...this.filters,
      status: 'All'
    }).subscribe({
      next: (rows) => {
        this.rows = rows ?? [];
        this.page = 1;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        console.error('Failed to load FFIR report', error);
        void Swal.fire('Error', error?.error?.message || 'Could not load FFIR report.', 'error');
      }
    });
  }

  resetFilters(): void {
    const dateRange = getDefaultDateRange();
    this.filters = {
      fromDate: dateRange.fromDate,
      toDate: dateRange.toDate,
      dealerCode: this.isDealerUser ? this.storageService.getDealerCode().trim() : ''
    };
    this.page = 1;
    this.search();
  }

  changePage(direction: -1 | 1): void {
    this.page = Math.min(this.pageCount, Math.max(1, this.page + direction));
  }

  async exportToExcel(): Promise<void> {
    if (this.exporting || this.loading) return;
    if (!this.rows.length) {
      window.alert('There are no rows to export for the selected filters.');
      return;
    }

    this.exporting = true;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    try {
      const headers = [
        'S.No.', 'FFIR No.', 'FFIR Date', 'Job Type', 'Job Card No.', 'Job Card Date',
        'Service Head', 'Service Type', 'Dealer Code', 'Dealer Name', 'City', 'Customer',
        'Customer Mobile', 'Technician', 'Model', 'Chassis / VIN', 'Registration No.',
        'Sale Date', 'Dispatch Date', 'Current KMS', 'Motor No.', 'Battery No.', 'Charger No.',
        'Purpose', 'Report Title', 'Prepared By', 'Road Surface', 'No. of Passengers',
        'Repeat Failure', 'Chassis Modified', 'Customer Voice', 'Complaint',
        'Detailed Observation', 'Root Cause', 'Corrective Action', 'Quick Suggestion',
        'Present Vehicle Status', 'Vehicle Off Road Reason', 'Main Part Affected',
        'FFIR Remarks', 'Verification Status', 'Verification Remarks'
      ];
      const rows = this.rows.map((row, index) => [
        index + 1,
        row.ffirNumber,
        this.formatDate(row.ffirDate),
        row.jobType,
        row.jobCardNumber,
        this.formatDate(row.jobCardDate),
        row.serviceHead,
        row.serviceType,
        row.dealerCode,
        row.dealerName,
        row.city,
        row.customerName,
        row.customerMobile,
        row.technician,
        row.modelName,
        row.chassisNo,
        row.registerNo,
        this.formatDate(row.saleDate),
        this.formatDate(row.dispatchDate),
        row.currentKms,
        row.motorNo,
        row.batteryNo,
        row.chargerNo,
        row.purpose,
        row.reportTitle,
        row.reportPreparedBy,
        row.typeOfRoadSurface,
        row.noOfPassenger,
        row.repeatFailure ? 'Yes' : 'No',
        row.chassisModified ? 'Yes' : 'No',
        row.customerVoice,
        row.complaint,
        row.detailedObservation,
        row.rootCause,
        row.correctiveAction,
        row.quickSuggestion,
        row.presentVehicleStatus,
        row.vehicleOffRoadReason,
        row.mainPartAffected,
        row.ffirRemarks,
        row.status,
        row.remarks
      ]);
      exportExcelFile(
        headers,
        rows,
        `FFIRReport_${this.filters.fromDate || 'all'}_to_${this.filters.toDate || 'all'}.xlsx`,
        'FFIR Report'
      );
    } catch (error) {
      console.error('Failed to export FFIR report.', error);
      window.alert('Unable to export Excel file.');
    } finally {
      this.exporting = false;
    }
  }

  private formatDate(value: string | Date | null | undefined): string {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB');
  }

  private isAuthorizedRole(role: string): boolean {
    const normalized = (role || '').toLowerCase().replace(/[^a-z]/g, '');
    return this.isDealerRole(role) || normalized === 'bgemployee' || normalized === 'admin' || normalized === 'superadmin';
  }

  private isDealerRole(role: string): boolean {
    return (role || '').toLowerCase().replace(/[^a-z]/g, '') === 'dealer';
  }
}
