//BAPL_DMS_Angular\src\app\layouts\topbar\topbar.component.ts
import { Component, OnInit, OnDestroy, EventEmitter, Output, Inject, ViewChild, TemplateRef, DOCUMENT, PLATFORM_ID, NgZone, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

//Logout
import { AuthenticationService } from '../../core/services/auth.service';
import { NavigationEnd, Router } from '@angular/router';

// Language
import { CookieService } from 'ngx-cookie-service';
import { LanguageService } from '../../core/services/language.service';
import { TranslateService } from '@ngx-translate/core';
import { NgbDropdown, NgbDropdownModule, NgbModal, NgbModalRef, NgbNavModule, NgbAccordionItem } from '@ng-bootstrap/ng-bootstrap';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SimplebarAngularModule } from 'simplebar-angular';
import { MenuService } from '../../core/services/menu-service';
import Swal from 'sweetalert2';
import { saleInvoice } from './data';
import { filter, firstValueFrom, forkJoin, map, Observable, of, shareReplay, Subscription } from 'rxjs';
import { LoaderService } from '../../core/services/loader';
import { InvoiceDetail } from '../../dialogs/invoice-detail/invoice-detail';
import { StorageService } from '../../core/services/storage';
import { LotInspectionService } from '../../core/services/lotinspectionservice';
import { ToastService } from '../../shared/toaster/toast-service';
import { VehicleInwardService } from '../../core/services/vehicle-inwardservice';
import { PartsInwardService } from '../../core/services/partsinwardservice';
import { PartInward } from '../../components/part-inward/part-inward';
import { NotificationService } from '../../core/services/notification-service';
import { LocalPartsService, formatPartsD2DBillNo } from '../../core/services/local-parts.service';
import { DealerService } from '../../core/services/dealer-service';
import { SupportTicketService } from '../../components/support-tickets/support-ticket.service';
import { SupportTicketNotificationItem } from '../../components/support-tickets/support-ticket.model';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { RolewiseMenuService } from '../../core/services/rolewisemenu-service';
import { BgemployeeMasterService } from '../../core/services/bgemployee-master.service';
/** One page the topbar search can open. */
interface SearchHit { key: string; id: number | null; label: string; link: string; module: string | null; parent: string | null; }
interface MappedDealer { dealerCode: string; dealerName: string; }
interface MappedHierarchyEmployee {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designationName?: string | null;
  departmentName?: string | null;
  level: number;
  isCurrentEmployee?: boolean;
  dealers?: MappedDealer[];
}
interface MappedHierarchyRow { employee: MappedHierarchyEmployee; dealers: MappedDealer[]; }

@Component({
  selector: 'app-topbar',
  templateUrl: './topbar.component.html',
  styleUrls: ['./topbar.component.scss'],
  imports: [
    CommonModule,
    NgbNavModule,
    FormsModule,
    ReactiveFormsModule,
    SimplebarAngularModule,
    NgbDropdownModule],
  standalone: true
})
export class TopbarComponent implements OnInit, OnDestroy {
  partsInward: any[] = [];
  vehicleInward: any[] = [];
  d2dNotificationList: any[] = [];
  partsD2DNotifications: any[] = [];
  invoiceNotifications: any[] = [];
  partsNotifications: any[] = [];
  ebwNotifications: any[] = [];
  saleInvoice: any[] = [];
  element: any;
  mode: string | undefined;
  @Output() mobileMenuButtonClicked = new EventEmitter();
  flagvalue: any;
  valueset: any;
  countryName: any;
  cookieValue: any;
  userData: any;
  total = 0;
  totalNotify: number = 0;
  newNotify: number = 0;
  readNotify: number = 0;
  isDropdownOpen = false;
  lastLoginDate$: Observable<string>;
  @ViewChild('removenotification') removenotification !: TemplateRef<any>;
  notifyId: any;
  unReadInwards: number = 0;
  public selectedOption: string = 'ShowRoom';
  dealerCode: string = '';

  isAdminOrSuperAdmin = false;
  isDealer = false;
  removeInvoiceNo = '';
  deletingInvoice = false;
  removeD2DInvoiceNo = '';
  deletingD2DInvoice = false;
  removeEbwInvoiceNo = '';
  deletingEbwInvoice = false;
  removePartD2DInvoiceNo = '';
  deletingPartD2DInvoice = false;
  removePartInvoiceNo = '';
  deletingPartInvoice = false;
  supportTicketToasts: SupportTicketNotificationItem[] = [];
  supportTicketUnreadCount = 0;
  supportTicketNotifications: SupportTicketNotificationItem[] = [];
  private supportTicketNotificationTimer: number | undefined;
  private supportTicketNotificationPolling = false;
  private supportTicketNotificationsInitialized = false;
  private supportTicketActivitySnapshot = new Map<string, string>();
  private supportTicketToastTimers = new Map<string, number>();
  private ticketMarkedReadSubscription?: Subscription;

  menuList: any[] = [];
  searchResults: SearchHit[] = [];
  searchTerm = '';
  searchOpen = false;
  searchLoading = false;
  searchMore = false;
  searchError = '';
  activeIndex = -1;
  private static readonly MAX_SEARCH_RESULTS = 15;
  private searchRightsLoaded = false;
  private searchRightsPromise?: Promise<void>;
  private searchAllowedSubMenuIds: Set<number> | null = null;

  constructor(
    @Inject(DOCUMENT) private document: any,
    @Inject(PLATFORM_ID) private platformId: object,
    public languageService: LanguageService,
    private modalService: NgbModal,
    public _cookiesService: CookieService,
    public translate: TranslateService,
    private authService: AuthenticationService,
    private router: Router,
    private menuService: MenuService,
    private vehicleInwardService: VehicleInwardService,
    private loader: LoaderService,
    private storageService: StorageService,
    private lotInspectionService: LotInspectionService,
    private toastService: ToastService,
    private partInwardService: PartsInwardService,
    private notificationService: NotificationService,
    private localPartsService: LocalPartsService,
    private supportTicketService: SupportTicketService,
    private menuAccessService: MenuAccessService,
    private rolewiseMenuService: RolewiseMenuService
  ) { }

  // Reporting hierarchy and assigned-dealer Mapping popup.
  private dealerService = inject(DealerService);
  private bgEmployeeService = inject(BgemployeeMasterService);
  private ngZone = inject(NgZone);
  mappedDealersLoading = false;
  mappedDealersError = '';
  mappedDealerSearch = '';
  selectedCommandoEmployeeId = '';
  mappedHierarchyRows: MappedHierarchyRow[] = [];
  pagedMappedHierarchyRows: MappedHierarchyRow[] = [];
  readonly mappedHierarchyPageSize = 25;
  mappedHierarchyPage = 1;
  mappedHierarchyDealerCount = 0;
  mappedHierarchyFilteredDealerCount = 0;
  mappedCommandoOptions: MappedHierarchyEmployee[] = [];
  private mappedHierarchyRoleRows: MappedHierarchyEmployee[] = [];
  mappedHierarchyLoaded = false;
  private dealerNames = new Map<string, string>();
  private fallbackDealerCodes: string[] = [];
  private dealerLookupStarted = false;
  private dealerLookupFailed = false;
  private mappingModalRef?: NgbModalRef;
  private mappingModalOpening = false;

