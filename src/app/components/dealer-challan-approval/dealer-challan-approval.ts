import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import Swal from 'sweetalert2';
import {
  DcInfoChangeRequest,
  DcInfoHistory,
  DcInfoPartLine,
  DcInfoPartOption,
  DcInfoRequest,
  getDcInfoRejectionRemarks,
  mergeDcInfoGlobalVehicle
} from '../dc-info/dc-info.model';
import { DcInfoService } from '../dc-info/dc-info.service';
import { exportExcelFile } from '../../shared/excel-export';
import { getDefaultDateRange } from '../../shared/date-range';
import { StorageService } from '../../core/services/storage';

@Component({
  selector: 'app-dealer-challan-approval',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dealer-challan-approval.html',
  styleUrl: './dealer-challan-approval.scss'
})
export class DealerChallanApproval implements OnInit {
  requests: DcInfoRequest[] = [];
  pagedRequests: DcInfoRequest[] = [];
  changeRequests: DcInfoChangeRequest[] = [];
  selectedRequest: DcInfoRequest | null = null;
  selectedChangeRequest: DcInfoChangeRequest | null = null;
  changeRequestParent: DcInfoRequest | null = null;
  reviewParts: DcInfoPartLine[] = [];
  partSearchOptions: DcInfoPartOption[] = [];
  selectedNewPart: DcInfoPartOption | null = null;
  newPartCode = '';
  newPartDescription = '';
  newPartQuantity = 1;
  filters = { fromDate: '', toDate: '', status: 'Pending', search: '' };
  page = 1;
  readonly pageSize = 10;
  loading = false;
  savingStatusForId: number | null = null;
  savingReview = false;
  loadingChangeRequestDetail = false;
  exporting = false;
  approvalRemarks = '';
  changeDecisionRemarks = '';
  isSuperAdmin = false;
  activeView: 'approvals' | 'changeRequests' = 'approvals';
  errorMessage = '';
  successMessage = '';
  private readonly globalEnrichmentRequested = new Set<number>();
  private partSearchSequence = 0;
  private originalRemarks = '';
  replacementPartTargetIndex: number | null = null;

  constructor(
    private readonly dcInfo: DcInfoService,
    private readonly storage: StorageService
  ) {}

