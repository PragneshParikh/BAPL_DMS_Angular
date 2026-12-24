import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, Subscription, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { StorageService } from '../../core/services/storage';
import { DcInfoService } from './dc-info.service';
import { SearchSelect } from '../../shared/search-select/search-select';
import { exportExcelFile } from '../../shared/excel-export';
import { getDefaultDateRange } from '../../shared/date-range';
import {
  CreateDcInfoRequest,
  DcInfoDealerOption,
  DcInfoChangeRequest,
  DcInfoPartLine,
  DcInfoPartOption,
  DcInfoRequest,
  DcInfoSuperAdminOption,
  DcInfoVehicle,
  CreateDcInfoChangeRequest,
  getDcInfoRejectionRemarks,
  mergeDcInfoGlobalVehicle
} from './dc-info.model';

@Component({
  selector: 'app-dc-info',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchSelect],
  templateUrl: './dc-info.html',
  styleUrl: './dc-info.scss'
})
export class DcInfo implements OnInit, OnDestroy {
  dealers: DcInfoDealerOption[] = [];
  chassisOptions: string[] = [];
  parts: DcInfoPartOption[] = [];
  superAdminOptions: DcInfoSuperAdminOption[] = [];
  selectedParts: DcInfoPartLine[] = [];
  requests: DcInfoRequest[] = [];
  pagedRequests: DcInfoRequest[] = [];
  selectedPart: DcInfoPartOption | null = null;
  selectedQuantity = 1;
  changeRequestOpen = false;
  changeRequestScope: 'Record' | 'Part' = 'Record';
  changeRequestPartId: number | null = null;
  changeRequestAction: 'Edit' | 'Delete' = 'Edit';
  changeRequestSuperAdminUserId = '';
  changeRequestReason = '';
  vehicle: DcInfoVehicle | null = null;
  detailRequest: DcInfoRequest | null = null;

  selectedDealerCode = '';
  selectedChassisNo = '';
  selectedPartCode = '';
  remarks = '';
  page = 1;
  readonly pageSize = 25;
  isLoading = false;
  isLoadingChassis = false;
  chassisLoadFailed = false;
  isLoadingVehicle = false;
  isLoadingParts = false;
  partsLoadFailed = false;
  showChassisOptions = false;
  showPartOptions = false;
  partInputFocused = false;
  isSaving = false;
  isLoadingSuperAdmins = false;
  exporting = false;
  isCreatePage = false;
  isReadOnly = false;
  editRequestId: number | null = null;
  detailRequestId: number | null = null;
  isSuperAdmin = false;
  isTsm = false;
  filterSearchTerm = '';
  filterFromDate = '';
  filterToDate = '';
  filterStatus = 'All';
  errorMessage = '';
  successMessage = '';

  private readonly chassisSearchSubject = new Subject<{ dealerCode: string; search: string }>();
  private readonly partSearchSubject = new Subject<string>();
  private readonly subscriptions = new Subscription();
  private requestedVehicleChassisNo = '';
  private routeInitialized = false;

