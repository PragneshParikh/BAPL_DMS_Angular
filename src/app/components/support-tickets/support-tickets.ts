import { SearchSelect } from '../../shared/search-select/search-select';
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom, forkJoin, Subscription } from 'rxjs';
import { StorageService } from '../../core/services/storage';
import {
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketAssignmentOptions,
  SupportTicketCategory,
  SupportTicketLookup,
  SupportTicketPriority,
  SupportTicketNotification,
  SupportTicketStatus,
  SupportTicketActivityType,
  SupportTicketAgent,
  SupportTicketDealerOption,
  ApplicationPermissionOption,
  ApplicationPermissionRequest
} from './support-ticket.model';
import { SupportTicketService } from './support-ticket.service';
import { exportExcelFile } from '../../shared/excel-export';

type AttachmentPreviewKind = 'image' | 'video' | 'pdf' | 'other';

interface AttachmentPreview {
  fileName: string;
  blob: Blob;
  url: string;
  safeUrl: SafeResourceUrl;
  kind: AttachmentPreviewKind;
}

@Component({
  selector: 'app-support-tickets',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchSelect],
  styleUrls: ['./support-tickets.scss'],
  templateUrl: './support-tickets.html'
})
export class SupportTickets implements OnInit, OnDestroy {
  readonly defaultPriorities: SupportTicketPriority[] = ['High', 'Medium', 'Low'];
  readonly wordLimit = 1000;
  readonly pageSize = 100;

  lookup: SupportTicketLookup | null = null;
  tickets: SupportTicket[] = [];
  totalTickets = 0;
  currentPage = 1;
  selectedTicket: SupportTicket | null = null;
  hasSearched = false;
  assignmentOptions: SupportTicketAssignmentOptions | null = null;
  dealerOptions: SupportTicketDealerOption[] = [];
  activityRecipients: SupportTicketAgent[] = [];
  selectedActivityRecipientIds: string[] = [];
  filterDealerCode = '';
  filterFromDate = '';
  filterToDate = '';
  filterSearchTerm = '';
  employeeRemark = '';
  ticketReply = '';
  activityFiles: File[] = [];
  superiorQuestion = '';
  supportQuestion = '';
  supportQuestionRecipientIds: string[] = [];
  editTicketDetails = false;
  editedContactPersonName = '';
  editedContactPersonMobile = '';
  editedRemarks = '';
  permissionOptions: ApplicationPermissionOption[] = [];
  myPermissionRequests: ApplicationPermissionRequest[] = [];
  permissionInbox: ApplicationPermissionRequest[] = [];
  readonly permissionActions = [
    { label: 'View', value: 1 },
    { label: 'Add', value: 2 },
    { label: 'Edit', value: 4 },
    { label: 'Delete', value: 8 },
    { label: 'Print / Download', value: 16 }
  ];
  selectedPermissionSubMenuId = 0;
  selectedPermissionBits: Record<number, boolean> = {};
  permissionReason = '';
  permissionDecisionNote = '';
  permissionErrorMessage = '';
  permissionSuccessMessage = '';
  permissionLoading = false;
  assignmentOptionsLoading = false;
  selectedCategory = '';
  selectedSubCategory = '';
  selectedLocationCode = '';
  selectedPriority: SupportTicketPriority | '' = '';
  selectedTeamName = '';
  remarks = '';
  contactPersonName = '';
  contactPersonMobile = '';
  contactPopupError = '';
  reopenReason = '';
  selectedFiles: File[] = [];
  assignedUserId = '';
  statusUpdate: SupportTicketStatus = 'In Progress';
  statusNote = '';
  approvalReason = '';
  approvalNote = '';
  isAdmin = false;
  canAskZsm = false;
  isEmployee = false;
  isDealer = false;
  isSupportAgent = false;
  isLoading = false;
  exporting = false;
  isSaving = false;
  showCreateForm = false;
  showContactPopup = false;
  errorMessage = '';
  successMessage = '';
  attachmentPreview: AttachmentPreview | null = null;
  attachmentPreviewLoading = false;
  attachmentPreviewError = '';
  attachmentPreviewTitle = '';
  private pendingTicketId: string | null = null;
  private successMessageTimeout: ReturnType<typeof setTimeout> | null = null;
  private attachmentPreviewRequestId = 0;
  private ticketRouteSubscription?: Subscription;
  detailTicketId: string | null = null;

