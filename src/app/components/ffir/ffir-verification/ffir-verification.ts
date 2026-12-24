import { SearchSelect } from '../../../shared/search-select/search-select';
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { DealerService } from '../../../core/services/dealer-service';
import { FFIRService } from '../../../core/services/ffirservice';
import { StorageService } from '../../../core/services/storage';
import { exportExcelFile } from '../../../shared/excel-export';
import { getDefaultDateRange } from '../../../shared/date-range';

interface VerificationAttachment {
  id: number;
  fileName: string;
  url: string;
  contentType: string;
  fileSize: number;
  mediaType: 'Image' | 'Video';
}

@Component({
  selector: 'app-ffir-verification',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchSelect],
  templateUrl: './ffir-verification.html',
  styleUrl: './ffir-verification.scss'
})
export class FFIRVerification implements OnInit {
  dealers: any[] = [];
  rows: any[] = [];
  pagedRows: any[] = [];
  filters = {
    fromDate: '',
    toDate: '',
    dealerCode: '',
    status: 'All'
  };
  page = 1;
  pageSize = 10;
  loading = false;
  exporting = false;
  attachmentLoading = false;
  attachmentModalOpen = false;
  activeRow: any = null;
  attachments: VerificationAttachment[] = [];
  savingStatusForId: number | null = null;

  constructor(
    private readonly ffirService: FFIRService,
    private readonly dealerService: DealerService,
    private readonly storageService: StorageService,
    private readonly router: Router
  ) { }