  openMappedDealers(content: TemplateRef<unknown>, dropdown: NgbDropdown, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    dropdown.close();
    if (this.mappingModalRef || this.mappingModalOpening) return;

    this.mappedDealerSearch = '';
    this.selectedCommandoEmployeeId = '';
    this.mappedDealersError = '';
    this.mappedHierarchyPage = 1;
    this.mappingModalOpening = true;

    setTimeout(() => {
      this.ngZone.run(() => {
        try {
          const modalRef = this.modalService.open(content, {
            centered: true,
            size: 'lg',
            animation: false,
            backdrop: true,
            keyboard: true,
            windowClass: 'tb-md-modal-window',
            backdropClass: 'tb-md-modal-backdrop',
            container: 'body'
          });
          this.mappingModalRef = modalRef;
          this.mappingModalOpening = false;
          modalRef.result.then(
            () => this.releaseMappingModal(modalRef),
            () => this.releaseMappingModal(modalRef)
          );

          requestAnimationFrame(() => requestAnimationFrame(() => {
            if (this.mappingModalRef === modalRef) {
              this.ngZone.run(() => this.loadMappedDealers());
            }
          }));
        } catch (error) {
          this.mappingModalOpening = false;
          console.error('Could not open the Mapping dialog', error);
          void Swal.fire({
            icon: 'error',
            title: 'Mapping',
            text: 'Unable to open the Mapping window. Please refresh and try again.'
          });
        }
      });
    }, 0);
  }

  private releaseMappingModal(modalRef: NgbModalRef): void {
    if (this.mappingModalRef === modalRef) {
      this.mappingModalRef = undefined;
    }
    this.mappingModalOpening = false;
  }

  private loadMappedDealers(): void {
    if (this.mappedHierarchyLoaded) {
      this.applyMappedHierarchyView();
      return;
    }
    if (this.mappedDealersLoading) return;

    if (this.isBgEmployeeLogin) {
      this.mappedDealersLoading = true;
      this.loadAssignedDealerFallback();
      this.bgEmployeeService.getMyReportingHierarchy().subscribe({
        next: (employees: MappedHierarchyEmployee[]) => {
          if (Array.isArray(employees) && employees.length) {
            const roleRows = this.getMappedHierarchyRoleRows(employees);
            if (roleRows.length) {
              this.mappedHierarchyRoleRows = roleRows;
              this.mappedCommandoOptions = roleRows
                .filter(employee => !employee.isCurrentEmployee &&
                  this.normalizeMappingRole(employee.designationName) === 'COMMANDO')
                .sort((left, right) =>
                  String(left.employeeName || '').localeCompare(String(right.employeeName || ''))
                );
              this.mappedHierarchyDealerCount = this.countUniqueMappedDealers(roleRows);
              this.mappedHierarchyLoaded = true;
              this.applyMappedHierarchyView();
            } else {
              this.mappedDealersError = this.getFallbackHierarchyMessage(
                'No reporting hierarchy records matched your role. Showing your assigned dealers.'
              );
            }
          } else {
            this.mappedDealersError = this.getFallbackHierarchyMessage(
              'No reporting hierarchy records were returned. Showing your assigned dealers.'
            );
          }
          this.mappedDealersLoading = false;
        },
        error: (error: any) => {
          this.mappedDealersError = this.getHierarchyErrorMessage(error);
          this.mappedDealersLoading = false;
        }
      });
      return;
    }

    if (this.dealerNames.size) return;
    this.mappedDealersLoading = true;
    // the API only returns this user's own (mapped) dealers
    this.dealerService.getDealerDropdown(null).subscribe({
      next: (res: any) => {
        (res?.data || []).forEach((d: any) =>
          this.dealerNames.set(this.normalizeDealerCode(d.dealerCode), d.dealerName || '')
        );
        this.mappedDealersLoading = false;
      },
      error: () => {
        this.mappedDealersError = 'Could not load mapped dealers. Please try again.';
        this.mappedDealersLoading = false;
      }
    });
  }

  private loadAssignedDealerFallback(): void {
    if (this.dealerLookupStarted) return;

    this.dealerLookupStarted = true;
    this.dealerLookupFailed = false;
    const assignedCodes = new Set(this.profileCodes.map(code => this.normalizeDealerCode(code)));
    this.dealerService.getDealerDropdown(null).subscribe({
      next: (res: any) => {
        const dealers = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const fallbackCodes = new Map<string, string>();

        for (const dealer of dealers) {
          const code = String(dealer?.dealerCode || '').trim();
          const normalizedCode = this.normalizeDealerCode(code);
          if (!normalizedCode || (assignedCodes.size && !assignedCodes.has(normalizedCode))) continue;
          this.dealerNames.set(normalizedCode, String(dealer?.dealerName || ''));
          if (!assignedCodes.size) fallbackCodes.set(normalizedCode, code);
        }

        if (!assignedCodes.size) {
          this.fallbackDealerCodes = [...fallbackCodes.values()];
        }
      },
      error: () => {
        this.dealerLookupFailed = true;
        this.dealerLookupStarted = false;
        if (!this.mappedDealersLoading && this.mappedDealersError) {
          this.mappedDealersError += ' Assigned dealer names could not be loaded.';
        }
      }
    });
  }

  private getHierarchyErrorMessage(error: any): string {
    const message = error?.name === 'TimeoutError'
      ? 'The reporting hierarchy request timed out.'
      : `Could not load your reporting hierarchy${error?.status ? ` (HTTP ${error.status})` : ''}.`;
    return this.getFallbackHierarchyMessage(`${message} Showing your assigned dealers.`);
  }

  private getFallbackHierarchyMessage(message: string): string {
    return `${message}${this.dealerLookupFailed ? ' Assigned dealer names could not be loaded.' : ''}`;
  }

  private countUniqueMappedDealers(rows: MappedHierarchyEmployee[]): number {
    const dealerCodes = new Set<string>();
    for (const employee of rows) {
      for (const dealer of employee.dealers || []) {
        const code = this.normalizeDealerCode(dealer.dealerCode);
        if (code) dealerCodes.add(code);
      }
    }
    return dealerCodes.size;
  }

  goDashboard(): void {
    this.router.navigate(['/']);
  }

  get mappedDealerBadgeCount(): number {
    if (!this.isBgEmployeeLogin) return this.profileCodes.length;
    return this.mappedHierarchyLoaded
      ? this.mappedHierarchyDealerCount
      : this.getFallbackDealerCodes().length;
  }

  get mappedDealerRows(): { code: string; name: string }[] {
    const q = this.mappedDealerSearch.trim().toLowerCase();
    return this.getFallbackDealerCodes()
      .map(code => ({
        code,
        name: String(this.dealerNames.get(this.normalizeDealerCode(code)) || '')
      }))
      .filter(r => !q || `${r.code} ${r.name}`.toLowerCase().includes(q));
  }

  private getFallbackDealerCodes(): string[] {
    const codes = this.profileCodes.length ? this.profileCodes : this.fallbackDealerCodes;
    const uniqueCodes = new Map<string, string>();
    for (const code of codes) {
      const normalizedCode = this.normalizeDealerCode(code);
      if (normalizedCode && !uniqueCodes.has(normalizedCode)) {
        uniqueCodes.set(normalizedCode, code);
      }
    }
    return [...uniqueCodes.values()];
  }

  private normalizeDealerCode(dealerCode: unknown): string {
    return String(dealerCode ?? '').trim().toUpperCase();
  }

