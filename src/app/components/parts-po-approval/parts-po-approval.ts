import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import Swal from 'sweetalert2';
import { StorageService } from '../../core/services/storage';
import { getDefaultDateRange } from '../../shared/date-range';
import {
  PartsPoApprovalOrder,
  PurchaseService
} from '../../core/services/purchase-service';

@Component({
  selector: 'app-parts-po-approval',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule],
  templateUrl: './parts-po-approval.html',
  styleUrl: './parts-po-approval.scss'
})
export class PartsPoApproval implements OnInit {
  orders: PartsPoApprovalOrder[] = [];
  filters = { fromDate: '', toDate: '', status: 'Pending', search: '' };
  page = 1;
  pageSize = 25;
  totalRecords = 0;
  loading = false;
  expandedPoNumber: string | null = null;
  savingPoNumber: string | null = null;
  errorMessage = '';
  successMessage = '';
  canApprove = false;

  constructor(
    private readonly purchaseService: PurchaseService,
    private readonly storage: StorageService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.canApprove = this.storage.canDecidePartsPoApproval();
    this.filters = { ...this.filters, ...getDefaultDateRange() };
    this.loadApprovals();
  }

  loadApprovals(): void {
    if (this.filters.fromDate && this.filters.toDate && this.filters.fromDate > this.filters.toDate) {
      this.errorMessage = 'From date must be on or before To date.';
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.expandedPoNumber = null;
    this.purchaseService.getPartsPoApprovals(this.page, this.pageSize, this.filters.status, {
      fromDate: this.filters.fromDate || undefined,
      toDate: this.filters.toDate || undefined,
      search: this.filters.search.trim() || undefined
    }).subscribe({
      next: response => {
        this.orders = response.data ?? [];
        this.totalRecords = response.totalRecords ?? 0;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not load Parts PO approvals.';
      }
    });
  }

  onFilterChange(): void {
    this.page = 1;
    this.loadApprovals();
  }

  onPageChange(page: number): void {
    this.page = page;
    this.loadApprovals();
  }

  onPageSizeChange(): void {
    this.page = 1;
    this.loadApprovals();
  }

  resetFilters(): void {
    this.filters = {
      ...getDefaultDateRange(),
      status: 'Pending',
      search: ''
    };
    this.page = 1;
    this.loadApprovals();
  }

  dismissErrorMessage(): void {
    this.errorMessage = '';
  }

  dismissSuccessMessage(): void {
    this.successMessage = '';
  }

  toggleDetails(poNumber: string): void {
    this.expandedPoNumber = this.expandedPoNumber === poNumber ? null : poNumber;
  }

  openDetails(order: PartsPoApprovalOrder): void {
    const encodedPo = btoa(`${Date.now()}|${order.poNumber}`);
    this.router.navigate(['/parts-po-approval', encodedPo]);
  }

  async decide(order: PartsPoApprovalOrder, status: 'Approved' | 'Rejected'): Promise<void> {
    if (!this.canApprove || order.approvalStatus !== 'Pending') return;

    const confirmation = status === 'Rejected'
      ? await Swal.fire<string>({
          icon: 'warning',
          title: `Reject ${order.poNumber}?`,
          input: 'textarea',
          inputLabel: 'Reason for rejection',
          inputAttributes: { maxlength: '2000', 'aria-label': 'Reason for rejection' },
          inputValidator: value => value?.trim() ? undefined : 'Please enter a rejection reason.',
          showCancelButton: true,
          confirmButtonText: 'Reject PO',
          cancelButtonText: 'Cancel'
        })
      : await Swal.fire({
          icon: 'question',
          title: `Approve ${order.poNumber}?`,
          text: 'This will allow the Parts PO to be submitted to ERP.',
          showCancelButton: true,
          confirmButtonText: 'Approve PO',
          cancelButtonText: 'Cancel'
        });

    if (!confirmation.isConfirmed) return;

    this.savingPoNumber = order.poNumber;
    this.errorMessage = '';
    this.purchaseService.decidePartsPoApproval(
      order.poNumber,
      status,
      status === 'Rejected' ? confirmation.value?.trim() : undefined
    ).subscribe({
      next: () => {
        this.savingPoNumber = null;
        this.successMessage = `${order.poNumber} ${status.toLowerCase()}.`;
        this.loadApprovals();
      },
      error: error => {
        this.savingPoNumber = null;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? `Could not ${status.toLowerCase()} this Parts PO.`;
      }
    });
  }

  statusClass(status?: string | null): string {
    switch (status) {
      case 'Approved': return 'bg-success';
      case 'Rejected': return 'bg-danger';
      case 'Pending': return 'bg-warning text-dark';
      default: return 'bg-secondary';
    }
  }
}