  constructor(
    private readonly dcInfo: DcInfoService,
    private readonly storage: StorageService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.isSuperAdmin = this.storage.getRole().toLowerCase().replace(/[^a-z]/g, '') === 'superadmin';
    const designation = (this.storage.getUser()?.employeeDesignation ?? '')
      .toString()
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    this.isTsm = designation === 'tsm' || designation.includes('territorysalesmanager');
    if (this.isSuperAdmin) {
      void this.router.navigateByUrl('/dealer-challan-approval', { replaceUrl: true });
      return;
    }

    this.setDefaultDateRange();
    this.loadDealers();

    this.subscriptions.add(this.route.queryParamMap.subscribe(params => {
      const parsedEditId = Number(params.get('editId'));
      const editRequestId = Number.isSafeInteger(parsedEditId) && parsedEditId > 0
        ? parsedEditId
        : null;
      const parsedDetailId = Number(params.get('requestId'));
      const requestedDetailId = Number.isSafeInteger(parsedDetailId) && parsedDetailId > 0
        ? parsedDetailId
        : null;
      const detailRequestId = params.get('view') === 'details'
        ? requestedDetailId
        : editRequestId;
      const isReadOnly = detailRequestId !== null;
      const isCreatePage = params.get('view') === 'create' || isReadOnly;
      if (this.routeInitialized &&
          isCreatePage === this.isCreatePage &&
          isReadOnly === this.isReadOnly &&
          detailRequestId === this.detailRequestId) return;

      this.routeInitialized = true;
      this.isCreatePage = isCreatePage;
      this.isReadOnly = isReadOnly;
      this.editRequestId = null;
      this.detailRequestId = detailRequestId;
      if (isCreatePage) {
        this.errorMessage = '';
        this.successMessage = '';
        this.resetForm();
        if (isReadOnly && detailRequestId !== null) {
          this.loadRequestForDetails(detailRequestId);
        }
      } else {
        this.page = 1;
        this.loadRequests();
      }
    }));

    this.subscriptions.add(
      this.chassisSearchSubject.pipe(
        debounceTime(250),
        distinctUntilChanged((previous, current) =>
          previous.dealerCode === current.dealerCode && previous.search === current.search),
        switchMap(({ dealerCode, search }) => {
          if (!dealerCode) {
            this.isLoadingChassis = false;
            this.chassisLoadFailed = false;
            return of({ dealerCode, chassis: [] });
          }
          this.isLoadingChassis = true;
          this.chassisLoadFailed = false;
          return this.dcInfo.getChassis(dealerCode, search).pipe(
            map(chassis => ({ dealerCode, chassis })),
            catchError(error => {
              if (dealerCode === this.selectedDealerCode) {
                this.isLoadingChassis = false;
                this.chassisLoadFailed = true;
                this.errorMessage = this.errorText(error, 'Could not load dealer chassis numbers.');
              }
              return of({ dealerCode, chassis: [] });
            })
          );
        })
      ).subscribe({
        next: result => {
          if (result.dealerCode !== this.selectedDealerCode) return;
          this.chassisOptions = result.chassis.map(item => item.chassisNo);
          this.isLoadingChassis = false;
          const exactMatch = this.chassisOptions.find(option =>
            option.toLowerCase() === this.selectedChassisNo.trim().toLowerCase());
          if (exactMatch) this.bindVehicle(exactMatch);
        }
      })
    );
    this.subscriptions.add(
      this.partSearchSubject.pipe(
        debounceTime(250),
        switchMap(search => {
          this.isLoadingParts = true;
          this.partsLoadFailed = false;
          return this.dcInfo.searchParts(search.trim()).pipe(
            catchError(error => {
              this.partsLoadFailed = true;
              this.errorMessage = this.errorText(error, 'Could not load part codes.');
              return of([]);
            })
          );
        })
      ).subscribe(parts => {
        this.parts = parts;
        const exactMatch = this.findParts(this.selectedPartCode);
        this.selectedPart = exactMatch.length === 1 ? exactMatch[0] : null;
        if (this.selectedPart) this.selectedPartCode = this.selectedPart.partCode;
        this.showPartOptions = this.partInputFocused && !this.selectedPart;
        this.isLoadingParts = false;
      })
    );

  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.requests.length / this.pageSize));
  }

  get hasInvalidPartQuantity(): boolean {
    return this.selectedParts.some(part => !Number.isInteger(part.quantity) || part.quantity < 1);
  }

  get hasInvalidSelectedQuantity(): boolean {
    return !Number.isInteger(this.selectedQuantity) || this.selectedQuantity < 1;
  }

  loadDealers(): void {
    const assignedDealerCodes = new Set(
      this.storage.getAllDealerCodes().map(code => code.toUpperCase())
    );
    if (!this.isSuperAdmin && !this.isTsm && !assignedDealerCodes.size) {
      this.dealers = [];
      this.errorMessage = 'No dealers are assigned to your account.';
      return;
    }

    this.dcInfo.getDealers().subscribe({
      next: dealers => {
        this.dealers = this.isSuperAdmin || this.isTsm
          ? dealers
          : dealers.filter(dealer => assignedDealerCodes.has(dealer.dealerCode.toUpperCase()));
        if (!this.dealers.length) {
          this.errorMessage = this.isSuperAdmin
            ? 'No active dealers are available.'
            : this.isTsm
              ? 'No active dealers are mapped to your TSM account.'
              : 'No active dealers are assigned to your account.';
        }
      },
      error: error => this.errorMessage = this.errorText(error, 'Could not load dealers.')
    });
  }

  loadRequests(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.errorMessage = 'The start date must be on or before the end date.';
      return;
    }
    this.isLoading = true;
    this.dcInfo.getMyRequests({
      fromDate: this.filterFromDate || undefined,
      toDate: this.filterToDate || undefined,
      status: this.filterStatus,
      search: this.filterSearchTerm.trim() || undefined
    }).subscribe({
      next: requests => {
        this.requests = requests;
        this.page = 1;
        this.refreshPage();
        this.isLoading = false;
      },
      error: error => {
        this.isLoading = false;
        this.errorMessage = this.errorText(error, 'Could not load DC Info requests.');
      }
    });
  }

  refreshPage(): void {
    const start = (this.page - 1) * this.pageSize;
    this.pagedRequests = this.requests.slice(start, start + this.pageSize);
  }

  changePage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.page = page;
    this.refreshPage();
  }

  openCreatePage(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'create', editId: null, requestId: null },
      queryParamsHandling: 'merge'
    });
  }

  openRequestDetails(request: DcInfoRequest): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: 'details', requestId: request.id, editId: null },
      queryParamsHandling: 'merge'
    });
  }

  get pendingRecordChangeRequest(): DcInfoChangeRequest | null {
    return this.detailRequest ? this.pendingRecordChangeFor(this.detailRequest) : null;
  }

  pendingPartChangeRequest(partId: number): DcInfoChangeRequest | null {
    return this.detailRequest ? this.pendingPartChangeFor(this.detailRequest, partId) : null;
  }

  pendingRecordChangeFor(request: DcInfoRequest): DcInfoChangeRequest | null {
    return request.changeRequests?.find(change =>
      change.scope === 'Record' && change.status === 'Pending') ?? null;
  }

  pendingPartChangeFor(request: DcInfoRequest, partId: number): DcInfoChangeRequest | null {
    return request.changeRequests?.find(change =>
      change.scope === 'Part' && change.partId === partId && change.status === 'Pending') ?? null;
  }

  get canRequestRecordChange(): boolean {
    return !!this.detailRequest?.canRequestChanges &&
      !this.detailRequest.changeRequests?.some(change => change.status === 'Pending');
  }

  canRequestPartChange(partId: number): boolean {
    return !!this.detailRequest?.canRequestChanges &&
      !this.pendingRecordChangeRequest &&
      !this.pendingPartChangeRequest(partId);
  }

  get availableChangeRequestParts(): DcInfoPartLine[] {
    if (!this.detailRequest || this.pendingRecordChangeRequest) return [];
    return this.detailRequest.parts.filter(part =>
      !this.pendingPartChangeRequest(part.id));
  }

  get canSubmitChangeRequest(): boolean {
    if (!this.changeRequestSuperAdminUserId || !this.changeRequestReason.trim()) return false;
    return this.changeRequestScope === 'Record'
      ? this.canRequestRecordChange
      : this.changeRequestPartId !== null &&
        this.canRequestPartChange(this.changeRequestPartId);
  }

  openChangeRequestDialog(scope: 'Record' | 'Part', partId?: number): void {
    if (!this.detailRequest?.canRequestChanges) return;
    if (scope === 'Record' && !this.canRequestRecordChange) return;
    if (scope === 'Part' && (partId === undefined || !this.canRequestPartChange(partId))) return;
    this.changeRequestScope = scope;
    this.changeRequestPartId = scope === 'Part' ? partId ?? null : null;
    this.changeRequestAction = 'Edit';
    this.changeRequestSuperAdminUserId = '';
    this.changeRequestReason = '';
    this.changeRequestOpen = true;
    if (!this.superAdminOptions.length) this.loadSuperAdminAssignees();
  }

  onChangeRequestScopeChange(scope: 'Record' | 'Part'): void {
    this.changeRequestScope = scope;
    this.changeRequestPartId = scope === 'Part'
      ? this.availableChangeRequestParts[0]?.id ?? null
      : null;
  }

  selectChangeRequestPart(partId: number | null): void {
    this.changeRequestPartId = partId;
  }

  closeChangeRequestDialog(): void {
    this.changeRequestOpen = false;
    this.changeRequestReason = '';
    this.changeRequestSuperAdminUserId = '';
  }

  submitChangeRequest(): void {
    const request = this.detailRequest;
    const partId = this.changeRequestPartId;
    if (!request?.canRequestChanges ||
        !this.changeRequestSuperAdminUserId ||
        !this.changeRequestReason.trim() ||
        (this.changeRequestScope === 'Record' && !this.canRequestRecordChange) ||
        (this.changeRequestScope === 'Part' &&
          (partId === null || !this.canRequestPartChange(partId)))) {
      this.errorMessage = 'Select an available SuperAdmin and scope, and enter a reason.';
      return;
    }

    const payload: CreateDcInfoChangeRequest = {
      scope: this.changeRequestScope,
      partId: this.changeRequestScope === 'Part' ? partId : null,
      action: this.changeRequestAction,
      assignedSuperAdminUserId: this.changeRequestSuperAdminUserId,
      reason: this.changeRequestReason.trim()
    };
    this.isSaving = true;
    this.dcInfo.createChangeRequest(request.id, payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.changeRequestOpen = false;
        this.successMessage = `${payload.action} request sent to the selected SuperAdmin.`;
        this.loadRequestForDetails(request.id);
        this.loadRequests();
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = this.errorText(error, 'Could not submit the change request.');
      }
    });
  }

  backToList(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: null, editId: null, requestId: null },
      queryParamsHandling: 'merge'
    });
  }

  applyFilters(): void {
    this.errorMessage = '';
    this.loadRequests();
  }

  resetFilters(): void {
    this.setDefaultDateRange();
    this.filterStatus = 'All';
    this.filterSearchTerm = '';
    this.page = 1;
    this.errorMessage = '';
    this.loadRequests();
  }

  onDealerSelection(dealerCode: string | null): void {
    const code = dealerCode ?? '';
    if (code !== this.selectedDealerCode) {
      this.selectedDealerCode = code;
      this.onDealerChange();
    }
  }

  onDealerChange(): void {
    this.chassisOptions = [];
    this.selectedChassisNo = '';
    this.vehicle = null;
    this.isLoadingChassis = !!this.selectedDealerCode;
    this.isLoadingVehicle = false;
    this.requestedVehicleChassisNo = '';
    this.errorMessage = '';
    this.chassisLoadFailed = false;
    this.showChassisOptions = false;
    this.chassisSearchSubject.next({ dealerCode: this.selectedDealerCode, search: '' });
  }

  onChassisInput(value: string): void {
    this.selectedChassisNo = value;
    this.errorMessage = '';
    this.chassisLoadFailed = false;
    if (value.trim() !== this.requestedVehicleChassisNo) {
      this.vehicle = null;
      this.isLoadingVehicle = false;
      this.requestedVehicleChassisNo = '';
    }
    if (!this.selectedDealerCode || !value.trim()) {
      this.chassisOptions = [];
      this.isLoadingChassis = !!this.selectedDealerCode;
      this.chassisSearchSubject.next({ dealerCode: this.selectedDealerCode, search: '' });
      return;
    }
    this.isLoadingChassis = true;
    this.chassisSearchSubject.next({ dealerCode: this.selectedDealerCode, search: value.trim() });
    const exactMatch = this.chassisOptions.find(option =>
      option.toLowerCase() === value.trim().toLowerCase());
    if (exactMatch) this.bindVehicle(exactMatch);
  }

  onChassisFocus(): void {
    if (this.selectedDealerCode) this.showChassisOptions = true;
  }

  hideChassisOptions(): void {
    setTimeout(() => this.showChassisOptions = false, 150);
  }

  selectChassis(chassisNo: string): void {
    this.selectedChassisNo = chassisNo;
    this.showChassisOptions = false;
    this.errorMessage = '';
    this.bindVehicle(chassisNo);
  }

  onChassisCommit(): void {
    const chassisNo = this.selectedChassisNo.trim();
    if (chassisNo) {
      this.selectedChassisNo = chassisNo;
      this.bindVehicle(chassisNo);
    }
  }

  private bindVehicle(chassisNo: string, fallbackVehicle?: DcInfoVehicle): void {
    if (!this.selectedDealerCode || !chassisNo ||
        this.requestedVehicleChassisNo.toLowerCase() === chassisNo.toLowerCase()) return;
    const dealerCode = this.selectedDealerCode;
    this.requestedVehicleChassisNo = chassisNo;
    this.isLoadingVehicle = true;
    this.dcInfo.getVehicle(dealerCode, chassisNo).pipe(
      switchMap(vehicle => this.dcInfo.getGlobalVehicle(chassisNo).pipe(
        map(globalVehicle => mergeDcInfoGlobalVehicle(
          vehicle,
          globalVehicle,
          fallbackVehicle
        )),
        catchError(error => {
          if (this.selectedDealerCode === dealerCode &&
              this.selectedChassisNo.toLowerCase() === chassisNo.toLowerCase()) {
            this.errorMessage = this.errorText(error, 'Could not load additional vehicle and customer details.');
          }
          return of(mergeDcInfoGlobalVehicle(vehicle, null, fallbackVehicle));
        })
      ))
    ).subscribe({
      next: vehicle => {
        if (this.selectedDealerCode !== dealerCode ||
            this.selectedChassisNo.toLowerCase() !== chassisNo.toLowerCase()) return;
        this.vehicle = vehicle;
        this.isLoadingVehicle = false;
      },
      error: error => {
        if (this.selectedDealerCode !== dealerCode ||
            this.selectedChassisNo.toLowerCase() !== chassisNo.toLowerCase()) return;
        this.isLoadingVehicle = false;
        this.requestedVehicleChassisNo = '';
        this.errorMessage = this.errorText(error, 'Could not load vehicle details for this dealer and chassis.');
      }
    });
  }

  onPartInput(value: string): void {
    this.selectedPartCode = value;
    this.errorMessage = '';
    this.partsLoadFailed = false;
    this.isLoadingParts = true;
    const matches = this.findParts(value);
    this.selectedPart = matches.length === 1 ? matches[0] : null;
    if (this.selectedPart) this.selectedPartCode = this.selectedPart.partCode;
    else this.parts = [];
    this.showPartOptions = this.partInputFocused && !this.selectedPart;
    this.partSearchSubject.next(value.trim());
  }

  onPartCommit(): void {
    const matches = this.findParts(this.selectedPartCode);
    if (matches.length === 1) {
      this.selectPart(matches[0]);
    } else {
      this.selectedPart = null;
      if (this.selectedPartCode.trim().length >= 2) this.partSearchSubject.next(this.selectedPartCode.trim());
    }
  }

  onPartFocus(): void {
    this.partInputFocused = true;
    this.showPartOptions = !this.selectedPart;
    if (!this.selectedPart) {
      this.partsLoadFailed = false;
      this.isLoadingParts = true;
      this.partSearchSubject.next(this.selectedPartCode.trim());
    }
  }

  onPartBlur(): void {
    this.partInputFocused = false;
    this.showPartOptions = false;
    this.onPartCommit();
  }

  selectPart(part: DcInfoPartOption): void {
    this.selectedPart = part;
    this.selectedPartCode = part.partCode;
    this.showPartOptions = false;
  }

  get selectedPartPreview(): DcInfoPartLine | null {
    return this.selectedPart
      ? this.toPartLine(this.selectedPart, this.selectedQuantity)
      : null;
  }

  addSelectedPart(): void {
    if (!this.selectedPart || !Number.isInteger(this.selectedQuantity) || this.selectedQuantity < 1) return;
    const duplicate = this.selectedParts.some(part =>
      part.partGroupId === this.selectedPart?.partGroupId &&
      part.partCode.toLowerCase() === this.selectedPart?.partCode.toLowerCase());
    if (duplicate) {
      this.errorMessage = `Part code ${this.selectedPart.partCode} is already in this request.`;
      return;
    }
    this.selectedParts = [...this.selectedParts, this.toPartLine(this.selectedPart, this.selectedQuantity)];
    this.selectedPart = null;
    this.selectedPartCode = '';
    this.selectedQuantity = 1;
    this.errorMessage = '';
  }

  removePart(index: number): void {
    this.selectedParts = this.selectedParts.filter((_part, partIndex) => partIndex !== index);
  }

  updatePartQuantity(index: number, quantity: number): void {
    const part = this.selectedParts[index];
    if (!part) return;
    const normalizedQuantity = Number.isFinite(quantity) ? Math.max(0, Math.floor(quantity)) : 0;
    this.selectedParts[index] = this.toPartLine(part, normalizedQuantity, part.id);
  }

  createRequest(): void {
    if (!this.selectedDealerCode || !this.selectedChassisNo || !this.vehicle ||
        !this.selectedParts.length || this.selectedParts.some(part => part.quantity < 1)) {
      this.errorMessage = 'Select the dealer and chassis, and add at least one part with a valid quantity.';
      return;
    }

    const request: CreateDcInfoRequest = {
      dealerCode: this.selectedDealerCode,
      chassisNo: this.selectedChassisNo,
      parts: this.selectedParts.map(part => ({
        id: part.id,
        partGroupId: part.partGroupId,
        partCode: part.partCode,
        quantity: part.quantity
      })),
      remarks: this.remarks.trim()
    };
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.dcInfo.createRequest(request).subscribe({
      next: response => {
        this.isSaving = false;
        this.successMessage = `DC Info request ${response.requestNumber} was submitted for General Manager approval.`;
        this.page = 1;
        this.resetForm();
        this.backToList();
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = this.errorText(error, 'Could not submit the DC Info request.');
      }
    });
  }

  loadSuperAdminAssignees(): void {
    this.isLoadingSuperAdmins = true;
    this.dcInfo.getSuperAdminAssignees().subscribe({
      next: options => {
        this.superAdminOptions = options;
        this.isLoadingSuperAdmins = false;
        if (!options.length) {
          this.errorMessage = 'No active SuperAdmins are available for change requests.';
        }
      },
      error: error => {
        this.isLoadingSuperAdmins = false;
        this.errorMessage = this.errorText(error, 'Could not load SuperAdmin assignees.');
      }
    });
  }

  exportToExcel(): void {
    if (this.exporting) return;
    if (!this.requests.length) {
      this.errorMessage = 'There are no DC Info requests to export for these filters.';
      return;
    }
    this.exporting = true;
    try {
      const rows = this.requests.map((request, index) => [
        index + 1,
        request.requestNumber,
        new Date(request.createdAt),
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
      const from = this.filterFromDate || 'all';
      const to = this.filterToDate || 'all';
      exportExcelFile(
        ['S.No.', 'Request ID', 'Submitted', 'Issue Dealer', 'Dealer Code', 'Chassis No.',
          'Customer', 'Sold Dealer', 'Sold Customer', 'Part Codes', 'Status', 'Remarks'],
        rows,
        `DC_Info_${from}_to_${to}`,
        'DC Info'
      );
      this.errorMessage = '';
    } catch (error) {
      this.errorMessage = this.errorText(error, 'Could not export DC Info requests.');
    } finally {
      this.exporting = false;
    }
  }

  resetForm(): void {
    this.selectedDealerCode = '';
    this.selectedChassisNo = '';
    this.showChassisOptions = false;
    this.isLoadingChassis = false;
    this.chassisLoadFailed = false;
    this.selectedPartCode = '';
    this.selectedPart = null;
    this.selectedQuantity = 1;
    this.selectedParts = [];
    this.remarks = '';
    this.changeRequestOpen = false;
    this.changeRequestScope = 'Record';
    this.changeRequestPartId = null;
    this.changeRequestAction = 'Edit';
    this.changeRequestSuperAdminUserId = '';
    this.changeRequestReason = '';
    this.vehicle = null;
    this.detailRequest = null;
    this.requestedVehicleChassisNo = '';
    this.chassisOptions = [];
    this.parts = [];
    this.partsLoadFailed = false;
    this.isLoadingParts = false;
    this.showPartOptions = false;
    this.partInputFocused = false;
  }

  dealerLabel(dealer: DcInfoDealerOption): string {
    return `${dealer.dealerName} (${dealer.dealerCode})`;
  }

  statusClass(status: string): string {
    if (status === 'Approved') return 'bg-success';
    if (status === 'Rejected') return 'bg-danger';
    if (status === 'Cancelled') return 'bg-secondary';
    if (status === 'PendingSuperAdmin') return 'bg-info text-dark';
    return 'bg-warning text-dark';
  }

  rejectionRemarks(request: DcInfoRequest): string {
    return getDcInfoRejectionRemarks(request);
  }

  dismissError(): void {
    this.errorMessage = '';
  }

  dismissSuccess(): void {
    this.successMessage = '';
  }

  private loadRequestForDetails(id: number): void {
    this.dcInfo.getRequest(id).subscribe({
      next: request => {
        if (this.detailRequestId !== id) return;

        this.detailRequest = request;
        this.selectedDealerCode = request.dealerCode;
        this.selectedChassisNo = request.chassisNo;
        this.vehicle = request.vehicle;
        this.requestedVehicleChassisNo = request.chassisNo;
        this.selectedPartCode = '';
        this.selectedPart = null;
        this.remarks = request.remarks;
        this.selectedParts = request.parts.map(part => ({
          ...part,
          description: part.partDescription
        }));
        this.superAdminOptions = [];
      },
      error: error => {
        if (this.detailRequestId !== id) return;
        this.errorMessage = this.errorText(error, 'Could not load the DC Info request details.');
        this.backToList();
      }
    });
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

  private findParts(partCode: string): DcInfoPartOption[] {
    const normalizedCode = partCode.trim().toLowerCase();
    return this.parts.filter(part => part.partCode.toLowerCase() === normalizedCode);
  }

  private setDefaultDateRange(): void {
    const dateRange = getDefaultDateRange();
    this.filterFromDate = dateRange.fromDate;
    this.filterToDate = dateRange.toDate;
  }

  private errorText(error: any, fallback: string): string {
    return error?.error?.detail ?? error?.error?.message ?? error?.message ?? fallback;
  }
}