  applyMappedHierarchyView(): void {
    const query = this.mappedDealerSearch.trim().toLowerCase();
    const selectedCommando = this.selectedCommandoEmployeeId;
    this.mappedHierarchyRows = this.mappedHierarchyRoleRows
      .filter(employee => !selectedCommando || String(employee.employeeId) === selectedCommando)
      .map(employee => {
        const employeeMatches = !query ||
          `${employee.employeeCode || ''} ${employee.employeeName || ''} ${employee.designationName || ''} ${employee.departmentName || ''}`
            .toLowerCase().includes(query);
        const dealers = employee.dealers || [];
        const matchingDealers = employeeMatches
          ? dealers
          : dealers.filter((dealer: any) =>
            `${dealer.dealerCode || ''} ${dealer.dealerName || ''}`.toLowerCase().includes(query));
        return { employee, dealers: matchingDealers, employeeMatches };
      })
      .filter(row => row.employeeMatches || row.dealers.length > 0)
      .map(({ employee, dealers }) => ({ employee, dealers }));
    this.mappedHierarchyFilteredDealerCount = this.countUniqueMappedDealers(
      this.mappedHierarchyRows.map(row => ({ ...row.employee, dealers: row.dealers }))
    );
    this.mappedHierarchyPage = 1;
    this.updateMappedHierarchyPage();
  }

  updateMappedDealerSearch(search: string): void {
    this.mappedDealerSearch = search;
    this.applyMappedHierarchyView();
  }

  updateSelectedCommando(employeeId: string): void {
    this.selectedCommandoEmployeeId = employeeId;
    this.applyMappedHierarchyView();
  }

  changeMappedHierarchyPage(page: number): void {
    const pageCount = Math.ceil(this.mappedHierarchyRows.length / this.mappedHierarchyPageSize);
    if (page < 1 || page > pageCount) return;
    this.mappedHierarchyPage = page;
    this.updateMappedHierarchyPage();
  }

  private updateMappedHierarchyPage(): void {
    const start = (this.mappedHierarchyPage - 1) * this.mappedHierarchyPageSize;
    this.pagedMappedHierarchyRows = this.mappedHierarchyRows.slice(
      start,
      start + this.mappedHierarchyPageSize
    );
  }

  trackMappedEmployee(_index: number, row: MappedHierarchyRow): number {
    return row.employee.employeeId;
  }

  trackMappedDealer(_index: number, dealer: MappedDealer): string {
    return dealer.dealerCode;
  }

  private getMappedHierarchyRoleRows(employees: MappedHierarchyEmployee[]): MappedHierarchyEmployee[] {
    const currentEmployee = employees.find(employee => employee.isCurrentEmployee);
    const currentRole = this.normalizeMappingRole(
      this.userData?.employeeDesignation || currentEmployee?.designationName
    );
    const reportingRoles: Record<string, string[]> = {
      TSM: ['COMMANDO'],
      RSM: ['TSM', 'COMMANDO'],
      ZSM: ['RSM', 'TSM', 'COMMANDO'],
      VP: ['GENERALMANAGER', 'ZSM', 'RSM', 'TSM', 'COMMANDO'],
      GENERALMANAGER: ['ZSM', 'RSM', 'TSM', 'COMMANDO'],
      NATIONALHEAD: ['VP', 'GENERALMANAGER', 'ZSM', 'RSM', 'TSM', 'COMMANDO']
    };

    if (currentRole === 'COMMANDO') {
      return currentEmployee
        ? [currentEmployee]
        : employees.filter(employee =>
          this.normalizeMappingRole(employee.designationName) === 'COMMANDO'
        ).slice(0, 1);
    }

    const allowedRoles = reportingRoles[currentRole];

    return employees.filter(employee => {
      if (employee.isCurrentEmployee) {
        return (employee.dealers || []).length > 0;
      }
      const role = this.normalizeMappingRole(employee.designationName);
      return allowedRoles ? allowedRoles.includes(role) : true;
    });
  }

  // ---------- 26.11.2026 profile display (BG employees carry a comma list of dealer codes) ----------
  get isBgEmployeeLogin(): boolean {
    return !!this.userData?.bgEmployeeCode;
  }