  constructor(
    private readonly ticketsApi: SupportTicketService,
    private readonly storage: StorageService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.showCreateForm = this.route.snapshot.queryParamMap.get('view') === 'create';
    this.pendingTicketId = this.route.snapshot.queryParamMap.get('ticketId');
    this.detailTicketId = this.pendingTicketId;
    this.ticketRouteSubscription = this.route.queryParamMap.subscribe(params => {
      const createPage = params.get('view') === 'create';
      if (createPage !== this.showCreateForm) {
        this.showCreateForm = createPage;
        this.errorMessage = '';
        if (createPage) {
          this.resetForm();
          this.dismissSuccessMessage();
          this.clearNotificationResult();
        } else {
          this.showContactPopup = false;
          this.resetForm();
          if (this.lookup) this.loadTickets();
        }
      }

      const ticketId = params.get('ticketId');
      this.detailTicketId = ticketId;
      if (!ticketId) {
        this.selectedTicket = null;
        this.assignmentOptions = null;
        return;
      }
      if (ticketId === this.pendingTicketId) return;
      this.pendingTicketId = ticketId;
      if (this.lookup) this.openLinkedTicket(ticketId);
    });
    const role = (this.storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.isEmployee = role === 'employee';
    this.isDealer = role === 'dealer';
    const today = this.getTodayDate();
    this.filterFromDate = today;
    this.filterToDate = today;
    this.loadPage();
  }

  ngOnDestroy(): void {
    this.ticketRouteSubscription?.unsubscribe();
    this.clearSuccessMessageTimeout();
    this.closeAttachmentPreview();
  }

  get subcategories(): SupportTicketCategory['subcategories'] {
    return this.selectedTicketCategory?.subcategories ?? [];
  }

  get categories(): SupportTicketCategory[] {
    return this.lookup?.categories ?? [];
  }

  get ticketLocations() {
    const dealerName = this.normalizeLocationName(this.lookup?.dealer?.dealerName ?? '');
    if (!dealerName) {
      return [];
    }

    return (this.lookup?.locations ?? []).filter(location => {
      const locationType = location.locationType.trim().toLowerCase();
      const locationName = this.normalizeLocationName(location.locationName);
      return locationName === dealerName &&
        (locationType.includes('showroom') || locationType.includes('workshop'));
    });
  }

  get priorities(): SupportTicketPriority[] {
    return this.lookup?.priorities ?? this.defaultPriorities;
  }

  get teams(): string[] {
    const team = this.expectedTicketTeam;
    return team ? [team] : [];
  }

  private get selectedTicketCategory(): SupportTicketCategory | undefined {
    return this.categories.find(category => category.name === this.selectedCategory);
  }

  get remarkWordCount(): number {
    return this.remarks.trim() ? this.remarks.trim().split(/\s+/).length : 0;
  }

  get activeTicketCount(): number {
    return this.tickets.filter(ticket =>
      !['Resolved', 'Completed', 'Rejected', 'Closed'].includes(ticket.status)
    ).length;
  }

  get canCreateTicket(): boolean {
    return !this.isAdmin && !this.isSupportAgent && !!this.lookup?.dealer;
  }

  get ticketColumnCount(): number {
    return 7 + (this.isAdmin || this.isSupportAgent ? 2 : 0) +
      (this.isAdmin || this.isEmployee ? 1 : 0);
  }

  toggleCreateForm(): void {
    if (this.showCreateForm) {
      this.router.navigate(['/support/tickets'], { queryParams: {} });
      return;
    }

    this.resetForm();
    this.errorMessage = '';
    this.dismissSuccessMessage();
    this.clearNotificationResult();
    this.router.navigate(['/support/tickets'], { queryParams: { view: 'create' } });
  }

  loadPage(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.ticketsApi.getLookups().subscribe({
      next: lookup => {
        this.lookup = lookup;
        this.isSupportAgent = lookup.isSupportAgent;
        this.canAskZsm = lookup.canAskZsm;
        this.loadApplicationPermissionWorkflow();
        const selectedLocationIsValid = this.ticketLocations.some(
          location => location.locationCode === this.selectedLocationCode
        );
        if (!selectedLocationIsValid) {
          this.selectedLocationCode = this.ticketLocations.length === 1
            ? this.ticketLocations[0].locationCode
            : '';
        }
        if (this.isAdmin || this.isEmployee) {
          this.ticketsApi.getDealerOptions().subscribe({
            next: options => {
              this.dealerOptions = options;
              this.finishPageLoad();
            },
            error: error => {
              this.errorMessage = this.errorText(error, 'Could not load mapped dealers.');
              this.isLoading = false;
            }
          });
        } else {
          this.finishPageLoad();
        }
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load ticketing information.');
        this.isLoading = false;
      }
    });
  }

  private finishPageLoad(): void {
    this.isLoading = false;
    if (this.pendingTicketId) {
      this.openLinkedTicket(this.pendingTicketId);
      return;
    }
    if (!this.showCreateForm) this.loadTickets();
  }

  loadTickets(reset = true): void {
    this.isLoading = true;
    if (reset) {
      this.tickets = [];
      this.currentPage = 1;
    }
    this.ticketsApi.getTickets(1, this.pageSize, this.ticketFilters).subscribe({
      next: page => {
        this.tickets = page?.items ?? [];
        this.totalTickets = page?.totalCount ?? this.tickets.length;
        this.currentPage = page?.page ?? 1;
        this.isLoading = false;
        if (this.pendingTicketId) {
          const ticketId = this.pendingTicketId;
          this.pendingTicketId = null;
          this.openLinkedTicket(ticketId);
        }
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load tickets.');
        this.isLoading = false;
      }
    });
  }

  get ticketFilters(): { dealerCode?: string; fromDate?: string; toDate?: string; search?: string } {
    return {
      dealerCode: this.isAdmin || this.isEmployee ? this.filterDealerCode || undefined : undefined,
      fromDate: this.filterFromDate || undefined,
      toDate: this.filterToDate || undefined,
      search: this.filterSearchTerm.trim() || undefined
    };
  }

  applyFilters(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.errorMessage = 'The start date must be on or before the end date.';
      return;
    }
    this.selectedTicket = null;
    this.errorMessage = '';
    this.hasSearched = true;
    this.loadTickets();
  }