  ngOnInit(): void {
    if (!this.isAuthorizedRole(this.storageService.getRole())) {
      void Swal.fire('Access denied', 'FFIR Verification is available only to BG Employees, Admins, and Superadmins.', 'error');
      void this.router.navigate(['/']);
      return;
    }

    Object.assign(this.filters, getDefaultDateRange());
    this.loadDealers();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.rows.length / this.pageSize));
  }

  loadDealers(): void {
    this.dealerService.getDealerDropdown(null).subscribe({
      next: (response: any) => {
        this.dealers = response?.data ?? [];
      },
      error: (error) => {
        console.error('Failed to load dealers for FFIR verification', error);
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
    this.ffirService.getVerificationList(this.filters).subscribe({
      next: (rows) => {
        this.rows = rows ?? [];
        this.page = 1;
        this.refreshPage();
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        console.error('Failed to load FFIR verification records', error);
        void Swal.fire('Error', error?.error?.message || 'Could not load FFIR verification records.', 'error');
      }
    });
  }

  resetFilters(): void {
    this.filters = {
      ...getDefaultDateRange(),
      dealerCode: '',
      status: 'All'
    };
    this.page = 1;
    this.search();
  }

  exportExcel(): void {
    if (!this.rows.length) {
      void Swal.fire('No data', 'There are no FFIR records to export for these filters.', 'info');
      return;
    }
    this.exporting = true;
    try {
      exportExcelFile(
        ['FFIR No.', 'FFIR Date', 'Job No.', 'Service Head', 'Service Type', 'Sale Date',
          'Dispatch Date', 'Job Type', 'Dealer', 'Location / City', 'Customer', 'Model',
          'Purpose', 'Current KMS', 'Motor No.', 'Charger No.', 'Status', 'Observation',
          'Root Cause', 'Action Taken', 'Quick Suggestion', 'Vehicle Status',
          'Vehicle Off Road Reason', 'Main Part Affected'],
        this.rows.map(row => [
          row.ffirNumber ?? '',
          row.ffirDate ? new Date(row.ffirDate) : '',
          row.jobCardNumber ?? '',
          row.serviceHead ?? '',
          row.serviceType ?? '',
          row.saleDate ? new Date(row.saleDate) : '',
          row.dispatchDate ? new Date(row.dispatchDate) : '',
          row.jobType ?? '',
          row.dealerName || row.dealerCode || '',
          [row.city, row.location].filter(Boolean).join(' / '),
          row.customerName ?? '',
          row.modelName ?? '',
          row.purpose ?? '',
          row.currentKms ?? '',
          row.motorNo ?? '',
          row.chargerNo ?? '',
          row.status ?? '',
          [row.complaint, row.detailedObservation].filter(Boolean).join(' | '),
          row.rootCause ?? '',
          row.correctiveAction ?? '',
          row.quickSuggestion ?? '',
          row.presentVehicleStatus ?? '',
          row.vehicleOffRoadReason ?? '',
          row.mainPartAffected ?? ''
        ]),
        `FFIR_Verification_${this.filters.fromDate}_to_${this.filters.toDate}`,
        'FFIR Verification'
      );
    } catch (error) {
      void Swal.fire('Export failed', error instanceof Error ? error.message : 'Could not export FFIR records.', 'error');
    } finally {
      this.exporting = false;
    }
  }
  refreshPage(): void {
    const start = (this.page - 1) * this.pageSize;
    this.pagedRows = this.rows.slice(start, start + this.pageSize);
  }

  changePage(direction: -1 | 1): void {
    this.page = Math.min(this.pageCount, Math.max(1, this.page + direction));
    this.refreshPage();
  }

  async decide(row: any, status: 'Approved' | 'Rejected'): Promise<void> {
    const isApproval = status === 'Approved';
    const result = await Swal.fire({
      title: `${isApproval ? 'Accept' : 'Reject'} FFIR ${row.ffirNumber}?`,
      ...(isApproval
        ? { text: 'This will mark the verification as approved.' }
        : {
          input: 'textarea',
          inputLabel: 'Remarks (required)',
          inputPlaceholder: 'Enter the reason for rejection',
          inputAttributes: { 'aria-label': 'Rejection remarks' },
          inputValidator: (value: string) => value.trim() ? undefined : 'Remarks are required.'
        }),
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: isApproval ? 'Accept' : 'Reject',
      confirmButtonColor: isApproval ? '#198754' : '#dc3545',
      cancelButtonText: 'Cancel'
    });
    if (!result.isConfirmed) return;

    const remarks = isApproval ? null : String(result.value).trim();
    this.savingStatusForId = row.id;
    this.ffirService.setVerificationStatus(row.id, status, remarks).subscribe({
      next: () => {
        row.status = status;
        row.remarks = remarks;
        this.savingStatusForId = null;
        this.search();
        void Swal.fire('Saved', `FFIR marked ${status.toLowerCase()}.`, 'success');
      },
      error: (error) => {
        this.savingStatusForId = null;
        console.error(`Failed to mark FFIR ${status.toLowerCase()}`, error);
        void Swal.fire('Error', error?.error?.message || `Could not ${status.toLowerCase()} this FFIR.`, 'error');
      }
    });
  }

  openAttachments(row: any): void {
    this.activeRow = row;
    this.attachments = [];
    this.attachmentModalOpen = true;
    this.attachmentLoading = true;
    this.ffirService.getVerificationAttachments(row.id).subscribe({
      next: (attachments) => {
        this.attachments = attachments ?? [];
        this.attachmentLoading = false;
      },
      error: (error) => {
        this.attachmentLoading = false;
        console.error('Failed to load FFIR attachments', error);
        void Swal.fire('Error', error?.error?.message || 'Could not load FFIR attachments.', 'error');
      }
    });
  }

  closeAttachments(): void {
    this.attachmentModalOpen = false;
    this.activeRow = null;
    this.attachments = [];
  }

  isVideo(attachment: VerificationAttachment): boolean {
    return attachment.mediaType?.toLowerCase() === 'video' || attachment.contentType?.startsWith('video/');
  }

  private isAuthorizedRole(role: string): boolean {
    const normalized = (role || '').toLowerCase().replace(/[^a-z]/g, '');
    return normalized === 'bgemployee' || normalized === 'admin' || normalized === 'superadmin';
  }

}