  private normalizeMappingRole(designation: unknown): string {
    const role = String(designation ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (role.includes('NATIONALHEAD') || role.startsWith('NH') || role.endsWith('NH')) return 'NATIONALHEAD';
    if (role.includes('VICEPRESIDENT') || role.startsWith('VP') || role.endsWith('VP')) return 'VP';
    if (role.startsWith('GM') || role.includes('GENERALMANAGER')) return 'GENERALMANAGER';
    if (role.includes('COMMANDO')) return 'COMMANDO';
    if (role.includes('TSM') || role.includes('TERRITORYSALESMANAGER') || role === 'TERRITORYMANAGER') return 'TSM';
    if (role.includes('RSM') || role.includes('REGIONALSALESMANAGER') || role === 'REGIONALMANAGER') return 'RSM';
    if (role.includes('ZSM') || role.includes('ZONALSALESMANAGER') || role.includes('ZONESALESMANAGER') || role === 'ZONALMANAGER') return 'ZSM';
    return role;
  }

  get mappedHierarchyPageCount(): number {
    return Math.ceil(this.mappedHierarchyRows.length / this.mappedHierarchyPageSize);
  }

  get profileCodes(): string[] {
    const raw = (this.userData?.dealerCode || '').toString();
    return raw.split(',').map((c: string) => c.trim()).filter(Boolean);
  }
  get profileName(): string {
    const u = this.userData || {};
    if (u.isMagnemiteDealerEmployee && u.employeeName) {
      return String(u.employeeName).trim();
    }
    const isEmployee = this.storageService.isEmployeeLogin();
    if (!isEmployee && u.compName && this.profileCodes.length <= 1) return u.compName;
    if (isEmployee) {
      const employeeName = (u.employeeName || u.displayName || '').toString().trim();
      if (employeeName) return employeeName;
    }
    const mail = (u.email || u.userName || '').toString();
    const local = mail.split('@')[0] || '';
    // sajeed.khan -> Sajeed Khan
    const pretty = local.split(/[._-]+/).filter(Boolean).map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    return pretty || u.compName || 'User';
  }
  get profileInitial(): string {
    return (this.profileName || 'U').charAt(0).toUpperCase();
  }
  get profileSub(): string {
    if (this.userData?.isMagnemiteDealerEmployee) {
      return this.profileRole || 'Dealer Employee';
    }
    if (this.storageService.isEmployeeLogin()) {
      return this.profileRole || 'Employee';
    }
    return this.profileRole || this.userData?.role || '';
  }
  get profileRole(): string {
    const roles: string[] = this.userData?.roles?.length
      ? this.userData.roles
      : (this.userData?.role ? [this.userData.role] : []);
    if (roles.some(role => ['superadmin', 'admin', 'administrator']
      .includes((role || '').toString().trim().toLowerCase()))) {
      return roles.find(role => (role || '').toString().trim().toLowerCase() === 'superadmin')
        ? 'SuperAdmin'
        : roles.some(role => (role || '').toString().trim().toLowerCase() === 'admin')
          ? 'Admin'
          : 'Administrator';
    }

    const designation = (this.userData?.employeeDesignation ?? '').toString().trim();
    const department = (this.userData?.employeeDepartment ?? '').toString().trim();
    const designationAndDepartment = designation && department &&
      !designation.toLowerCase().includes(department.toLowerCase())
      ? `${designation} - ${department}`
      : designation || department;

    if (this.userData?.isMagnemiteDealerEmployee) {
      return designationAndDepartment;
    }
    if (this.storageService.isEmployeeLogin()) {
      return designationAndDepartment;
    }
    return roles.join(', ');
  }

  get profileDealerDetails(): string {
    const dealerName = String(this.userData?.compName ?? '').trim();
    const dealerCode = this.profileCodes.join(', ');
    return dealerName && dealerCode ? `${dealerName} (${dealerCode})` : dealerName || dealerCode;
  }

  get profileLocationDetails(): string {
    const savedDetails = String(this.userData?.employeeLocationDetails ?? '').trim();
    if (savedDetails) return savedDetails;
    const locationName = String(
      this.userData?.employeeLocationName ?? this.userData?.locationName ?? ''
    ).trim();
    const locationCode = String(
      this.userData?.employeeLocationCode ?? this.userData?.locationCode ?? ''
    ).trim();
    if (locationName && locationCode) return `${locationName} (${locationCode})`;
    return locationName || locationCode;
  }

  ngOnInit(): void {
    this.userData = this.authService.currentUserValue;
    const roles: string[] = Array.isArray(this.userData?.roles) && this.userData.roles.length
      ? this.userData.roles
      : (this.userData?.role ? [this.userData.role] : []);
    this.isDealer = roles.some((role: string) =>
      (role || '').toString().trim().toLowerCase() === 'dealer'
    );
    this.isAdminOrSuperAdmin = roles.some((r: string) =>
      ['superadmin', 'admin', 'administrator'].includes((r || '').toString().trim().toLowerCase())
    );

    if (!this.userData) {
      this.router.navigate(['/login']);
      return;
    }

    this.element = document.documentElement;

    this.lastLoginDate$ = of(this.userData.lastLoginDate).pipe(
      map(dateStr => {
        if (!dateStr) return '';
        const d = new Date(dateStr);

        const day = d.getDate().toString().padStart(2, '0');
        const month = (d.getMonth() + 1).toString().padStart(2, '0');
        const year = d.getFullYear();

        let hours = d.getHours();
        const minutes = d.getMinutes().toString().padStart(2, '0');

        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12; // 0 → 12 for midnight
        const hoursStr = hours.toString().padStart(2, '0');

        return `${day}/${month}/${year} ${hoursStr}:${minutes} ${ampm}`;
      })
    );

    this.dealerCode = this.storageService.getDealerCode();

    // Keep the selected module in sync with the sidebar while search can include every module.
    this.menuService.activeModule$.subscribe(module => {
      const option = this.moduleOptionFor(module);
      if (option) {
        this.selectedOption = option;
      }
      if (this.searchOpen) this.Search();
    });

    // 02.01.2027 notifications load in the background after the page has drawn (they used to run with the full-page
    // loader, twice the same vehicle-inward call - SuperAdmin / admin get every dealer's rows, so login looked hung)
    setTimeout(() => {
      this.getVehicleDispatchNotification(true);
      this.getPartsInwardNotification();
      this.getD2DVehicleNotification(true);
      this.getPartsD2DNotifications();
      this.getEbwNotifications();
    }, 800);
    if (isPlatformBrowser(this.platformId)) {
      this.ticketMarkedReadSubscription = this.supportTicketService.ticketMarkedRead$.subscribe(ticketId => {
        this.supportTicketNotifications = this.supportTicketNotifications
          .filter(notification => notification.ticketId !== ticketId);
        this.supportTicketUnreadCount = this.supportTicketNotifications.length;
        this.supportTicketActivitySnapshot.delete(ticketId);
      });
      this.refreshSupportTicketNotifications();
      this.supportTicketNotificationTimer = window.setInterval(
        () => this.refreshSupportTicketNotifications(),
        30000
      );
    }

    // Fetch Data
    this.saleInvoice = saleInvoice;

    this.notificationService.refreshPartsNotification.subscribe(() => {
      this.getPartsInwardNotification();
      this.getPartsD2DNotifications();
      this.getEbwNotifications();
    });

  }

  ngOnDestroy(): void {
    this.mappingModalRef?.dismiss('topbar destroyed');
    if (isPlatformBrowser(this.platformId)) {
      this.ticketMarkedReadSubscription?.unsubscribe();
      if (this.supportTicketNotificationTimer !== undefined) {
        window.clearInterval(this.supportTicketNotificationTimer);
      }
      this.supportTicketToastTimers.forEach(timer => window.clearTimeout(timer));
    }
  }

  private refreshSupportTicketNotifications(): void {
    if (this.supportTicketNotificationPolling) return;
    this.supportTicketNotificationPolling = true;

    this.supportTicketService.getNotifications().subscribe({
      next: notifications => {
        this.supportTicketNotifications = notifications ?? [];
        this.supportTicketUnreadCount = this.supportTicketNotifications.length;
        const nextSnapshot = new Map<string, string>();
        for (const notification of this.supportTicketNotifications) {
          const previousUpdatedAt = this.supportTicketActivitySnapshot.get(notification.ticketId);
          if (this.supportTicketNotificationsInitialized &&
              this.hasNewerTicketActivity(previousUpdatedAt, notification.updatedAt)) {
            this.showSupportTicketToast(notification);
          }
          nextSnapshot.set(notification.ticketId, notification.updatedAt);
        }

        this.supportTicketActivitySnapshot = nextSnapshot;
        this.supportTicketNotificationsInitialized = true;
        this.supportTicketNotificationPolling = false;
      },
      error: error => {
        this.supportTicketNotificationPolling = false;
        console.error('Unable to refresh support ticket notifications.', error);
      }
    });
  }

  private hasNewerTicketActivity(previousUpdatedAt: string | undefined, updatedAt: string): boolean {
    if (!previousUpdatedAt) return true;
    const previousTime = Date.parse(previousUpdatedAt);
    const currentTime = Date.parse(updatedAt);
    return Number.isFinite(previousTime) && Number.isFinite(currentTime)
      ? currentTime > previousTime
      : updatedAt !== previousUpdatedAt;
  }

  private showSupportTicketToast(notification: SupportTicketNotificationItem): void {
    const existingTimer = this.supportTicketToastTimers.get(notification.ticketId);
    if (existingTimer !== undefined) window.clearTimeout(existingTimer);

    this.supportTicketToasts = [
      notification,
      ...this.supportTicketToasts.filter(item => item.ticketId !== notification.ticketId)
    ];
    this.supportTicketToastTimers.set(
      notification.ticketId,
      window.setTimeout(() => this.dismissSupportTicketToast(notification.ticketId), 10000)
    );
  }

  dismissSupportTicketToast(ticketId: string): void {
    const timer = this.supportTicketToastTimers.get(ticketId);
    if (timer !== undefined) window.clearTimeout(timer);
    this.supportTicketToastTimers.delete(ticketId);
    this.supportTicketToasts = this.supportTicketToasts.filter(item => item.ticketId !== ticketId);
  }

  openSupportTicketToast(notification: SupportTicketNotificationItem): void {
    this.dismissSupportTicketToast(notification.ticketId);
    this.openSupportTicketNotification(notification);
  }

  openSupportTicketNotification(notification: SupportTicketNotificationItem): void {
    this.router.navigate(['/support/tickets'], {
      queryParams: { ticketId: notification.ticketId }
    });
  }


  /**
   * Toggle the menu bar when having mobile screen
   */
  toggleMobileMenu(event: any) {
    document.querySelector('.hamburger-icon')?.classList.toggle('open')
    event.preventDefault();
    this.mobileMenuButtonClicked.emit();
  }

  /**
   * Fullscreen method
   */
  fullscreen() {
    document.body.classList.toggle('fullscreen-enable');
    if (
      !document.fullscreenElement && !this.element.mozFullScreenElement &&
      !this.element.webkitFullscreenElement) {
      if (this.element.requestFullscreen) {
        this.element.requestFullscreen();
      } else if (this.element.mozRequestFullScreen) {
        /* Firefox */
        this.element.mozRequestFullScreen();
      } else if (this.element.webkitRequestFullscreen) {
        /* Chrome, Safari and Opera */
        this.element.webkitRequestFullscreen();
      } else if (this.element.msRequestFullscreen) {
        /* IE/Edge */
        this.element.msRequestFullscreen();
      }
    } else {
      if (this.document.exitFullscreen) {
        this.document.exitFullscreen();
      } else if (this.document.mozCancelFullScreen) {
        /* Firefox */
        this.document.mozCancelFullScreen();
      } else if (this.document.webkitExitFullscreen) {
        /* Chrome, Safari and Opera */
        this.document.webkitExitFullscreen();
      } else if (this.document.msExitFullscreen) {
        /* IE/Edge */
        this.document.msExitFullscreen();
      }
    }
  }
  /**
* Open modal
* @param content modal content
*/
  openModal(content: any) {
    // this.submitted = false;
    this.modalService.open(content, { centered: true });
  }

  onSelectionChange(option: string) {
    // 25.12.2026 employee logins: Support too opens only when he has a page there
    if (option === 'Support' && this.menuService.isEmployeeLogin && !this.menuService.hasFullAccess) {
      if (!this.menuService.canOpenModule(option)) {
        Swal.fire({ icon: 'info', title: option, confirmButtonText: 'OK',
          text: `You don't have any page rights in ${option}. Please contact your dealer / administrator.` });
        return;
      }
      this.selectedOption = option;
      this.menuService.filterMenu(option);
      this.router.navigateByUrl(this.menuService.landingOf(option));
      return;
    }

    if (option === 'Support') {
      if (this.selectedOption !== option) {
        this.selectedOption = option;
        this.menuService.filterMenu(option);
      }
      this.router.navigate(['/support/tickets']);
      return;
    }

    // 25.12.2026 a tab without any page right: say so and stay where the user is
    if (!this.menuService.canOpenModule(option)) {
      Swal.fire({
        icon: 'info',
        title: option,
        text: `You don't have any page rights in ${option}. Please contact your dealer / administrator.`,
        confirmButtonText: 'OK'
      });
      return;
    }

    if (option !== this.selectedOption) {
      this.selectedOption = option;
      this.menuService.filterMenu(option);
      // its dashboard when the login has it, otherwise the first page he was given in this tab
      this.router.navigateByUrl(this.menuService.landingOf(option));
    }
  }

  /**
   * Logout the user
   */
  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  windowScroll() {
    if (document.body.scrollTop > 80 || document.documentElement.scrollTop > 80) {
      // (document.getElementById("back-to-top") as HTMLElement).style.display = "block";
      document.getElementById('page-topbar')?.classList.add('topbar-shadow');
    } else {
      // (document.getElementById("back-to-top") as HTMLElement).style.display = "none";
      document.getElementById('page-topbar')?.classList.remove('topbar-shadow');
    }
  }

  toggleDropdown(event: Event) {
    event.stopPropagation();
    if (this.isDropdownOpen) {
      this.isDropdownOpen = false;
    } else {
      this.isDropdownOpen = true;
    }
  }
  // ---------------------------------------------------------------- Search Topbar
  // Searches pages across modules while retaining the logged-in user's menu-rights filter.
  async Search() {
    const term = (this.searchTerm ?? '').trim();
    if (!term) {
      this.searchResults = [];
      this.searchError = '';
      this.searchOpen = false;
      this.activeIndex = -1;
      return;
    }
    this.searchOpen = true;
    this.searchLoading = true;
    this.searchError = '';
    try {
      if (this.menuList.length === 0) await this.getMenuList();
      await this.ensureSearchRights();
    } catch (error) {
      console.error('Unable to load pages and menu access for global search.', error);
      this.searchError = 'Unable to load pages available to your account. Please try again.';
      this.searchResults = [];
      this.searchMore = false;
      this.activeIndex = -1;
      this.searchLoading = false;
      return;
    }
    this.searchLoading = false;
    if (term !== this.searchTerm.trim()) return;

    const words = term.toLowerCase().split(/\s+/).filter(w => w.length > 0);
    const scored = this.searchablePages()
      .map(p => {
        const label = p.label.toLowerCase();
        const all = `${label} ${(p.parent ?? '').toLowerCase()}`;
        if (!words.every(w => all.includes(w))) return null;
        // best first: page name starts with the text, then a word of it starts with it, then anywhere
        const first = words[0];
        const score = label.startsWith(first) ? 0 : label.split(/[\s/()-]+/).some(x => x.startsWith(first)) ? 1 : label.includes(first) ? 2 : 3;
        return { p, score };
      })
      .filter((x): x is { p: SearchHit; score: number } => x !== null)
      .sort((a, b) => a.score - b.score || a.p.label.localeCompare(b.p.label));

    this.searchMore = scored.length > TopbarComponent.MAX_SEARCH_RESULTS;
    this.searchResults = scored.slice(0, TopbarComponent.MAX_SEARCH_RESULTS).map(x => x.p);
    this.activeIndex = this.searchResults.length ? 0 : -1;
  }

  /** Linked pages across modules that this login has rights to (no duplicates). */
  private searchablePages(): SearchHit[] {
    const canViewDcInfoApproval = this.storageService.canViewDcInfoApproval();
    const canViewPartsPoApproval = this.storageService.canViewPartsPoApproval();

    const out: SearchHit[] = [];
    const seen = new Set<string>();
    const walk = (items: any[], parent: string | null, inheritedModule: string | null = null) => {
      for (const item of items ?? []) {
        const label = (item.label ?? item.menuName ?? item.name ?? item.title ?? item.Label ?? '').toString().trim();
        const link = item.link ?? item.url ?? item.route ?? item.path ?? item.pathName ?? item.Link ?? null;
        const normalizedLink = typeof link === 'string'
          ? (link.startsWith('/') ? link : `/${link}`)
          : '';
        const module = item.module ?? item.moduleName ?? item.Module ?? inheritedModule;
        const rawId = item.id ?? item.menuId ?? item.subMenuId ?? item.Id ?? item.SubMenuId;
        const id = typeof rawId === 'number' ? rawId : null;
        const children = item.subItems ?? item.subMenus ?? item.subMenu ?? item.children ?? item.SubItems;
        const displayLabel = label.toLowerCase() === 'bg warranty' ? 'BG Approval' : label;

        const hasMenuRight = normalizedLink === '/' ||
          this.searchAllowedSubMenuIds === null ||
          (id !== null && this.searchAllowedSubMenuIds.has(id));
        const rightOk = normalizedLink === '/parts-po-approval'
          ? canViewPartsPoApproval
          : normalizedLink === '/dealer-challan-approval'
            ? canViewDcInfoApproval
            : hasMenuRight;
        if (label && link && !item.isTitle && !item.IsTitle && rightOk) {
          const key = `${link}|${label}`.toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            out.push({ key, id, label: displayLabel, link: normalizedLink, module, parent });
          }
        }
        if (Array.isArray(children) && children.length) walk(children, displayLabel || parent, module);
      }
    };
    walk(this.menuList, null);
    if (canViewDcInfoApproval &&
        !out.some(page => page.link.replace(/\/+$/, '') === '/dealer-challan-approval')) {
      out.push({
        key: '/dealer-challan-approval|dc info approval',
        id: 188,
        label: 'DC Info Approval',
        link: '/dealer-challan-approval',
        module: 'WorkShop',
        parent: 'BG Approval'
      });
    }
    if (canViewPartsPoApproval &&
        !out.some(page => page.link.replace(/\/+$/, '') === '/parts-po-approval')) {
      out.push({
        key: '/parts-po-approval|part po approval',
        id: 193,
        label: 'Part PO Approval',
        link: '/parts-po-approval',
        module: 'WorkShop',
        parent: 'BG Approval'
      });
    }
    return out;
  }