  resetFilters(): void {
    const today = this.getTodayDate();
    this.filterDealerCode = '';
    this.filterFromDate = today;
    this.filterToDate = today;
    this.filterSearchTerm = '';
    this.applyFilters();
  }

  private getTodayDate(): string {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  async exportExcel(): Promise<void> {
    if (this.exporting) return;
    this.exporting = true;
    this.errorMessage = '';
    const tickets: SupportTicket[] = [];
    const pageSize = 100;
    try {
      let page = 1;
      let totalCount = Number.POSITIVE_INFINITY;
      while (tickets.length < totalCount) {
        const response = await firstValueFrom(this.ticketsApi.getTickets(page, pageSize, this.ticketFilters));
        tickets.push(...(response.items ?? []));
        totalCount = response.totalCount ?? tickets.length;
        if (!response.items?.length || tickets.length >= totalCount) break;
        page++;
      }
      if (!tickets.length) {
        this.errorMessage = 'There are no support tickets to export for these filters.';
        return;
      }
      exportExcelFile(
        ['Ticket No.', 'Dealer Code', 'Dealer', 'Contact Person', 'Contact Mobile', 'Category',
          'Subcategory', 'Team', 'Priority', 'Status', 'Remarks', 'Assigned To', 'Created', 'Updated'],
        tickets.map(ticket => [
          ticket.ticketNumber,
          ticket.dealerCode,
          ticket.dealerName,
          ticket.contactPersonName,
          ticket.contactPersonMobile,
          ticket.category,
          ticket.subcategory,
          ticket.teamName ?? '',
          ticket.priority,
          ticket.status,
          ticket.remarks,
          ticket.assignedUser?.displayName ?? '',
          ticket.createdAt ? new Date(ticket.createdAt) : '',
          ticket.updatedAt ? new Date(ticket.updatedAt) : ''
        ]),
        `Support_Tickets_${this.filterFromDate || 'all'}_to_${this.filterToDate || 'all'}`,
        'Support Tickets'
      );
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'Could not export support tickets.';
    } finally {
      this.exporting = false;
    }
  }

  openTicketDetails(ticket: SupportTicket): void {
    this.detailTicketId = ticket.id;
    this.router.navigate(['/support/tickets'], {
      queryParams: { ticketId: ticket.id }
    });
  }

  closeTicketDetails(): void {
    this.selectedTicket = null;
    this.assignmentOptions = null;
    this.detailTicketId = null;
    this.pendingTicketId = null;
    if (!this.hasSearched) {
      this.tickets = [];
      this.totalTickets = 0;
    }
    this.router.navigate(['/support/tickets'], {
      queryParams: {}
    });
  }

  tatDays(ticket: SupportTicket): number {
    const created = new Date(ticket.createdAt);
    const startOfCreatedDay = new Date(created.getFullYear(), created.getMonth(), created.getDate());
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return Math.max(0, Math.floor(
      (startOfToday.getTime() - startOfCreatedDay.getTime()) / 86_400_000
    ));
  }

  hasTatAlert(ticket: SupportTicket): boolean {
    return !['Resolved', 'Completed', 'Rejected', 'Closed'].includes(ticket.status) && this.tatDays(ticket) > 3;
  }

  private dateInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  get selectedPermissionOption(): ApplicationPermissionOption | undefined {
    return this.permissionOptions.find(option =>
      option.subMenuId === Number(this.selectedPermissionSubMenuId));
  }

  get selectedPermissionMask(): number {
    return this.permissionActions.reduce(
      (mask, action) => this.selectedPermissionBits[action.value] ? mask | action.value : mask,
      0
    );
  }

  availablePermissionActions(option: ApplicationPermissionOption): typeof this.permissionActions {
    return this.permissionActions.filter(action =>
      (option.currentPermission & action.value) === 0);
  }

  permissionSummary(permission: number): string {
    return this.permissionActions
      .filter(action => (permission & action.value) !== 0)
      .map(action => action.label)
      .join(', ') || 'None';
  }

  private loadApplicationPermissionWorkflow(): void {
    if (!this.isSupportAgent && !this.isEmployee && !this.isAdmin) return;

    this.permissionLoading = true;
    this.permissionErrorMessage = '';
    if (this.isSupportAgent || this.isEmployee) {
      forkJoin({
        options: this.ticketsApi.getApplicationPermissionOptions(),
        mine: this.ticketsApi.getMyApplicationPermissionRequests(),
        inbox: this.ticketsApi.getApplicationPermissionInbox()
      }).subscribe({
        next: result => {
          this.permissionOptions = result.options;
          this.myPermissionRequests = result.mine;
          this.permissionInbox = result.inbox;
          if (!result.options.some(option => option.subMenuId === this.selectedPermissionSubMenuId))
            this.selectedPermissionSubMenuId = 0;
        },
        error: error => {
          this.permissionErrorMessage =
            this.errorText(error, 'Could not load application permission workflow.');
          this.permissionLoading = false;
        },
        complete: () => this.permissionLoading = false
      });
      return;
    }

    this.ticketsApi.getApplicationPermissionInbox().subscribe({
      next: requests => this.permissionInbox = requests,
      error: error => {
        this.permissionErrorMessage =
          this.errorText(error, 'Could not load permission approvals.');
        this.permissionLoading = false;
      },
      complete: () => this.permissionLoading = false
    });
  }

  requestApplicationPermission(): void {
    const permission = this.selectedPermissionMask;
    if (!this.selectedPermissionOption || permission === 0 || !this.permissionReason.trim()) {
      this.permissionErrorMessage = 'Select a page, at least one additional permission, and provide a reason.';
      return;
    }

    this.isSaving = true;
    this.permissionErrorMessage = '';
    this.ticketsApi.requestApplicationPermission(
      this.selectedPermissionOption.subMenuId,
      permission,
      this.permissionReason.trim()
    ).subscribe({
      next: () => {
        this.isSaving = false;
        this.permissionReason = '';
        this.selectedPermissionBits = {};
        this.permissionSuccessMessage = 'Permission request submitted to your approval chain.';
        this.loadApplicationPermissionWorkflow();
      },
      error: error => {
        this.isSaving = false;
        this.permissionErrorMessage = this.errorText(error, 'Could not submit the permission request.');
      }
    });
  }

  decideApplicationPermission(
    request: ApplicationPermissionRequest,
    decision: 'Approved' | 'Rejected'
  ): void {
    this.isSaving = true;
    this.permissionErrorMessage = '';
    this.ticketsApi.decideApplicationPermission(
      request.id,
      decision,
      this.permissionDecisionNote.trim() || null
    ).subscribe({
      next: result => {
        this.isSaving = false;
        this.permissionDecisionNote = '';
        this.permissionSuccessMessage = result.status === 'Pending'
          ? 'Request approved and forwarded to the next manager.'
          : `Permission request ${result.status.toLowerCase()}.`;
        this.loadApplicationPermissionWorkflow();
      },
      error: error => {
        this.isSaving = false;
        this.permissionErrorMessage = this.errorText(error, 'Could not save the permission decision.');
      }
    });
  }

  loadMoreTickets(): void {
    if (this.isLoading || this.tickets.length >= this.totalTickets) return;
    const nextPage = this.currentPage + 1;
    this.isLoading = true;
    this.ticketsApi.getTickets(nextPage, this.pageSize, this.ticketFilters).subscribe({
      next: page => {
        const existingTicketIds = new Set(this.tickets.map(ticket => ticket.id));
        this.tickets = [
          ...this.tickets,
          ...(page?.items ?? []).filter(ticket => !existingTicketIds.has(ticket.id))
        ];
        this.totalTickets = page?.totalCount ?? this.totalTickets;
        this.currentPage = page?.page ?? nextPage;
        this.isLoading = false;
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load more tickets.');
        this.isLoading = false;
      }
    });
  }

  onCategoryChange(): void {
    this.selectedSubCategory = '';
    this.selectedTeamName = this.expectedTicketTeam ?? '';
  }

  onSubcategoryChange(): void {
    this.selectedTeamName = this.expectedTicketTeam ?? '';
  }

  private get expectedTicketTeam(): string {
    return this.selectedTicketCategory?.subcategories.find(
      subcategory => subcategory.name === this.selectedSubCategory
    )?.teamName ?? '';
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const combined = [...this.selectedFiles, ...files];
    if (combined.length > 10) {
      this.errorMessage = 'A ticket can include at most 10 attachments.';
      input.value = '';
      return;
    }
    if (files.some(file => file.size > 25 * 1024 * 1024)) {
      this.errorMessage = 'Each attachment must be 25 MB or smaller.';
      input.value = '';
      return;
    }
    if (combined.reduce((total, file) => total + file.size, 0) > 50 * 1024 * 1024) {
      this.errorMessage = 'The combined attachment size cannot exceed 50 MB.';
      input.value = '';
      return;
    }
    this.errorMessage = '';
    this.selectedFiles = combined;
    input.value = '';
  }

  onActivityFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const combined = [...this.activityFiles, ...files];
    if (combined.length > 10) {
      this.errorMessage = 'A reply can include at most 10 attachments.';
      input.value = '';
      return;
    }
    if (files.some(file => file.size > 25 * 1024 * 1024)) {
      this.errorMessage = 'Each attachment must be 25 MB or smaller.';
      input.value = '';
      return;
    }
    if (combined.reduce((total, file) => total + file.size, 0) > 50 * 1024 * 1024) {
      this.errorMessage = 'The combined attachment size cannot exceed 50 MB.';
      input.value = '';
      return;
    }
    this.errorMessage = '';
    this.activityFiles = combined;
    input.value = '';
  }

