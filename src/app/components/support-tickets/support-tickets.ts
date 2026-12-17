import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { forkJoin, Subscription } from 'rxjs';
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
  ApplicationPermissionOption,
  ApplicationPermissionRequest
} from './support-ticket.model';
import { SupportTicketService } from './support-ticket.service';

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
  imports: [CommonModule, FormsModule],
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
  assignmentOptions: SupportTicketAssignmentOptions | null = null;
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
  isSupportAgent = false;
  isLoading = false;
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

  constructor(
    private readonly ticketsApi: SupportTicketService,
    private readonly storage: StorageService,
    private readonly route: ActivatedRoute,
    private readonly sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.pendingTicketId = this.route.snapshot.queryParamMap.get('ticketId');
    this.ticketRouteSubscription = this.route.queryParamMap.subscribe(params => {
      const ticketId = params.get('ticketId');
      if (!ticketId || ticketId === this.pendingTicketId) return;
      this.pendingTicketId = ticketId;
      if (this.lookup) this.openLinkedTicket(ticketId);
    });
    const role = (this.storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = role === 'admin' || role === 'superadmin';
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
      !['Completed', 'Rejected', 'Closed'].includes(ticket.status)
    ).length;
  }

  get canCreateTicket(): boolean {
    return !this.isAdmin && !this.isSupportAgent && !!this.lookup?.dealer;
  }

  toggleCreateForm(): void {
    if (this.showCreateForm) {
      this.showCreateForm = false;
      this.showContactPopup = false;
      return;
    }

    this.resetForm();
    this.errorMessage = '';
    this.dismissSuccessMessage();
    this.clearNotificationResult();
    this.showCreateForm = true;
  }

  loadPage(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.ticketsApi.getLookups().subscribe({
      next: lookup => {
        this.lookup = lookup;
        this.isSupportAgent = lookup.isSupportAgent;
        this.loadApplicationPermissionWorkflow();
        const selectedLocationIsValid = this.ticketLocations.some(
          location => location.locationCode === this.selectedLocationCode
        );
        if (!selectedLocationIsValid) {
          this.selectedLocationCode = this.ticketLocations.length === 1
            ? this.ticketLocations[0].locationCode
            : '';
        }
        this.loadTickets();
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load ticketing information.');
        this.isLoading = false;
      }
    });
  }

  loadTickets(): void {
    this.isLoading = true;
    this.ticketsApi.getTickets(1, this.pageSize).subscribe({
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
    if (!this.isSupportAgent && !this.isAdmin) return;

    this.permissionLoading = true;
    this.permissionErrorMessage = '';
    if (this.isSupportAgent) {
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
    this.ticketsApi.getTickets(nextPage, this.pageSize).subscribe({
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
        this.showCreateForm = false;
        this.showContactPopup = false;
        this.showSuccessMessage(`Ticket ${response.ticket.ticketNumber} was submitted.`);
        this.notificationMessage = '';
        this.notificationStatus = '';
        this.showNotificationResult(response.notification);
        this.resetForm();
        this.loadTickets();
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = this.errorText(error, 'Ticket submission failed. Please try again.');
      }
    });
  }

  selectTicket(ticket: SupportTicket): void {
    this.errorMessage = '';
    if (this.selectedTicket?.id === ticket.id) {
      this.selectedTicket = null;
      this.assignmentOptions = null;
      this.assignmentOptionsLoading = false;
      return;
    }

    this.selectedTicket = ticket;
    this.assignmentOptions = null;
    this.assignmentOptionsLoading = false;
    this.assignedUserId = ticket.assignedUser?.userId ?? '';
    this.statusUpdate = this.statusOptions(ticket)[0] ?? ticket.status;
    this.statusNote = '';
    this.reopenReason = '';
    this.ticketsApi.getTicketById(ticket.id).subscribe({
      next: details => {
        if (this.selectedTicket?.id !== ticket.id) return;
        this.activateTicket(details);
      },
      error: error => {
        if (this.selectedTicket?.id === ticket.id) {
          this.errorMessage = this.errorText(error, 'Could not load ticket details.');
        }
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

    this.ticketsApi.getTicketById(ticketId).subscribe({
      next: details => {
        this.tickets = [details, ...this.tickets.filter(ticket => ticket.id !== details.id)];
        this.activateTicket(details);
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load the linked ticket.');
      }
    });
  }

  private activateTicket(ticket: SupportTicket): void {
    this.selectedTicket = ticket;
    this.assignedUserId = ticket.assignedUser?.userId ?? '';
    this.statusUpdate = this.statusOptions(ticket)[0] ?? ticket.status;
    this.statusNote = '';
    this.reopenReason = '';
    if (this.isAdmin) this.loadAssignmentOptions(ticket.id);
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
    return this.isSupportAgent && ticket.approval?.status !== 'Pending';
  }

  canDecideApproval(ticket: SupportTicket): boolean {
    const approval = ticket.approval;
    return approval?.status === 'Pending' &&
      (this.isAdmin || approval.currentApproverUserId === this.storage.getUserId());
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
    this.isSaving = true;
    this.clearNotificationResult();
    this.ticketsApi.decideApproval(ticket.id, decision, this.approvalNote.trim() || null).subscribe({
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
        return ['Completed'];
      default:
        return [];
    }
  }

  canDealerClose(ticket: SupportTicket): boolean {
    return !this.isAdmin && !this.isSupportAgent &&
      (ticket.status === 'Open' || ticket.status === 'Assigned');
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
    return this.isAdmin || ticket.assignedUser?.userId === this.storage.getUserId();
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