  private ensureSearchRights(): Promise<void> {
    if (this.searchRightsLoaded) return Promise.resolve();
    if (!this.searchRightsPromise) {
      this.searchRightsPromise = this.loadSearchRights()
        .then(() => { this.searchRightsLoaded = true; })
        .finally(() => { this.searchRightsPromise = undefined; });
    }
    return this.searchRightsPromise;
  }

  private async loadSearchRights(): Promise<void> {
    const user = this.authService.currentUserValue ?? this.storageService.getUser() ?? {};
    const locationRoleId = user.locationRoleId || localStorage.getItem('locationRoleId');

    if (locationRoleId) {
      const access = await firstValueFrom(this.menuService.getMyAccess());
      this.searchAllowedSubMenuIds = this.collectAccessibleSubMenuIds(access?.groups ?? []);
      return;
    }

    if (this.storageService.hasFullAccessRole()) {
      this.searchAllowedSubMenuIds = null;
      return;
    }

    const employeeRoleIds = Array.isArray(user.employeeRoleIds)
      ? [...new Set(user.employeeRoleIds.map((id: unknown) => String(id).trim()).filter(Boolean))]
      : [];
    if (employeeRoleIds.length) {
      const roleRights = await firstValueFrom(
        forkJoin(employeeRoleIds.map((roleId: string) => this.rolewiseMenuService.getByRoleId(roleId)))
      );
      this.searchAllowedSubMenuIds = this.collectAccessibleSubMenuIds(roleRights);
      return;
    }

    const dealerCode = this.storageService.getDealerCode();
    if (dealerCode) {
      const dealerRights = await firstValueFrom(this.menuAccessService.getMenuRightsForDealer(dealerCode));
      this.searchAllowedSubMenuIds = this.collectAccessibleSubMenuIds(dealerRights);
      return;
    }

    this.searchAllowedSubMenuIds = new Set<number>();
  }