  removeActivityFile(index: number): void {
    this.activityFiles.splice(index, 1);
  }

  removeFile(index: number): void {
    this.selectedFiles.splice(index, 1);
  }

  submitTicket(): void {
    if (!this.selectedCategory || !this.selectedSubCategory || !this.selectedPriority ||
        !this.selectedTeamName || (this.ticketLocations.length > 1 && !this.selectedLocationCode) ||
        this.remarkWordCount > this.wordLimit) {
      this.errorMessage = this.remarkWordCount > this.wordLimit
        ? `Remarks must not exceed ${this.wordLimit} words.`
        : 'Complete all required ticket fields, including location when multiple locations are available.';
      return;
    }

    this.errorMessage = '';
    this.contactPopupError = '';
    this.showContactPopup = true;
  }

  submitTicketWithContact(): void {
    const contactPersonName = this.contactPersonName.trim();
    const contactPersonMobile = this.contactPersonMobile.trim();
    if (!contactPersonName || contactPersonName.length > 150 ||
        !contactPersonMobile || contactPersonMobile.length > 50) {
      this.contactPopupError = 'Enter a contact person and mobile number. Name must be 150 characters or less and mobile must be 50 characters or less.';
      return;
    }

    this.contactPersonName = contactPersonName;
    this.contactPersonMobile = contactPersonMobile;
    this.contactPopupError = '';
    this.createTicket();
  }