  ngOnInit(): void {
    this.isSuperAdmin = this.storage.getRole().toLowerCase().replace(/[^a-z]/g, '') === 'superadmin';
    this.filters = { ...this.filters, ...getDefaultDateRange() };
    this.search();
    if (this.isSuperAdmin) this.loadChangeRequests();
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.requests.length / this.pageSize));
  }

  get hasInvalidNewPartQuantity(): boolean {
    return !Number.isInteger(this.newPartQuantity) || this.newPartQuantity < 1;
  }

  get hasInvalidReviewPartQuantity(): boolean {
    return this.reviewParts.some(part => !Number.isInteger(part.quantity) || part.quantity < 1);
  }

  search(): void {
    if (this.filters.fromDate && this.filters.toDate && this.filters.fromDate > this.filters.toDate) {
      this.errorMessage = 'From date must be on or before To date.';
      return;
    }

    this.errorMessage = '';
    this.loading = true;
    this.dcInfo.getApprovals({
      fromDate: this.filters.fromDate || undefined,
      toDate: this.filters.toDate || undefined,
      status: this.filters.status,
      search: this.filters.search.trim() || undefined
    }).subscribe({
      next: requests => {
        this.requests = requests;
        this.page = 1;
        this.refreshPage();
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not load DC Info approval requests.';
      }
    });
  }

  setActiveView(view: 'approvals' | 'changeRequests'): void {
    this.activeView = view;
    this.selectedRequest = null;
    this.closeChangeRequestDetails();
    if (view === 'changeRequests') this.loadChangeRequests();
  }

  loadChangeRequests(): void {
    this.loading = true;
    this.dcInfo.getPendingChangeRequests().subscribe({
      next: requests => {
        this.changeRequests = requests;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not load assigned change requests.';
      }
    });
  }

  openChangeRequestDetails(changeRequest: DcInfoChangeRequest): void {
    this.selectedChangeRequest = changeRequest;
    this.changeRequestParent = null;
    this.changeDecisionRemarks = '';
    this.reviewParts = [];
    this.newPartCode = '';
    this.newPartQuantity = 1;
    this.selectedNewPart = null;
    this.partSearchOptions = [];
    this.replacementPartTargetIndex = null;
    this.errorMessage = '';
    this.loadingChangeRequestDetail = true;
    this.dcInfo.getRequest(changeRequest.requestId).subscribe({
      next: request => {
        this.changeRequestParent = request;
        this.reviewParts = changeRequest.scope === 'Part'
          ? request.parts
            .filter(part => part.id === changeRequest.partId)
            .map(part => ({ ...part }))
          : request.parts.map(part => ({ ...part }));
        if (changeRequest.scope === 'Part' && !this.reviewParts.length) {
          this.errorMessage = 'The requested part line is no longer available.';
        }
        this.loadingChangeRequestDetail = false;
      },
      error: error => {
        this.loadingChangeRequestDetail = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not load the requested DC Info record.';
      }
    });
  }

  closeChangeRequestDetails(): void {
    this.selectedChangeRequest = null;
    this.changeRequestParent = null;
    this.changeDecisionRemarks = '';
    this.reviewParts = [];
    this.partSearchOptions = [];
    this.replacementPartTargetIndex = null;
    this.loadingChangeRequestDetail = false;
  }

  resetFilters(): void {
    this.filters = {
      ...getDefaultDateRange(),
      status: 'Pending',
      search: ''
    };
    this.page = 1;
    this.search();
  }

  refreshPage(): void {
    const start = (this.page - 1) * this.pageSize;
    this.pagedRequests = this.requests.slice(start, start + this.pageSize);
    this.enrichVisibleCustomerDetails();
  }

  changePage(direction: -1 | 1): void {
    this.page = Math.min(this.pageCount, Math.max(1, this.page + direction));
    this.refreshPage();
  }

  openDetails(request: DcInfoRequest): void {
    this.selectedRequest = request;
    this.approvalRemarks = '';
    this.originalRemarks = request.remarks;
    this.reviewParts = request.parts.map(part => ({ ...part }));
    this.newPartCode = '';
    this.newPartDescription = '';
    this.newPartQuantity = 1;
    this.selectedNewPart = null;
    this.partSearchOptions = [];
    this.errorMessage = '';
    this.enrichVisibleCustomerDetails();
  }

  closeDetails(): void {
    this.selectedRequest = null;
    this.approvalRemarks = '';
    this.originalRemarks = '';
    this.reviewParts = [];
    this.errorMessage = '';
  }

  searchParts(value: string): void {
    this.newPartCode = value;
    this.newPartDescription = '';
    this.selectedNewPart = null;
    const requestSequence = ++this.partSearchSequence;
    this.partSearchOptions = [];
    if (value.trim().length < 2) {
      return;
    }
    this.dcInfo.searchParts(value.trim()).subscribe({
      next: options => {
      if (requestSequence === this.partSearchSequence) this.partSearchOptions = options;
      },
      error: error => {
      if (requestSequence !== this.partSearchSequence) return;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not load part codes.';
      }
    });
  }

  choosePart(part: DcInfoPartOption): void {
    this.selectedNewPart = part;
    this.newPartCode = part.partCode;
    this.newPartDescription = part.description ?? '';
    this.partSearchOptions = [];
  }

  searchReplacementParts(index: number, value: string): void {
    this.replacementPartTargetIndex = index;
    this.searchParts(value);
  }

  chooseReplacementPart(index: number, part: DcInfoPartOption): void {
    const current = this.reviewParts[index];
    if (!current) return;
    this.reviewParts[index] = this.toPartLine(part, current.quantity, current.id);
    this.reviewParts = [...this.reviewParts];
    this.replacementPartTargetIndex = null;
    this.newPartCode = '';
    this.partSearchOptions = [];
  }

  addReviewPart(): void {
    const option = this.selectedNewPart;
    if (!option || this.hasInvalidNewPartQuantity) {
      this.errorMessage = 'Select an active part code and enter a valid quantity.';
      return;
    }
    if (this.reviewParts.some(part =>
      part.partGroupId === option.partGroupId &&
      part.partCode.toLowerCase() === option.partCode.toLowerCase())) {
      this.errorMessage = `Part code ${option.partCode} is already in this request.`;
      return;
    }
    this.reviewParts = [...this.reviewParts, this.toPartLine(option, this.newPartQuantity)];
    this.newPartCode = '';
    this.newPartDescription = '';
    this.newPartQuantity = 1;
    this.selectedNewPart = null;
    this.errorMessage = '';
  }

  updatePartQuantity(index: number, quantity: number): void {
    const part = this.reviewParts[index];
    if (!part) return;
    const normalizedQuantity = Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
    this.reviewParts[index] = this.toPartLine(part, normalizedQuantity, part.id);
  }

  removeReviewPart(index: number): void {
    this.reviewParts = this.reviewParts.filter((_part, partIndex) => partIndex !== index);
  }

  saveSuperAdminReview(request: DcInfoRequest): void {
    if (!request.canManage || !this.reviewParts.length ||
        this.reviewParts.some(part => !Number.isInteger(part.quantity) || part.quantity < 1)) {
      this.errorMessage = 'Keep at least one part code and enter a valid quantity for every part.';
      return;
    }
    this.savingReview = true;
    this.saveReviewChanges(request).subscribe({
      next: updated => {
        this.savingReview = false;
        this.selectedRequest = updated;
        this.reviewParts = updated.parts.map(part => ({ ...part }));
        this.originalRemarks = updated.remarks;
        this.successMessage = 'DC Info request changes saved and recorded in history.';
        this.search();
      },
      error: error => {
        this.savingReview = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not save SuperAdmin changes.';
      }
    });
  }

  forwardToGeneralManager(request: DcInfoRequest): void {
    if (!request.canManage || !this.reviewParts.length ||
        this.reviewParts.some(part => !Number.isInteger(part.quantity) || part.quantity < 1)) {
      this.errorMessage = 'Keep at least one part code and enter a valid quantity before forwarding.';
      return;
    }

    this.savingReview = true;
    const saveChanges = this.reviewPartsChanged(request)
      ? this.saveReviewChanges(request)
      : of(request);
    saveChanges.pipe(
      switchMap(updated => {
        this.selectedRequest = updated;
        this.reviewParts = updated.parts.map(part => ({ ...part }));
        this.originalRemarks = updated.remarks;
        return this.dcInfo.forwardToGeneralManager(updated.id);
      })
    ).subscribe({
      next: updated => {
        this.savingReview = false;
        this.selectedRequest = updated;
        this.successMessage = 'Request forwarded to the General Manager for final approval.';
        this.search();
      },
      error: error => {
        this.savingReview = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not save changes or forward the request to the General Manager.';
      }
    });
  }

  private saveReviewChanges(request: DcInfoRequest) {
    return this.dcInfo.reviewRequest(request.id, this.reviewParts.map(part => ({
      id: part.id,
      partGroupId: part.partGroupId,
      partCode: part.partCode,
      quantity: part.quantity
    })), request.remarks);
  }

  private reviewPartsChanged(request: DcInfoRequest): boolean {
    return request.remarks !== this.originalRemarks ||
      request.parts.length !== this.reviewParts.length ||
      request.parts.some((part, index) => {
        const edited = this.reviewParts[index];
        return !edited ||
          part.id !== edited.id ||
          part.partGroupId !== edited.partGroupId ||
          part.partCode !== edited.partCode ||
          part.quantity !== edited.quantity;
      });
  }

  async deleteRequest(request: DcInfoRequest): Promise<void> {
    const result = await Swal.fire({
      title: `Delete ${request.requestNumber}?`,
      text: 'The request will be cancelled and retained in the action history.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      confirmButtonColor: '#dc3545'
    });
    if (!result.isConfirmed) return;
    this.savingReview = true;
    this.dcInfo.deleteAsSuperAdmin(request.id).subscribe({
      next: () => {
        this.savingReview = false;
        this.closeDetails();
        this.successMessage = `Request ${request.requestNumber} was deleted.`;
        this.search();
      },
      error: error => {
        this.savingReview = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not delete the DC Info request.';
      }
    });
  }

  exportToExcel(): void {
    if (!this.requests.length) {
      this.errorMessage = 'There are no approval requests to export for these filters.';
      return;
    }
    this.exporting = true;
    try {
      const rows = this.requests.map((request, index) => [
        index + 1,
        request.requestNumber,
        new Date(request.createdAt),
        request.createdByName,
        request.dealerName,
        request.dealerCode,
        request.chassisNo,
        request.vehicle.customerName ?? '',
        request.vehicle.soldDealerName ?? '',
        request.vehicle.soldCustomerName ?? '',
        request.parts.map(part => part.partCode).join(', '),
        request.status,
        request.remarks
      ]);
      exportExcelFile(
        ['S.No.', 'Request ID', 'Submitted', 'TSM', 'Issue Dealer', 'Dealer Code', 'Chassis No.',
          'Customer', 'Sold Dealer', 'Sold Customer', 'Part Codes', 'Status', 'Remarks'],
        rows,
        `DC_Info_Approval_${this.filters.fromDate || 'all'}_to_${this.filters.toDate || 'all'}`,
        'DC Info Approval'
      );
      this.errorMessage = '';
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Could not export approval requests.';
    } finally {
      this.exporting = false;
    }
  }

  dismissMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  async decide(request: DcInfoRequest, status: 'Approved' | 'Rejected'): Promise<void> {
    const isApproval = status === 'Approved';
    const isReviewingDetails = this.selectedRequest?.id === request.id;
    const remarks = this.approvalRemarks.trim();
    if (!isApproval && !remarks) {
      this.errorMessage = 'Remarks are required when rejecting a request.';
      return;
    }

    const result = await Swal.fire({
      title: `${isApproval ? 'Accept' : 'Reject'} ${request.requestNumber}?`,
      text: isApproval
        ? 'Only the assigned General Manager can finalize this request.'
        : 'Rejecting closes this request for all approvers.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: isApproval ? 'Accept' : 'Reject',
      confirmButtonColor: isApproval ? '#198754' : '#dc3545',
      cancelButtonText: 'Cancel'
    });
    if (!result.isConfirmed) return;

    this.savingStatusForId = request.id;
    this.dcInfo.decide(request.id, status, remarks).subscribe({
      next: updatedRequest => {
        this.savingStatusForId = null;
        if (isReviewingDetails) this.selectedRequest = updatedRequest;
        this.approvalRemarks = '';
        this.search();
        void Swal.fire('Saved', `DC Info request ${status.toLowerCase()}.`, 'success');
      },
      error: error => {
        this.savingStatusForId = null;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? `Could not ${status.toLowerCase()} this request.`;
      }
    });
  }

  async decideChangeRequest(status: 'Approved' | 'Rejected'): Promise<void> {
    const changeRequest = this.selectedChangeRequest;
    if (!changeRequest || !this.isSuperAdmin) return;
    const shouldApplyEdit = status === 'Approved' && changeRequest.action === 'Edit';
    if (shouldApplyEdit &&
        (!this.reviewParts.length ||
         this.hasInvalidReviewPartQuantity ||
         (changeRequest.scope === 'Part' && this.reviewParts.length !== 1))) {
      this.errorMessage = 'Enter a valid quantity and part code before approving this edit.';
      return;
    }

    const title = status === 'Rejected'
      ? 'Reject this change request?'
      : changeRequest.action === 'Delete'
        ? `Approve ${changeRequest.scope === 'Record' ? 'record' : 'part'} deletion?`
        : 'Approve and apply these edits?';
    const confirmation = await Swal.fire({
      title,
      text: `${changeRequest.requestNumber} · ${changeRequest.scope === 'Record' ? 'Entire record' : `Part code: ${changeRequest.partCode}`}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: status === 'Rejected' ? 'Reject' : 'Approve',
      confirmButtonColor: status === 'Rejected' ? '#dc3545' : '#198754'
    });
    if (!confirmation.isConfirmed) return;

    this.savingReview = true;
    const parts = shouldApplyEdit
      ? this.reviewParts.map(part => ({
          id: part.id,
          partGroupId: part.partGroupId,
          partCode: part.partCode,
          quantity: part.quantity
        }))
      : undefined;
    this.dcInfo.decideChangeRequest(
      changeRequest.id,
      status,
      parts,
      this.changeDecisionRemarks.trim()
    ).subscribe({
      next: () => {
        this.savingReview = false;
        this.successMessage = status === 'Rejected'
          ? 'Change request rejected.'
          : `${changeRequest.action} change request approved and applied.`;
        this.closeChangeRequestDetails();
        this.loadChangeRequests();
        this.search();
      },
      error: error => {
        this.savingReview = false;
        this.errorMessage = error?.error?.detail ?? error?.error?.message ??
          error?.message ?? 'Could not process the change request.';
      }
    });
  }

  statusClass(status: string): string {
    if (status === 'Approved') return 'bg-success';
    if (status === 'Rejected') return 'bg-danger';
    if (status === 'Skipped' || status === 'Cancelled') return 'bg-secondary';
    if (status === 'PendingSuperAdmin') return 'bg-info text-dark';
    return 'bg-warning text-dark';
  }

  rejectionRemarks(request: DcInfoRequest): string {
    return getDcInfoRejectionRemarks(request);
  }

  private toPartLine(
    part: DcInfoPartOption | DcInfoPartLine,
    quantity: number,
    id = 0
  ): DcInfoPartLine {
    const amount = this.roundMoney(part.rate * quantity);
    return {
      ...part,
      id,
      partDescription: 'partDescription' in part ? part.partDescription : part.description ?? '',
      quantity,
      cgstAmount: this.roundMoney(amount * part.cgstPercent / 100),
      sgstAmount: this.roundMoney(amount * part.sgstPercent / 100),
      igstAmount: this.roundMoney(amount * part.igstPercent / 100),
      amount,
      mrp: part.mrp
    };
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }

  private enrichVisibleCustomerDetails(): void {
    const requests = this.pagedRequests.filter(request =>
      (!request.vehicle.customerName ||
        !request.vehicle.customerMobile ||
        !request.vehicle.customerAddress) &&
      !this.globalEnrichmentRequested.has(request.id));
    if (!requests.length) return;

    const lookups = requests.map(request => {
      this.globalEnrichmentRequested.add(request.id);
      return this.dcInfo.getGlobalVehicle(request.chassisNo).pipe(
        map(global => ({
          requestId: request.id,
          vehicle: mergeDcInfoGlobalVehicle(request.vehicle, global)
        })),
        catchError(error => {
          this.globalEnrichmentRequested.delete(request.id);
          this.errorMessage = error?.error?.message ?? error?.message ??
            `Could not load customer details for chassis ${request.chassisNo}.`;
          return of(null);
        })
      );
    });

    forkJoin(lookups).subscribe(results => {
      const vehicles = new Map<number, DcInfoRequest['vehicle']>();
      for (const result of results) {
        if (result) vehicles.set(result.requestId, result.vehicle);
      }

      const applyVehicle = (request: DcInfoRequest): DcInfoRequest => {
        const vehicle = vehicles.get(request.id);
        return vehicle ? { ...request, vehicle } : request;
      };
      this.requests = this.requests.map(applyVehicle);
      this.pagedRequests = this.pagedRequests.map(applyVehicle);
      if (this.selectedRequest) this.selectedRequest = applyVehicle(this.selectedRequest);
    });
  }

  actionSummary(entry: DcInfoHistory): string {
    return [entry.action, entry.partCode].filter(Boolean).join(' — ');
  }
}