  private collectAccessibleSubMenuIds(rights: unknown): Set<number> {
    const allowed = new Set<number>();
    const visit = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (!value || typeof value !== 'object') return;

      const item = value as Record<string, unknown>;
      const rawId = item['subMenuId'] ?? item['SubMenuId'];
      const id = Number(rawId);
      const isGranted = item['isGranted'] === true || item['IsGranted'] === true;
      const permission = Number(item['permission'] ?? item['Permission'] ?? 0);
      if (Number.isInteger(id) && id > 0 && (isGranted || (permission & 1) === 1)) {
        allowed.add(id);
      }

      for (const key of ['groups', 'Groups', 'items', 'Items', 'subMenus', 'SubMenus', 'subItems', 'SubItems', 'children']) {
        const child = item[key];
        if (child) visit(child);
      }
    };
    visit(rights);
    return allowed;
  }

  /** Bold the typed words inside a page name (text is escaped first). */
  highlight(label: string): string {
    const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const words = (this.searchTerm ?? '').trim().split(/\s+/).filter(w => w.length > 0)
      .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return esc(label);
    const re = new RegExp(`(${words.join('|')})`, 'gi');
    return label.split(re).map((part, i) => i % 2 === 1 ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
  }

  onSearchKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') { this.closeBtn(null); return; }
    if (!this.searchOpen || !this.searchResults.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); this.activeIndex = (this.activeIndex + 1) % this.searchResults.length; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.activeIndex = (this.activeIndex - 1 + this.searchResults.length) % this.searchResults.length; }
    else if (e.key === 'Enter') { e.preventDefault(); this.closeBtn(this.searchResults[Math.max(0, this.activeIndex)]); }
  }

  onSearchBlur(): void {
    // let a click on a result finish first
    setTimeout(() => { this.searchOpen = false; }, 150);
  }

  /**
   * Search Close Btn / open a result
   */
  closeBtn(selectedForm: SearchHit | null) {
    this.searchOpen = false;
    this.searchTerm = '';
    this.searchResults = [];
    this.activeIndex = -1;
    if (selectedForm) {
      const module = this.moduleOptionFor(selectedForm.module ?? undefined);
      if (module && module !== this.selectedOption) {
        this.selectedOption = module;
        this.menuService.filterMenu(module);
      }
      this.router.navigate([selectedForm.link]);
    }
  }

  private moduleOptionFor(module: string | undefined): string | null {
    const normalizedModule = (module ?? '').toLowerCase().replace(/[^a-z]/g, '');

    if (normalizedModule.includes('showroom')) return 'ShowRoom';
    if (normalizedModule.includes('workshop')) return 'WorkShop';
    if (normalizedModule.includes('account')) return 'Account';
    if (normalizedModule.includes('support')) return 'Support';

    return null;
  }

  // Remove Notification
  checkedValGet: any[] = [];

  calculatenotification() {
    this.totalNotify = 0;
    this.checkedValGet = []

    this.checkedValGet.length > 0 ? (document.getElementById("notification-actions") as HTMLElement).style.display = 'block' : (document.getElementById("notification-actions") as HTMLElement).style.display = 'none';
    if (this.totalNotify == 0) {
      document.querySelector('.empty-notification-elem')?.classList.remove('d-none')
    }
  }
  /** 02.01.2027 one vehicle-inward request for both lists (dispatch + D2D) at load; no full-page loader */
  private vehicleInward$?: Observable<any>;
  private vehicleInwardOnce(shared: boolean): Observable<any> {
    if (!shared || !this.vehicleInward$)
      this.vehicleInward$ = this.vehicleInwardService.getByVehicleStatus(false, this.dealerCode).pipe(shareReplay(1));
    return this.vehicleInward$;
  }

  getVehicleDispatchNotification(shared = false) {
    this.vehicleInwardOnce(shared).subscribe({
      next: (result) => {
        this.vehicleInward = result;

        // Group by invoice number
        // const groupedInvoices = this.vehicleInward.filter((p: any) => !p.isD2d).reduce((acc: any, item: any) => {
        //   const invoiceNo = item.invoiceNo;
        //   if (!acc[invoiceNo]) {
        //     acc[invoiceNo] = {
        //       invoiceNumber: invoiceNo,
        //       invoiceDate: item.invoiceDate,
        //       numberOfItems: 0,
        //       status: 'Received'
        //     };
        //   }
        //   acc[invoiceNo].numberOfItems += 1;
        //   return acc;
        // }, {});

        const groupedInvoices = this.vehicleInward.filter((p: any) => !p.isD2d).reduce((acc: any, item: any) => {
          const invoiceNo = item.invoiceNo;
          if (!acc[invoiceNo]) {
            acc[invoiceNo] = {
              invoiceNumber: invoiceNo,
              invoiceDate: item.invoiceDate,
              dealerCode: item.dealerCode,
              dealerName: item.dealerName || item.issuedDealerName || '',
              numberOfItems: 0,
              status: 'Received'
            };
          }
          acc[invoiceNo].numberOfItems += 1;
          return acc;
        }, {});

        // Convert grouped object to array
        this.invoiceNotifications = Object.values(groupedInvoices);

        
      },
      error: (err) => {
        console.error(err);
        
      }
    });
  }

  getD2DVehicleNotification(shared = false) {
    this.vehicleInwardOnce(shared).subscribe({
      next: (result) => {
        this.vehicleInward = result;

        const groupedInvoices = this.vehicleInward.filter((p: any) => p.isD2d).reduce((acc: any, item: any) => {
          const invoiceNo = item.invoiceNo;
          if (!acc[invoiceNo]) {
            acc[invoiceNo] = {
              invoiceNumber: invoiceNo,
              invoiceDate: item.invoiceDate,
              numberOfItems: 0,
              issuedFrom: item.issuedDealerName,
              issuedDealerCode: item.issuedDealerCode,
              status: 'Received'
            };
          }
          acc[invoiceNo].numberOfItems += 1;
          return acc;
        }, {});

        // Convert grouped object to array
        this.d2dNotificationList = Object.values(groupedInvoices);
        
      },
      error: (err) => {
        console.error(err);
        
      }
    });
  }
 getPartsInwardNotification() {
    const targetDealer = this.isAdminOrSuperAdmin ? 'ALL' : this.dealerCode;
    this.partInwardService.getPendingNotificationByDealer(targetDealer).subscribe({
      next: (res: any) => {
        this.partsInward = res;
        // Group by invoice number
        const groupedInvoices = this.partsInward.reduce((acc: any, item: any) => {
          const invoiceNo = item.invoiceNo;
          if (!acc[invoiceNo]) {
            acc[invoiceNo] = {
              invoiceNumber: invoiceNo,
              invoiceDate: item.invoiceDate,
              dealerCode: item.dealerCode,
              dealerName: item.dealerName || '',
              numberOfItems: 0,
              status: 'Received'
            };
          }
          acc[invoiceNo].numberOfItems += 1;
          return acc;
        }, {});

        // Convert grouped object to array
        this.partsNotifications = Object.values(groupedInvoices);

        this.loader.hide();
      }, error: (err) => {
        this.toastService.show('Something went wrong', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
        console.error(err);
      }
    });
  }

 getEbwNotifications() {
    this.partInwardService.getPendingEbwNotificationByDealer(this.dealerCode).subscribe({
      next: (res: any) => {
        const groupedEbwInvoices = res.reduce((acc: any, item: any) => {
          const invoiceNo = item.invoiceNo;
          if (!acc[invoiceNo]) {
            acc[invoiceNo] = {
              invoiceNumber: invoiceNo,
              invoiceDate: item.invoiceDate,
              dealerCode: item.dealerCode,
              dealerName: item.dealerName || '',
              numberOfItems: 0,
              status: 'Received'
            };
          }

          acc[invoiceNo].numberOfItems += 1;
          return acc;
        }, {});

        this.ebwNotifications = Object.values(groupedEbwInvoices);
      },
      error: (err) => {
        console.error(err);
      }
    });
  }

  getPartsD2DNotifications(): void {
    this.localPartsService.getPartsD2DNotifications().subscribe({
      next: notifications => {
        this.partsD2DNotifications = notifications || [];
      },
      error: error => {
        this.toastService.show(
          error?.error?.message || 'Unable to load Parts D2D notifications.',
          { classname: 'bg-danger text-white', delay: 5000 }
        );
        console.error(error);
      }
    });
  }

  get pendingPartsD2DNotificationCount(): number {
    return this.partsD2DNotifications.filter(item => !item.isReceived).length;
  }

  get pendingNotificationCount(): number {
    return this.pendingPartsD2DNotificationCount;
  }

  get notificationAriaLabel(): string {
    if (this.pendingPartsD2DNotificationCount > 0) {
      return `${this.pendingPartsD2DNotificationCount} pending Part D2D messages`;
    }
    if (this.supportTicketUnreadCount > 0) {
      return `${this.supportTicketUnreadCount} unread support ticket updates`;
    }
    return this.hasNotifications ? 'Notifications with unread messages' : 'Notifications';
  }

  get hasNotifications(): boolean {
    return this.supportTicketUnreadCount > 0 ||
      this.invoiceNotifications.length > 0 ||
      this.partsNotifications.length > 0 ||
      this.ebwNotifications.length > 0 ||
      this.pendingPartsD2DNotificationCount > 0;
  }

  formatPartsD2DBillNo(billNo: string): string {
    return formatPartsD2DBillNo(billNo);
  }

  onClickInvoiceNumber(invoiceData) {
    const modalRef = this.modalService.open(InvoiceDetail, {
      size: 'xl',
      backdrop: 'static',
      keyboard: false
    });

    const invoiceDetails = this.vehicleInward.filter(x => x.invoiceNo === invoiceData.invoiceNumber);
    // Pass data to the modal component
    modalRef.componentInstance.invoiceDetails = invoiceDetails;
    modalRef.componentInstance.sourceType = 'vehicle';

    modalRef.result.then(
      (result) => {
        if (result && result.isAccepted) {
          this.loader.show();
          this.lotInspectionService.acceptInvoiceHeader(invoiceData.invoiceNumber).subscribe({
            next: (res) => {
              this.updateNotificationStatusByInvoice(invoiceData.invoiceNumber);
              this.loader.hide();
            },
            error: (err) => {
              this.loader.hide();
              console.error(err);
            }
          });
        }
      },
      (reason) => {
      }
    );
  }
  updateNotificationStatusByInvoice(invoiceNumber: string) {
    this.vehicleInwardService.updateStatusByInvoiceNumber(invoiceNumber).subscribe({
      next: (res) => {
        this.toastService.show('Record updated sucessfully', {
          classname: 'bg-success text-white',
          delay: 5000
        });

        this.getVehicleDispatchNotification();

        this.router.navigate(['/lot-inspection-details', invoiceNumber]);

      }, error: (err) => {
        this.toastService.show('Something went wrong', {
          classname: 'bg-warning text-white',
          delay: 5000
        });
        console.error(err);
      }
    })
  }

  async getMenuList(): Promise<any> {
    return new Promise((resolve, reject) => {
      this.loader.show();
      this.menuService.getMenu().subscribe({
        next: (menu: any) => {
          this.menuList = Array.isArray(menu) ? menu : (menu?.data ?? menu?.result ?? menu?.items ?? []);
          resolve(menu);
          this.loader.hide();
        }, error: (err) => {
          console.error('Error fetching menu:', err);
          reject(err);
          this.loader.hide();
        }
      });
    });
  }

  onClickPartNumber(item: any) {
    this.partsNotifications = this.partsNotifications.filter(
      (x) => x.invoiceNumber !== item.invoiceNumber
    );

    const invoiceNo = item?.invoiceNumber || '0';
    const value = Date.now() + '|' + invoiceNo;
    const encClaim = btoa(value);
    this.router.navigate(['parts-inward', encClaim]);
  }

  onClickEbwItem(item: any) {
    this.ebwNotifications = this.ebwNotifications.filter(
      (x) => x.invoiceNumber !== item.invoiceNumber
    );

    const invoiceNo = item?.invoiceNumber || '0';
    const value = Date.now() + '|' + invoiceNo;
    const encClaim = btoa(value);
    this.router.navigate(['parts-inward', encClaim]);
  }

  onClickPartsD2DNotification(item: any): void {
    const d2dBillNo = String(item?.d2DBillNo ?? '').trim();
    if (!d2dBillNo) {
      this.toastService.show('D2D bill number is missing.', {
        classname: 'bg-danger text-white',
        delay: 5000
      });
      return;
    }

    this.router.navigate(['/parts-inward/d2d', d2dBillNo]);
  }

  onRemoveInvoiceFromNotification(): void {
    const invoiceNo = (this.removeInvoiceNo || '').trim();
    if (!invoiceNo) {
      this.toastService.show('Please enter Invoice No.', {
        classname: 'bg-warning text-dark',
        delay: 4000
      });
      return;
    }
    if (this.deletingInvoice) return;

    this.deletingInvoice = true;
    (this.vehicleInwardService as any).deleteInvoice(invoiceNo).subscribe({
      next: (res: any) => {
        this.deletingInvoice = false;
        const ok = res?.valid === true || res?.Valid === true;
        const msg = res?.description || res?.Description || res?.message;
        if (ok) {
          this.removeInvoiceNo = '';
          this.invoiceNotifications = this.invoiceNotifications.filter(
            x => (x.invoiceNumber || '').toString().trim().toLowerCase() !== invoiceNo.toLowerCase()
          );
          this.toastService.show(msg || `Invoice ${invoiceNo} removed from notification.`, {
            classname: 'bg-success text-white',
            delay: 4000
          });
          this.getVehicleDispatchNotification();
        } else {
          this.toastService.show(msg || 'Could not delete invoice.', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      },
      error: (err: any) => {
        this.deletingInvoice = false;
        const msg = err?.error?.description || err?.error?.Description || err?.error?.message || 'Error deleting invoice.';
        this.toastService.show(msg, {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }


 onRemovePartInvoiceFromNotification(): void {
    const invoiceNo = (this.removePartInvoiceNo || '').trim();
    if (!invoiceNo || this.deletingPartInvoice) return;

    this.deletingPartInvoice = true;
    this.partInwardService.deleteSelectedInvoices([invoiceNo], true).subscribe({
      next: (res: any) => {
        this.deletingPartInvoice = false;
        const ok = res?.valid === true || res?.Valid === true;
        const msg = res?.description || res?.Description || res?.message;
        if (ok) {
          this.removePartInvoiceNo = '';
          this.partsNotifications = this.partsNotifications.filter(
            x => (x.invoiceNumber || '').toString().trim().toLowerCase() !== invoiceNo.toLowerCase()
          );
          this.toastService.show(msg || `Invoice ${invoiceNo} deleted permanently from DB.`, {
            classname: 'bg-success text-white',
            delay: 4000
          });
          this.getPartsInwardNotification();
        } else {
          this.toastService.show(msg || 'Part already sold for this invoice. Cannot delete.', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      },
      error: (err: any) => {
        this.deletingPartInvoice = false;
        const msg = err?.error?.description || err?.error?.Description || err?.error?.message || 'Error deleting part invoice.';
        this.toastService.show(msg, {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }


 onRemoveD2DFromNotification(): void {
  const invoiceNo = (this.removeD2DInvoiceNo || '').trim();
  if (!invoiceNo || this.deletingD2DInvoice) return;

  this.deletingD2DInvoice = true;
  (this.vehicleInwardService as any).deleteInvoice(invoiceNo).subscribe({
    next: (res: any) => {
      this.deletingD2DInvoice = false;
      const ok = res?.valid === true || res?.Valid === true;
      const msg = res?.description || res?.Description || res?.message;
      if (ok) {
        this.removeD2DInvoiceNo = '';
        this.d2dNotificationList = this.d2dNotificationList.filter(
          x => (x.invoiceNumber || '').toString().trim().toLowerCase() !== invoiceNo.toLowerCase()
        );
        this.toastService.show(msg || `D2D ${invoiceNo} moved to Deleted Invoices.`, {
          classname: 'bg-success text-white',
          delay: 4000
        });
        this.getD2DVehicleNotification();
      } else {
        this.toastService.show(msg || 'Could not delete D2D invoice.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    },
    error: (err: any) => {
      this.deletingD2DInvoice = false;
      this.toastService.show(
        err?.error?.description || err?.error?.Description || err?.error?.message || 'Error deleting D2D invoice.',
        { classname: 'bg-danger text-white', delay: 5000 }
      );
    }
  });
}

onRemoveEbwFromNotification(): void {
  const invoiceNo = (this.removeEbwInvoiceNo || '').trim();
  if (!invoiceNo || this.deletingEbwInvoice) return;

  this.deletingEbwInvoice = true;
  this.partInwardService.deleteSelectedInvoices([invoiceNo], true).subscribe({
    next: (res: any) => {
      this.deletingEbwInvoice = false;
      const ok = res?.valid === true || res?.Valid === true;
      const msg = res?.description || res?.Description || res?.message;
      if (ok) {
        this.removeEbwInvoiceNo = '';
        this.ebwNotifications = this.ebwNotifications.filter(
          x => (x.invoiceNumber || '').toString().trim().toLowerCase() !== invoiceNo.toLowerCase()
        );
        this.toastService.show(msg || `EBW ${invoiceNo} moved to Deleted Invoices.`, {
          classname: 'bg-success text-white',
          delay: 4000
        });
        this.getEbwNotifications();
      } else {
        this.toastService.show(msg || 'Could not delete EBW invoice.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    },
    error: (err: any) => {
      this.deletingEbwInvoice = false;
      this.toastService.show(
        err?.error?.description || err?.error?.Description || err?.error?.message || 'Error deleting EBW invoice.',
        { classname: 'bg-danger text-white', delay: 5000 }
      );
    }
  });
}

onRemovePartD2DFromNotification(): void {
  const billNo = (this.removePartD2DInvoiceNo || '').trim();
  if (!billNo || this.deletingPartD2DInvoice) return;

  this.deletingPartD2DInvoice = true;
  this.localPartsService.deletePartsD2DNotification(billNo).subscribe({
    next: (res) => {
      this.deletingPartD2DInvoice = false;
      const ok = res?.valid === true;
      if (ok) {
        this.removePartD2DInvoiceNo = '';
        this.partsD2DNotifications = this.partsD2DNotifications.filter(
          x => String(x.d2DBillNo ?? '').trim().toLowerCase() !== billNo.toLowerCase()
        );
        this.toastService.show(res?.description || `Part D2D ${billNo} moved to Deleted Invoices.`, {
          classname: 'bg-success text-white',
          delay: 4000
        });
        this.getPartsD2DNotifications();
      } else {
        this.toastService.show(res?.message || 'Could not delete Part D2D.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    },
    error: (err: any) => {
      this.deletingPartD2DInvoice = false;
      this.toastService.show(
        err?.error?.message || err?.error?.description || 'Error deleting Part D2D.',
        { classname: 'bg-danger text-white', delay: 5000 }
      );
    }
  });
}
}