  closeContactPopup(): void {
    if (this.isSaving) return;
    this.showContactPopup = false;
    this.contactPopupError = '';
  }

  private createTicket(): void {
    const data = new FormData();
    data.append('locationCode', this.selectedLocationCode);
    data.append('category', this.selectedCategory);
    data.append('subcategory', this.selectedSubCategory);
    data.append('priority', this.selectedPriority);
    data.append('teamName', this.selectedTeamName);
    data.append('contactPersonName', this.contactPersonName);
    data.append('contactPersonMobile', this.contactPersonMobile);
    data.append('remarks', this.remarks.trim());
    this.selectedFiles.forEach(file => data.append('files', file, file.name));

    this.isSaving = true;
    this.errorMessage = '';
    this.dismissSuccessMessage();
    this.ticketsApi.createTicket(data).subscribe({
      next: response => {
        this.isSaving = false;
        this.showContactPopup = false;
        this.showSuccessMessage(`Ticket ${response.ticket.ticketNumber} was submitted.`);
        this.notificationMessage = '';
        this.notificationStatus = '';
        this.showNotificationResult(response.notification);
        this.resetForm();
        this.router.navigate(['/support/tickets'], { queryParams: {} });
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = this.errorText(error, 'Ticket submission failed. Please try again.');
      }
    });
  }

  selectTicket(ticket: SupportTicket): void {
    this.errorMessage = '';
    if (this.selectedTicket?.id === ticket.id) return;

    this.selectedTicket = ticket;
    this.isLoading = true;
    this.assignmentOptions = null;
    this.assignmentOptionsLoading = false;
    this.assignedUserId = ticket.assignedUser?.userId ?? '';
    this.statusUpdate = this.statusOptions(ticket)[0] ?? ticket.status;
    this.statusNote = '';
    this.reopenReason = '';
    this.editTicketDetails = false;
    this.ticketsApi.getTicketById(ticket.id).subscribe({
      next: details => {
        if (this.selectedTicket?.id !== ticket.id) return;
        this.activateTicket(details);
        this.isLoading = false;
      },
      error: error => {
        if (this.selectedTicket?.id === ticket.id) {
          this.errorMessage = this.errorText(error, 'Could not load ticket details.');
        }
        this.isLoading = false;
      }
    });
  }

  private openLinkedTicket(ticketId: string): void {
    const listedTicket = this.tickets.find(
      ticket => ticket.id.toLowerCase() === ticketId.toLowerCase());
    if (listedTicket) {
      this.selectTicket(listedTicket);
      return;
    }

    this.isLoading = true;
    this.ticketsApi.getTicketById(ticketId).subscribe({
      next: details => {
        this.tickets = [details, ...this.tickets.filter(ticket => ticket.id !== details.id)];
        this.activateTicket(details);
        this.isLoading = false;
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load the linked ticket.');
        this.isLoading = false;
      }
    });
  }

  private activateTicket(ticket: SupportTicket): void {
    this.selectedTicket = ticket;
    this.assignedUserId = this.isDealerChallan(ticket) && ticket.approval?.status === 'Pending'
      ? ''
      : ticket.assignedUser?.userId ?? '';
    this.statusUpdate = this.statusOptions(ticket)[0] ?? ticket.status;
    this.statusNote = '';
    this.reopenReason = '';
    this.editTicketDetails = false;
    this.ticketReply = '';
    this.activityFiles = [];
    this.employeeRemark = '';
    this.superiorQuestion = '';
    this.supportQuestion = '';
    this.loadActivityRecipients(ticket);
    this.assignmentOptions = null;
    if (this.canManageAssignment(ticket) || this.canDecideApproval(ticket))
      this.loadAssignmentOptions(ticket.id);
    this.ticketsApi.markRead(ticket.id).subscribe({
      next: () => {
        ticket.hasUnreadUpdates = false;
        ticket.unreadActivityCount = 0;
        if (this.selectedTicket?.id === ticket.id) {
          this.selectedTicket.unreadActivityCount = 0;
        }
        const listedTicket = this.tickets.find(item => item.id === ticket.id);
        if (listedTicket) {
          listedTicket.hasUnreadUpdates = false;
          listedTicket.unreadActivityCount = 0;
        }
      },
      error: error => console.error('Unable to mark ticket as read.', error)
    });
  }

  historyEventLabel(eventType: string): string {
    return eventType.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  }

  private loadAssignmentOptions(ticketId: string): void {
    this.assignmentOptionsLoading = true;
    this.ticketsApi.getAssignmentOptions(ticketId).subscribe({
      next: options => {
        if (this.selectedTicket?.id !== ticketId) {
          this.assignmentOptionsLoading = false;
          return;
        }
        this.assignmentOptions = options;
        this.assignmentOptionsLoading = false;
      },
      error: error => {
        this.assignmentOptionsLoading = false;
        this.errorMessage = this.errorText(error, 'Could not load eligible ticket assignees.');
      }
    });
  }

  isEligibleAssignee(userId: string): boolean {
    return this.assignmentOptions?.users.some(user => user.userId === userId) ?? false;
  }

  assignTicket(ticket: SupportTicket): void {
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.assignTicket(ticket.id, this.assignedUserId || null).subscribe({
      next: response => {
        this.refreshAfterAction('Ticket assigned.');
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not assign this ticket.')
    });
  }

  changeStatus(ticket: SupportTicket): void {
    if (this.statusUpdate === 'Rejected' && !this.statusNote.trim()) {
      this.errorMessage = 'Enter a reason before rejecting this ticket.';
      return;
    }
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.updateStatus(ticket.id, this.statusUpdate, this.statusNote.trim() || null).subscribe({
      next: response => {
        this.refreshAfterAction(`Ticket status changed to ${this.statusUpdate}.`);
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not update ticket status.')
    });
  }

  canRequestApproval(ticket: SupportTicket): boolean {
    return !this.isDealerChallan(ticket) &&
      this.isSupportAgent && !this.isEmployee && ticket.approval?.status !== 'Pending';
  }

  canDecideApproval(ticket: SupportTicket): boolean {
    const approval = ticket.approval;
    if (approval?.status !== 'Pending') return false;
    if (this.isDealerChallan(ticket))
      return approval.currentApproverUserId === this.storage.getUserId();
    return this.isAdmin || (!this.isEmployee &&
      approval.currentApproverUserId === this.storage.getUserId());
  }

  requestApproval(ticket: SupportTicket): void {
    const reason = this.approvalReason.trim();
    if (!reason) {
      this.errorMessage = 'Enter a reason for the approval request.';
      return;
    }
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.requestApproval(ticket.id, reason).subscribe({
      next: response => {
        this.approvalReason = '';
        this.refreshAfterAction('Approval request sent; ticket work can continue.');
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not request approval.')
    });
  }

  decideApproval(ticket: SupportTicket, decision: 'Approved' | 'Rejected'): void {
    const note = this.approvalNote.trim();
    if (this.isDealerChallan(ticket) && decision === 'Rejected' && !note) {
      this.errorMessage = 'Enter a rejection reason for the Dealer Challan request.';
      return;
    }
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.decideApproval(
      ticket.id,
      decision,
      note || null,
      this.isDealerChallan(ticket) && decision === 'Approved' ? this.assignedUserId || null : null
    ).subscribe({
      next: response => {
        this.approvalNote = '';
        this.refreshAfterAction(
          decision === 'Approved' ? 'Approval recorded.' : 'Approval request rejected.'
        );
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not save the approval decision.')
    });
  }

  statusOptions(ticket: SupportTicket): SupportTicketStatus[] {
    if (this.isDealerChallan(ticket)) return [];
    switch (ticket.status) {
      case 'New':
        return ['Accepted', 'Rejected'];
      case 'Open':
        return ['Rejected'];
      case 'Assigned':
      case 'Accepted':
        return ['In Progress', 'Rejected'];
      case 'Reopened':
        return ['Rejected'];
      case 'In Progress':
        return ['Resolved', 'Rejected'];
      default:
        return [];
    }
  }

  ticketStatusLabel(status: string): string {
    return status === 'Completed' ? 'Resolved' : status;
  }

  canDealerClose(ticket: SupportTicket): boolean {
    return !this.isDealerChallan(ticket) && !this.isAdmin && !this.isSupportAgent &&
      (ticket.status === 'Open' || ticket.status === 'Assigned');
  }

  canEditTicket(ticket: SupportTicket): boolean {
    return !this.isDealerChallan(ticket) && (this.isAdmin || (this.isDealer && ticket.status === 'Open'));
  }

  beginTicketEdit(ticket: SupportTicket): void {
    this.editedContactPersonName = ticket.contactPersonName;
    this.editedContactPersonMobile = ticket.contactPersonMobile;
    this.editedRemarks = ticket.remarks;
    this.editTicketDetails = true;
  }

  cancelTicketEdit(): void {
    this.editTicketDetails = false;
  }

  saveTicketDetails(ticket: SupportTicket): void {
    const contactPersonName = this.editedContactPersonName.trim();
    const contactPersonMobile = this.editedContactPersonMobile.trim();
    if (!contactPersonName || !contactPersonMobile) {
      this.errorMessage = 'Enter a contact person and mobile number before saving.';
      return;
    }

    this.isSaving = true;
    this.errorMessage = '';
    this.ticketsApi.updateTicketDetails(ticket.id, {
      contactPersonName,
      contactPersonMobile,
      remarks: this.editedRemarks.trim()
    }).subscribe({
      next: updated => {
        this.isSaving = false;
        this.selectedTicket = updated;
        this.tickets = this.tickets.map(item => item.id === updated.id ? updated : item);
        this.editTicketDetails = false;
        this.showSuccessMessage('Ticket details updated.');
      },
      error: error => this.actionFailed(error, 'Could not update ticket details.')
    });
  }

  closeTicket(ticket: SupportTicket): void {
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.closeTicket(ticket.id, null).subscribe({
      next: response => {
        this.refreshAfterAction('Ticket closed.');
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not close this ticket.')
    });
  }

  canUpdateTicket(ticket: SupportTicket): boolean {
    return !this.isDealerChallan(ticket) && (this.isAdmin || (!this.isEmployee &&
      ticket.assignedUser?.userId === this.storage.getUserId()));
  }

  isDealerChallan(ticket: SupportTicket): boolean {
    return ticket.category.toLowerCase() === 'services' &&
      ticket.subcategory.toLowerCase() === 'dc info';
  }

  canManageAssignment(ticket: SupportTicket): boolean {
    return this.isAdmin && !this.isDealerChallan(ticket);
  }

  loadActivityRecipients(ticket: SupportTicket): void {
    if (!this.canAskZsm && !this.isEmployee && !this.isSupportAgent) return;
    this.activityRecipients = [];
    this.selectedActivityRecipientIds = [];
    this.supportQuestionRecipientIds = [];
    this.ticketsApi.getActivityRecipients(ticket.id, this.canAskZsm).subscribe({
      next: recipients => {
        if (this.selectedTicket?.id !== ticket.id) return;
        this.activityRecipients = recipients;
      },
      error: error => {
        if (this.selectedTicket?.id === ticket.id) {
          this.errorMessage = this.errorText(error, 'Could not load reporting contacts.');
        }
      }
    });
  }

  saveEmployeeRemark(ticket: SupportTicket): void {
    this.saveActivity(ticket, 'EmployeeRemark', this.employeeRemark, [], 'Remark saved.');
  }

  askSuperior(ticket: SupportTicket): void {
    this.saveActivity(
      ticket,
      'AskSuperior',
      this.superiorQuestion,
      this.selectedActivityRecipientIds,
      'Remark sent to the selected reporting managers.'
    );
  }

  toggleActivityRecipient(userId: string, selected: boolean): void {
    this.selectedActivityRecipientIds = selected
      ? [...new Set([...this.selectedActivityRecipientIds, userId])]
      : this.selectedActivityRecipientIds.filter(id => id !== userId);
  }

  askZsm(ticket: SupportTicket): void {
    this.saveActivity(
      ticket,
      'SupportQuestion',
      this.supportQuestion,
      this.supportQuestionRecipientIds,
      'Remark sent to the selected reporting contacts.'
    );
  }

  replyToTicket(ticket: SupportTicket): void {
    this.saveActivity(ticket, 'TicketReply', this.ticketReply, [], 'Reply sent.');
  }

  toggleSupportQuestionRecipient(userId: string, selected: boolean): void {
    this.supportQuestionRecipientIds = selected
      ? [...new Set([...this.supportQuestionRecipientIds, userId])]
      : this.supportQuestionRecipientIds.filter(id => id !== userId);
  }

  closeRecipientDropdown(dropdown: HTMLDetailsElement): void {
    dropdown.open = false;
  }

  private saveActivity(
    ticket: SupportTicket,
    activityType: SupportTicketActivityType,
    message: string,
    recipientUserIds: string[],
    successMessage: string
  ): void {
    if (!message.trim()) {
      this.errorMessage = 'Enter a message before saving.';
      return;
    }
    if (activityType !== 'EmployeeRemark' && !recipientUserIds.length) {
      this.errorMessage = 'Select at least one recipient.';
      return;
    }
    this.isSaving = true;
    this.errorMessage = '';
    this.clearNotificationResult();
    this.ticketsApi.addActivity(
      ticket.id, activityType, message.trim(), recipientUserIds, this.activityFiles
    ).subscribe({
      next: response => {
        this.isSaving = false;
        this.showSuccessMessage(successMessage);
        this.showNotificationResult(response.notification);
        response.ticket.hasUnreadUpdates = false;
        response.ticket.unreadActivityCount = 0;
        this.selectedTicket = response.ticket;
        this.tickets = this.tickets.map(item =>
          item.id === response.ticket.id ? response.ticket : item);
        if (activityType === 'EmployeeRemark') this.employeeRemark = '';
        if (activityType === 'TicketReply') this.ticketReply = '';
        if (activityType === 'AskSuperior') {
          this.superiorQuestion = '';
          this.selectedActivityRecipientIds = [];
        }
        if (activityType === 'SupportQuestion') {
          this.supportQuestion = '';
          this.supportQuestionRecipientIds = [];
        }
        this.activityFiles = [];
        this.ticketsApi.markRead(ticket.id).subscribe({
          error: error => console.error('Unable to mark ticket as read.', error)
        });
      },
      error: error => this.actionFailed(error, 'Could not save this ticket update.')
    });
  }

  reopen(ticket: SupportTicket): void {
    if (!this.reopenReason.trim()) {
      this.errorMessage = 'Enter a short reason before reopening this ticket.';
      return;
    }
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.reopenTicket(ticket.id, this.reopenReason.trim()).subscribe({
      next: response => {
        this.refreshAfterAction('Ticket reopened.');
        this.showNotificationResult(response.notification);
      },
      error: error => this.actionFailed(error, 'Could not reopen this ticket.')
    });
  }

  openAttachmentPreview(
    ticket: SupportTicket,
    attachment: SupportTicketAttachment,
    index: number
  ): void {
    this.closeAttachmentPreview();
    const requestId = ++this.attachmentPreviewRequestId;
    this.attachmentPreviewLoading = true;
    this.attachmentPreviewTitle = `Attachment ${index + 1}`;
    this.ticketsApi.downloadAttachment(ticket.id, attachment.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (requestId !== this.attachmentPreviewRequestId) {
          URL.revokeObjectURL(url);
          return;
        }

        this.attachmentPreview = {
          fileName: attachment.fileName,
          blob,
          url,
          safeUrl: this.sanitizer.bypassSecurityTrustResourceUrl(url),
          kind: this.attachmentPreviewKind(blob.type || attachment.contentType, attachment.fileName)
        };
        this.attachmentPreviewLoading = false;
      },
      error: error => {
        if (requestId === this.attachmentPreviewRequestId) {
          this.attachmentPreviewLoading = false;
          this.attachmentPreviewError = this.errorText(error, 'Could not open the attachment.');
        }
      }
    });
  }

  closeAttachmentPreview(): void {
    this.attachmentPreviewRequestId++;
    this.attachmentPreviewLoading = false;
    this.attachmentPreviewError = '';
    if (this.attachmentPreview) {
      URL.revokeObjectURL(this.attachmentPreview.url);
      this.attachmentPreview = null;
    }
  }

  downloadPreviewAttachment(): void {
    if (!this.attachmentPreview) {
      return;
    }

    const anchor = document.createElement('a');
    anchor.href = this.attachmentPreview.url;
    anchor.download = this.attachmentPreview.fileName;
    anchor.click();
  }

  private attachmentPreviewKind(contentType: string, fileName: string): AttachmentPreviewKind {
    const type = contentType.toLowerCase();
    const name = fileName.toLowerCase();
    if (type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp)$/i.test(name)) {
      return 'image';
    }
    if (type.startsWith('video/') || /\.(mp4|m4v|mov|avi|mkv|webm)$/i.test(name)) {
      return 'video';
    }
    if (type === 'application/pdf' || name.endsWith('.pdf')) {
      return 'pdf';
    }
    return 'other';
  }

  private normalizeLocationName(value: string): string {
    return value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private refreshAfterAction(message: string): void {
    this.isSaving = false;
    this.selectedTicket = null;
    this.showSuccessMessage(message);
    this.errorMessage = '';
    this.loadTickets();
  }

  dismissSuccessMessage(): void {
    this.clearSuccessMessageTimeout();
    this.successMessage = '';
  }

  private showSuccessMessage(message: string): void {
    this.clearSuccessMessageTimeout();
    this.successMessage = message;
    this.successMessageTimeout = setTimeout(() => {
      this.successMessage = '';
      this.successMessageTimeout = null;
    }, 5000);
  }

  private clearSuccessMessageTimeout(): void {
    if (this.successMessageTimeout !== null) {
      clearTimeout(this.successMessageTimeout);
      this.successMessageTimeout = null;
    }
  }

  private actionFailed(error: any, fallback: string): void {
    this.isSaving = false;
    this.errorMessage = this.errorText(error, fallback);
  }

  private resetForm(): void {
    this.selectedCategory = '';
    this.selectedSubCategory = '';
    this.selectedLocationCode = '';
    this.selectedPriority = '';
    this.selectedTeamName = '';
    this.remarks = '';
    this.contactPersonName = '';
    this.contactPersonMobile = '';
    this.contactPopupError = '';
    this.showContactPopup = false;
    this.selectedFiles = [];
  }

  private showNotificationResult(notification?: SupportTicketNotification | null): void {
    if (!notification) return;
    this.notificationStatus = notification.status;
    this.notificationMessage = notification.message || (
      notification.status === 'sent'
        ? `Email notification sent to ${notification.sentCount} recipient(s).`
        : notification.status === 'notConfigured'
          ? 'The ticket was saved, but no valid email recipient could be notified.'
          : notification.status === 'failed'
            ? 'The ticket was saved, but email delivery failed.'
            : notification.status === 'notSent'
              ? 'No email notification was sent.'
              : 'Ticket notification status is unavailable.'
    );
  }

  private clearNotificationResult(): void {
    this.notificationMessage = '';
    this.notificationStatus = '';
  }

  private errorText(error: any, fallback: string): string {
    const body = error?.error;
    if (typeof body === 'string' && body.trim()) return body;
    const message = body?.message || body?.detail || body?.title;
    if (message) return message;
    if (error?.status === 0) return `${fallback} The API could not be reached.`;
    if (error?.status) return `${fallback} (HTTP ${error.status}${error.statusText ? ` ${error.statusText}` : ''}).`;
    return fallback;
  }

  notificationMessage = '';
  notificationStatus = '';
}
