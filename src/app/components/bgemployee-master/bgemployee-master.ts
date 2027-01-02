// src\app\components\bgemployee-master\bgemployee-master.ts
import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';

import { environment } from '../../../environments/environment';
import { Gender } from '../../constant';
import { BgemployeeMasterService }       from '../../core/services/bgemployee-master.service';
import { DealerService }                 from '../../core/services/dealer-service';
import { LocationMasterService }         from '../../core/services/location-master-service';
import { DepartmentService }             from '../../core/services/department';
import { StateService }                  from '../../core/services/state';
import { EmployeeProfileMasterService }  from '../../core/services/employee-profile-master-service';
import { ZoneMasterService }             from '../../core/services/zone-master.service';
import { RoleService }                   from '../../core/services/Deptrole';
import { ZoneViewModel, ZoneDealerViewModel, ZoneDealerCountResponse } from '../../ViewModels/models/ZoneViewModel';
import { DesignationService } from '../../core/services/designation';
import { MenuAccessService } from '../../core/services/menu-access.service';
@Component({
  selector: 'app-bgemployee-master',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './bgemployee-master.html',
  styleUrls: ['./bgemployee-master.scss'],
})
export class BgemployeeMaster implements OnInit {

  readonly SUBMENU_ID = 76;
  canCreate = false;
  canEdit = false;

  // =====================================================
  // CORE DATA
  // =====================================================

  genders       = Gender;
  employeeData: any     = {};
  isEditMode:   boolean = false;
  isPageLoading = true;
  pageLoadError = '';
  showPassword: boolean = false;
  private pendingPageLoads = 0;
  private initialLoadSetupComplete = false;
  private initialReportingOptionsStarted = false;

  states:         any[] = [];
  cities:         any[] = [];
  filteredCities: any[] = [];
  departments:    any[] = [];
  designations:   any[] = [];

  dealerInfo:        any      = null;
  dealerLocations:   any[]    = [];
  selectedLocations: string[] = [];

  selectedFile:  File | null                 = null;
  imagePreview:  string | ArrayBuffer | null = null;

  // =====================================================
  // TSM ERP LOOKUP
  // =====================================================

  tsmCode:         string  = '';
  tsmFetchLoading: boolean = false;
  tsmFetchError:   string  = '';
  tsmFetchSuccess: boolean = false;

  // =====================================================
  // EMPLOYEE PROFILE MAPPING
  // =====================================================

  allProfiles:      any[]  = [];
  pendingProfileId: number = 0;

  // =====================================================
  // ZONE → DEALER — MULTI-ZONE STATE
  // =====================================================

  zones:            ZoneViewModel[]       = [];
  readonly allZonesValue = '__ALL_ZONES__';
  selectedZone:     string               = '';
  zoneDealers:      ZoneDealerViewModel[] = [];
  loadingDealers:   boolean              = false;
  dealerSearchTerm: string               = '';
  dealerStateFilter = '';

  zoneSelectionMap: Map<string, Set<number>> = new Map();
  addedDealers: any[] = [];
  /** 26.11.2026 - dealers per zone, loaded once (edit restore + zone switch use the same list) */
  private zoneDealerCache: Map<string, ZoneDealerViewModel[]> = new Map();
  /** filter for the "Added Dealers" table: '' = all zones */
  addedZoneFilter = '';
  private addedDealerIds = new Set<number>();
  private addedDealerIdsByZone = new Map<string, Set<number>>();
  private addedDealerCountsByZone = new Map<string, number>();
  private addedZoneSummaryCache: { zone: string; count: number }[] = [];
  private readonly emptyDealerIds = new Set<number>();
  /** 26.11.2026 dealers per zone (zone_master + state) */
  zoneCounts: ZoneDealerCountResponse | null = null;
  showZoneSummary = false;
  addedSearch = '';

  // =====================================================
  // ASSIGNED-ELSEWHERE TRACKING
  // =====================================================

  assignedDealersMap: Map<string, { employeeCode: string; employeeName: string }> = new Map();
  private originalAssignedDealersMap: Map<string, { employeeCode: string; employeeName: string }> = new Map();
  removedDueToReassignment: { dealerName: string; assignedTo: string }[] = [];

  // =====================================================
  // DEPARTMENT -> ROLES
  // =====================================================

  departmentOptions:   { id: string; name: string }[] = [];
  selectedDepartments: string[] = [];
  allRoles:            { name: string }[] = [];
  rolesByDepartment:   { [dept: string]: { name: string }[] } = {};
  selectedRoles:       string[] = [];
  isCategoryDropdownOpen = false;
  reportingToOptions: any[] = [];

  // =====================================================
  // VALIDATION
  // =====================================================

  errors: {
    mobile?: string;
    pincode?: string;
    password?: string;
    designation?: string;
    methodOfPayment?: string;
    actingManager?: string;
  } = {};
  saveErrorMessage = '';

  // =====================================================
  // CONSTRUCTOR
  // =====================================================

  constructor(
    private bgEmployeeService:            BgemployeeMasterService,
    private router:                       Router,
    private route:                        ActivatedRoute,
    private dealerService:                DealerService,
    private locationService:              LocationMasterService,
    private departmentService:            DepartmentService,
    private stateService:                 StateService,
    private employeeProfileMasterService: EmployeeProfileMasterService,
    private zoneMasterService:            ZoneMasterService,
    private designationService:           DesignationService,
    private roleService:                  RoleService,
    private http:                         HttpClient,
    private menuAccess:                   MenuAccessService
  ) {}

  // =====================================================
  // LIFECYCLE
  // =====================================================

  ngOnInit(): void {
    this.isPageLoading = true;
    this.pageLoadError = '';
    this.pendingPageLoads = 0;
    this.initialLoadSetupComplete = false;
    this.initialReportingOptionsStarted = false;

    this.loadStates();
    this.loadCities();
    this.loadDepartments();
    this.loadDesignations();
    this.loadAllProfiles();
    this.loadZones();
    this.loadAllRoles();
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);

    const routeId = this.route.snapshot.paramMap.get('id');
    if (routeId) {
      this.subscribeToPageLoad(
        this.bgEmployeeService.getEmployeeById(+routeId),
        (data: any) => this.initEditMode(data),
        (err) => {
          console.error('Load employee error', err);
          this.router.navigate(['/bgemployee-master']);
        }
      );
    } else {
      this.initAddMode();
    }

    this.initialLoadSetupComplete = true;
    this.finishInitialPageLoad();
  }

  private subscribeToPageLoad<T>(
    request: Observable<T>,
    onSuccess: (result: T) => void,
    onError: (error: any) => void
  ): void {
    const trackLoading = this.isPageLoading;
    if (trackLoading) this.pendingPageLoads++;

    request.pipe(finalize(() => {
      if (!trackLoading) return;
      this.pendingPageLoads--;
      this.finishInitialPageLoad();
    })).subscribe({
      next: onSuccess,
      error: (error) => {
        if (trackLoading) {
          this.pageLoadError = 'Some BG Employee data could not be loaded. Please refresh and try again.';
        }
        onError(error);
      }
    });
  }

  private finishInitialPageLoad(): void {
    if (!this.initialLoadSetupComplete || this.pendingPageLoads > 0 || !this.isPageLoading) return;

    if (!this.initialReportingOptionsStarted) {
      this.initialReportingOptionsStarted = true;
      this.loadReportingToOptions();
      return;
    }

    this.isPageLoading = false;
  }

  // =====================================================
  // TSM ERP LOOKUP
  // =====================================================

  fetchTsmDetails(): void {
    const code = (this.tsmCode || '').trim();
    if (!code) {
      this.tsmFetchError = 'Enter a TSM Code first.';
      return;
    }

    this.tsmFetchLoading = true;
    this.tsmFetchError   = '';
    this.tsmFetchSuccess = false;

    this.http.get<any>(`${environment.apiUrl}/BgEmployee/TsmLookup/${encodeURIComponent(code)}`).subscribe({
      next: (data) => {
        this.applyTsmData(data);
        this.tsmFetchLoading = false;
        this.tsmFetchSuccess = true;
      },
      error: (err) => {
        console.error('TSM fetch error', err);
        this.tsmFetchError   = 'TSM Code not found or the lookup service is unavailable.';
        this.tsmFetchLoading = false;
      },
    });
  }

  private applyTsmData(data: any): void {
    if (!data) return;

    const fullName = String(data.tsmname ?? '').trim();
    if (fullName) {
      const spaceIdx = fullName.indexOf(' ');
      if (spaceIdx > -1) {
        this.employeeData.firstName = fullName.slice(0, spaceIdx);
        this.employeeData.lastName  = fullName.slice(spaceIdx + 1);
      } else {
        this.employeeData.firstName = fullName;
        this.employeeData.lastName  = '';
      }
    }

    if (data.mobileno) this.employeeData.mobile = String(data.mobileno);
    if (data.email)    this.employeeData.email  = data.email;

    // Gender: try direct match against genders list ('M'/'F' options),
    // fall back to mapped full word ('Male'/'Female' options)
    if (data.gender) {
      const code = String(data.gender).trim().toUpperCase();
      const genderMap: { [key: string]: string } = { M: 'Male', F: 'Female' };
      const directMatch = this.genders.find((g: any) =>
        String(g.value ?? g).toUpperCase() === code
      );
      this.employeeData.gender = directMatch
        ? (directMatch.value ?? directMatch)
        : (genderMap[code] ?? data.gender);
    }

    if (data.doa) this.employeeData.dateOfJoin    = this.parseDDMMYYYY(data.doa);
    if (data.dob) this.employeeData.dateOfBirth   = this.parseDDMMYYYY(data.dob);
    if (data.doe) this.employeeData.effectiveDate = this.parseDDMMYYYY(data.doe);

    if (data.state) {
      const matchedState = this.states.find(s =>
        String(s.stateName ?? '').trim().toUpperCase() === String(data.state).trim().toUpperCase()
      );
      if (matchedState) {
        this.employeeData.state = String(matchedState.stateId);
        this.onStateChange();

        if (data.city) {
          setTimeout(() => {
            const matchedCity = this.filteredCities.find(c =>
              String(c.cityName ?? '').trim().toUpperCase() === String(data.city).trim().toUpperCase()
            );
            if (matchedCity) this.employeeData.city = String(matchedCity.cityId);
          }, 0);
        }
      }
    }

    if (data.tsmheadcode) {
      const match = this.reportingToOptions.find(opt =>
        String(opt.label ?? '').includes(`(${data.tsmheadcode})`)
      );
      if (match) this.employeeData.reportingTo = match.id;
    }

    if (data.estatus) this.employeeData.isActive = data.estatus !== 'N';

    if (data.Photo) this.imagePreview = data.Photo;

    // Stored for save payload — persisted via BgEmployeeViewModel.AreaOfficeId
    if (data.areaoffidno) this.employeeData.areaOfficeId = data.areaoffidno;
  }

  private parseDDMMYYYY(value: string): string {
    const parts = String(value ?? '').split('/');
    if (parts.length !== 3) return '';
    const [dd, mm, yyyy] = parts;
    if (!dd || !mm || !yyyy) return '';
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  // =====================================================
  // INIT — ADD
  // =====================================================

  private initAddMode(): void {
    this.employeeData.isActive     = true;
    this.employeeData.employeeCode = 'Generating…';
    this.employeeData.createLogin  = false;
    this.employeeData.methodOfPayment = 0;
    this.employeeData.loginRequired = '';
    this.employeeData.actingManagerEmployeeId = null;
    this.employeeData.actingManagerEffectiveFrom = this.formatDate(new Date());
    this.employeeData.actingManagerEffectiveUntil = '';
    this.generateEmployeeCode('');
    this.loadLoggedInDealer();
    this.loadAssignedDealers();
  }

  // =====================================================
  // INIT — EDIT
  // =====================================================

  private initEditMode(data: any): void {
    this.isEditMode   = true;
    this.employeeData = { ...data };
    this.removedDueToReassignment = [];

    this.employeeData.state      = data.state      != null ? String(data.state)      : '';
    this.employeeData.city       = data.city        != null ? String(data.city)       : '';
    this.employeeData.department = data.department  != null ? String(data.department) : '';

    this.employeeData.dateOfJoin    = this.formatDate(data.dateOfJoin);
    this.employeeData.dateOfBirth   = this.formatDate(data.dateOfBirth);
    this.employeeData.effectiveDate = this.formatDate(data.effectiveDate);
    this.employeeData.dateOfAnniversary = this.formatDate(data.dateOfAnniversary);
    this.employeeData.dateOfExit = this.formatDate(data.dateOfExit);
    this.employeeData.methodOfPayment = data.methodOfPayment ?? 0;
    this.employeeData.actingManagerEmployeeId = data.actingManagerEmployeeId ?? null;
    this.employeeData.actingManagerEffectiveFrom = this.formatDate(data.actingManagerEffectiveFrom);
    this.employeeData.actingManagerEffectiveUntil = this.formatDate(data.actingManagerEffectiveUntil);

    this.imagePreview = data.profileImage ?? null;

    const rawProfileId   = data.profileId ?? data.ProfileId ?? data.profile_id ?? 0;
    const savedProfileId = rawProfileId ? Number(rawProfileId) : 0;
    this.pendingProfileId = savedProfileId;
    setTimeout(() => { this.pendingProfileId = savedProfileId; }, 500);

    this.selectedLocations = data.locationCode
      ? String(data.locationCode).split(',').map((c: string) => c.trim()).filter(Boolean)
      : [];

    if (data.dealerCode) {
      this.loadDealerLocations(data.dealerCode);
    }

    setTimeout(() => {
      this.onStateChange();
      this.employeeData.city = data.city != null ? String(data.city) : '';
    }, 300);

    this.addedDealers = [];
    this.rebuildAddedDealerIndexes();
    this.zoneSelectionMap.clear();
    this.restoreZoneDealerSelections(data);

    this.loadAssignedDealers();

    this.employeeData.createLogin = !!data.emailId;
    this.selectedDepartments = data.selectedDepartments?.length ? [...data.selectedDepartments] : [];
    this.selectedRoles       = data.roles?.length             ? [...data.roles]             : [];

    this.selectedDepartments.forEach(dept => {
      this.subscribeToPageLoad(this.roleService.getByCategory(dept), (res: any[]) => {
        this.rolesByDepartment[dept] = this.toRoleOptions(res);
      }, () => {
        this.rolesByDepartment[dept] = [];
      });
    });
  }

  // =====================================================
  // DEALER (legacy single-dealer support)
  // =====================================================

  loadLoggedInDealer(): void {
    const dealerCode = localStorage.getItem('dealerCode');
    if (!dealerCode) return;

    this.employeeData.dealerCode = dealerCode;

    this.subscribeToPageLoad(this.dealerService.getByDealerCode(dealerCode), (res: any) => {
        this.dealerInfo              = res;
        this.employeeData.dealerCode = res.dealerCode ?? dealerCode;
        this.loadDealerLocations(res.dealerCode ?? dealerCode);
      }, () => this.loadDealerLocations(dealerCode));
  }

  loadDealerLocations(dealerCode: string): void {
    this.subscribeToPageLoad(this.locationService.getAllLocationByDealerCode(dealerCode), (res: any[]) => {
        this.dealerLocations = (res ?? []).map(l => ({
          locCode: String(l.locCode ?? l.loccode ?? l.Loccode ?? '').trim(),
          locName: l.locName ?? l.locname ?? l.Locname ?? '',
        }));
      }, (err) => console.error('Dealer location load error', err));
  }

  loadReportingToOptions(): void {
    this.subscribeToPageLoad(this.bgEmployeeService.getEmployees(), (res: any[]) => {
        const currentId = this.employeeData?.id || 0;
        const departmentId = Number(this.employeeData?.department);
        const currentDesignation = this.departmentDesignations.find(item =>
          Number(item.designationId) === Number(this.employeeData?.designationId)
        );
        const allowedManagerRoles = this.reportingRolesFor(
          this.selectedMasterDepartmentKey,
          this.normalizeHierarchyRole(currentDesignation?.abbreviation) ||
            this.normalizeHierarchyRole(currentDesignation?.designationName)
        );
        this.reportingToOptions = (res ?? [])
          .filter(e => {
            if (Number(e.id) === Number(currentId) || !e.isActive) return false;
            if (!this.isHierarchyDepartment) return true;
            if (allowedManagerRoles.length === 0) return false;

            const managerDesignation = this.designationForEmployee(e);
            const managerRole = [
              managerDesignation?.abbreviation,
              managerDesignation?.designationName,
              e.designationName,
            ]
              .map(value => this.normalizeHierarchyRole(value))
              .find(role => allowedManagerRoles.includes(role));
            if (!managerRole) return false;
            return ['VP', 'GENERALMANAGER', 'NATIONALHEAD'].includes(managerRole) ||
              Number(e.departmentId ?? e.department) === departmentId;
          })
          .map(e => {
            const designation = this.designationForEmployee(e);
            const designationName = designation?.designationName || e.designationName || '';
            const abbreviation = designation?.abbreviation || e.designationAbbreviation || '';
            const designationLabel = designationName && abbreviation &&
              this.normalizeHierarchyRole(designationName) !== this.normalizeHierarchyRole(abbreviation)
              ? `${designationName} (${abbreviation})`
              : designationName || abbreviation;
            const employeeCode = e.employeeCode ? ` (${e.employeeCode})` : '';
            return {
              id: e.id,
              label: `${e.firstName} ${e.lastName}${designationLabel ? ` - ${designationLabel}` : ''}${employeeCode}`,
            };
          });
      }, (err) => console.error('Reporting-to load error', err));
  }

  private designationForEmployee(employee: any): any {
    return this.designations.find(item =>
      Number(item.designationId) === Number(employee.designationId)
    );
  }

  // =====================================================
  // STATES & CITIES
  // =====================================================

  loadStates(): void {
    this.subscribeToPageLoad(
      this.stateService.get(),
      (res: any[]) => { this.states = res ?? []; },
      (err) => console.error('State load error', err)
    );
  }

  loadCities(): void {
    this.subscribeToPageLoad(
      this.bgEmployeeService.getCities(),
      (res: any[]) => { this.cities = res ?? []; },
      (err) => console.error('City load error', err)
    );
  }

  onStateChange(): void {
    const stateId = Number(this.employeeData.state);
    this.filteredCities = this.cities.filter((c: any) => c.stateId === stateId);
    this.employeeData.city = '';
  }

  // =====================================================
  // DEPARTMENTS
  // =====================================================

  loadDepartments(): void {
    this.subscribeToPageLoad(this.departmentService.get(true), (res: any[]) => {
        this.departments = (res ?? []).filter(d => d.isActive !== false);
        this.loadDepartmentOptions();
        this.restrictLoginDepartmentsToEmployeeDepartment();
      }, (err) => console.error('Department load error', err));
  }

  loadDesignations(): void {
    this.subscribeToPageLoad(
      this.designationService.get('BGEmployee'),
      (res) => { this.designations = res ?? []; },
      (err) => console.error('Designation load error', err)
    );
  }

  get selectedMasterDepartmentKey(): string {
    const department = this.departments.find(d => String(d.departmentId) === String(this.employeeData.department));
    return this.normalizeDepartmentKey(department?.departmentName);
  }

  get selectedMasterDepartmentName(): string {
    return this.departments.find(d => String(d.departmentId) === String(this.employeeData.department))
      ?.departmentName ?? '';
  }

  get isHierarchyDepartment(): boolean {
    return ['DMS', 'SALES', 'SERVICES'].includes(this.selectedMasterDepartmentKey);
  }

  get isFrontlineHierarchyEmployee(): boolean {
    const designation = this.departmentDesignations.find(item =>
      Number(item.designationId) === Number(this.employeeData?.designationId)
    )?.designationName;
    return this.isHierarchyDepartment &&
      this.hierarchyLevelFor(this.selectedMasterDepartmentKey, designation) === 0;
  }

  get requiresDealerMapping(): boolean {
    if (this.selectedMasterDepartmentKey === 'SALES')
      return ['COMMANDO', 'TSM'].includes(this.selectedHierarchyRole);
    return !this.isHierarchyDepartment || this.isFrontlineHierarchyEmployee;
  }

  private get selectedHierarchyRole(): string {
    const designation = this.departmentDesignations.find(item =>
      Number(item.designationId) === Number(this.employeeData?.designationId)
    );
    const abbreviation = this.normalizeHierarchyRole(designation?.abbreviation);
    return this.hierarchyLevelFor(this.selectedMasterDepartmentKey, abbreviation) >= 0
      ? abbreviation
      : this.normalizeHierarchyRole(designation?.designationName);
  }

  get departmentDesignations(): any[] {
    const departmentId = Number(this.employeeData.department);
    const designations = this.designations.filter(d =>
      d.isActive !== false && Number(d.departmentId) === departmentId
    );
    return designations.sort((left, right) => {
      const leftLevel = this.hierarchyLevelFor(
        this.selectedMasterDepartmentKey,
        left.abbreviation || left.designationName
      );
      const rightLevel = this.hierarchyLevelFor(
        this.selectedMasterDepartmentKey,
        right.abbreviation || right.designationName
      );
      if (leftLevel < 0 && rightLevel < 0)
        return Number(left.designationId) - Number(right.designationId);
      if (leftLevel < 0) return 1;
      if (rightLevel < 0) return -1;
      return leftLevel - rightLevel;
    });
  }

  private normalizeHierarchyRole(designation: unknown): string {
    const name = String(designation ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (name.endsWith('VP') || name.includes('VICEPRESIDENT')) return 'VP';
    if (name === 'GM' || name === 'GENERALMANAGER') return 'GENERALMANAGER';
    if (name.endsWith('NH') || name.includes('NATIONALHEAD')) return 'NATIONALHEAD';
    if (name === 'COMMANDO' || name.includes('COMMANDO')) return 'COMMANDO';
    if (name.endsWith('TSM') ||
        name.includes('TERRITORYSALESMANAGER') ||
        name === 'TERRITORYMANAGER') return 'TSM';
    if (name.endsWith('RSM') ||
        name.includes('REGIONALSALESMANAGER') ||
        name === 'REGIONALMANAGER') return 'RSM';
    if (
      name.endsWith('ZSM') ||
      name.includes('ZONALSALESMANAGER') ||
      name.includes('ZONESALESMANAGER') ||
      name === 'ZONALMANAGER'
    ) return 'ZSM';
    if (name.endsWith('SRENGINEER') || name.includes('SENIORENGINEER')) return 'SRENGINEER';
    if (name.endsWith('ENGINEER')) return 'ENGINEER';
    return name;
  }

  private hierarchyLevelFor(department: string, designation: string | null | undefined): number {
    const name = this.normalizeHierarchyRole(designation);
    const levels = department === 'SERVICES'
      ? [
          'ENGINEER', 'SRENGINEER', 'TSM', 'RSM', 'ZSM',
          'DEPUTYMANAGER', 'MANAGER', 'SENIORMANAGER',
          'ASSISTANTGENERALMANAGER', 'DEPUTYGENERALMANAGER', 'GENERALMANAGER', 'VP', 'NATIONALHEAD'
        ]
      : ['COMMANDO', 'TSM', 'RSM', 'ZSM', 'VP', 'GENERALMANAGER', 'NATIONALHEAD'];
    return levels.indexOf(name);
  }

  private reportingRolesFor(department: string, designation: string | null | undefined): string[] {
    const role = this.normalizeHierarchyRole(designation);
    if (role === 'ZSM') return ['VP', 'GENERALMANAGER', 'NATIONALHEAD'];
    if (role === 'RSM') return ['ZSM'];
    if (role === 'TSM') return ['RSM', 'ZSM'];
    if (department === 'SERVICES') {
      if (role === 'ENGINEER') return ['SRENGINEER', 'TSM', 'RSM', 'ZSM'];
      if (role === 'SRENGINEER') return ['TSM', 'RSM', 'ZSM'];
    } else if (role === 'COMMANDO') {
      return ['TSM', 'RSM', 'ZSM'];
    }
    return [];
  }

  private normalizeDepartmentKey(value: unknown): string {
    const normalized = String(value ?? '').toUpperCase().replace(/[^A-Z]/g, '');
    if (normalized.includes('SALE')) return 'SALES';
    if (normalized.includes('SERVICE')) return 'SERVICES';
    if (normalized.includes('DMS')) return 'DMS';
    if (normalized.includes('FINANCE')) return 'FINANCE';
    return normalized;
  }

  onDepartmentChange(value: string | number): void {
    this.employeeData.department = String(value);
    this.employeeData.designationId = '';
    this.restrictLoginDepartmentsToEmployeeDepartment();
    this.loadReportingToOptions();
  }

  onDesignationChange(value: string | number): void {
    this.employeeData.designationId = value;
    this.employeeData.reportingTo = '';
    if (!this.requiresDealerMapping) {
      this.addedDealers = [];
      this.syncPayloadFromAddedDealers();
    }
    this.loadReportingToOptions();
  }

  isLoginDepartmentAllowed(name: string): boolean {
    return !this.isHierarchyDepartment
      || this.normalizeDepartmentKey(name) === this.selectedMasterDepartmentKey;
  }

  private restrictLoginDepartmentsToEmployeeDepartment(): void {
    if (!this.isHierarchyDepartment) return;
    this.selectedDepartments = this.selectedDepartments.filter(department =>
      this.normalizeDepartmentKey(department) === this.selectedMasterDepartmentKey);
  }

  // =====================================================
  // EMPLOYEE PROFILE MASTER
  // =====================================================

  private readonly defaultProfiles = [
    { id: 5, profileName: 'City Head',     sortOrder: 1 },
    { id: 4, profileName: 'District Head', sortOrder: 2 },
    { id: 2, profileName: 'Zone Head',     sortOrder: 3 },
    { id: 3, profileName: 'State Head',    sortOrder: 4 },
    { id: 1, profileName: 'National Head', sortOrder: 5 },
  ];

  loadAllProfiles(): void {
    this.allProfiles = [...this.defaultProfiles];

    this.subscribeToPageLoad(this.employeeProfileMasterService.getAll(), (res: any[]) => {
        if (!res?.length) return;

        const normalised = res
          .map(p => ({
            id:          p.id          ?? p.Id          ?? 0,
            profileName: p.profileName ?? p.ProfileName ?? p.profile_name ?? '',
            sortOrder:   p.sortOrder   ?? p.SortOrder   ?? p.sort_order   ?? 0,
          }))
          .filter(p => p.id > 0 && !!p.profileName)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        if (normalised.length) { this.allProfiles = normalised; }

        const saved = this.pendingProfileId;
        if (saved > 0) { setTimeout(() => { this.pendingProfileId = saved; }, 0); }
      }, (err) => console.warn('EmployeeProfileMaster API error — using fallback:', err?.status));
  }

  // =====================================================
  // ZONE → DEALER MULTI-ZONE SELECTION
  // =====================================================

  loadZones(): void {
    this.subscribeToPageLoad(
      this.zoneMasterService.getZoneDealerCounts(),
      r => this.zoneCounts = r,
      err => console.error('Zone dealer counts error', err)
    );
    this.subscribeToPageLoad(this.zoneMasterService.getZones(), (res: ZoneViewModel[]) => {
        this.zones = [...new Map((res ?? []).filter(z => !!z.zone).map(z => [z.zone, z])).values()]
          .sort((a, b) => a.zone.localeCompare(b.zone));
      }, (err) => console.error('Zone load error', err));
  }

  get currentZoneSelection(): Set<number> {
    if (!this.selectedZone) return new Set();
    if (!this.zoneSelectionMap.has(this.selectedZone)) {
      const selectedIds = this.isAllZonesSelected
        ? this.addedDealers.map(row => Number(row.dealerId))
        : this.addedDealers
            .filter(row => row.zone === this.selectedZone)
            .map(row => Number(row.dealerId));
      this.zoneSelectionMap.set(
        this.selectedZone,
        new Set(selectedIds.filter(id => Number.isInteger(id) && id > 0))
      );
    }
    return this.zoneSelectionMap.get(this.selectedZone)!;
  }

  get isAllZonesSelected(): boolean {
    return this.selectedZone === this.allZonesValue;
  }

  isDealerSelected(dealerId: number): boolean {
    return this.currentZoneSelection.has(dealerId);
  }

  toggleDealer(dealerId: number): void {
    const sel = this.currentZoneSelection;
    sel.has(dealerId) ? sel.delete(dealerId) : sel.add(dealerId);
  }

  toggleSelectAll(event: any): void {
    const sel = this.currentZoneSelection;
    if (event.target.checked) {
      this.filteredZoneDealers.forEach(d => sel.add(d.dealerId));
    } else {
      this.filteredZoneDealers.forEach(d => sel.delete(d.dealerId));
    }
  }

  get allFilteredSelected(): boolean {
    const sel = this.currentZoneSelection;
    return this.filteredZoneDealers.length > 0
        && this.filteredZoneDealers.every(d => sel.has(d.dealerId));
  }

  get filteredZoneDealers(): ZoneDealerViewModel[] {
    const term = this.dealerSearchTerm.trim().toLowerCase();
    const stateFilter = this.dealerStateFilter.trim().toLowerCase();
    if (!term && !stateFilter) return this.zoneDealers;
    return this.zoneDealers.filter(d =>
      (!stateFilter || (d.stateName || d.state || '').trim().toLowerCase() === stateFilter) &&
      (!term ||
        d.dealerName?.toLowerCase().includes(term) ||
        d.dealerCode?.toLowerCase().includes(term) ||
        d.cityName?.toLowerCase().includes(term) ||
        (d.stateName || d.state)?.toLowerCase().includes(term))
    );
  }

  get dealerStateOptions(): string[] {
    return [...new Set(this.zoneDealers
      .map(dealer => String(dealer.stateName || dealer.state || '').trim())
      .filter(Boolean))]
      .sort((left, right) => left.localeCompare(right));
  }

  // ---------- 26.11.2026 helpers for the zone-wise UI ----------

  /** dealers already in the Added table for the zone shown */
  get currentZoneAddedCount(): number {
    return this.isAllZonesSelected
      ? this.addedDealers.length
      : this.addedDealerCountsByZone.get(this.selectedZone) ?? 0;
  }

  /** selection differs from what is already added -> Add / Update button enabled */
  get currentZoneDirty(): boolean {
    const sel = this.currentZoneSelection;
    const added = this.isAllZonesSelected
      ? this.addedDealerIds
      : this.addedDealerIdsByZone.get(this.selectedZone) ?? this.emptyDealerIds;
    if (sel.size !== added.size) return true;
    for (const id of sel) if (!added.has(id)) return true;
    return false;
  }

  /** one chip per zone in the Added table: zone + count */
  get addedZoneSummary(): { zone: string; count: number }[] {
    return this.addedZoneSummaryCache;
  }

  get filteredAddedDealers(): any[] {
    const q = this.addedSearch.trim().toLowerCase();
    return this.addedDealers.filter(r =>
      (!this.addedZoneFilter || (r.zone || '—') === this.addedZoneFilter) &&
      (!q || `${r.dealerName} ${r.dealerCode} ${r.cityName || ''} ${r.stateName || ''}`.toLowerCase().includes(q)));
  }

  /** open a zone from its chip (shows that zone's dealers with the added ones ticked) */
  openZone(zone: string): void {
    if (!zone || zone === '—' || zone === this.allZonesValue || zone === this.selectedZone) return;
    this.selectedZone = zone;
    this.onZoneChange();
  }

  zoneCount(zone: string): number | null {
    const z = this.zoneCounts?.zones?.find(x => (x.zone || '').toLowerCase() === (zone || '').toLowerCase());
    return z ? z.total : null;
  }

  isAddedInZone(dealerId: number): boolean {
    return this.isAllZonesSelected
      ? this.addedDealerIds.has(dealerId)
      : this.addedDealerIdsByZone.get(this.selectedZone)?.has(dealerId) ?? false;
  }

  clearCurrentZoneSelection(): void {
    this.currentZoneSelection.clear();
  }

  private sortAddedDealers(): void {
    this.addedDealers.sort((a, b) =>
      (a.zone || '').localeCompare(b.zone || '') || (a.dealerName || '').localeCompare(b.dealerName || ''));
  }

  get currentZoneCheckedCount(): number {
    return this.currentZoneSelection.size;
  }

  onZoneChange(): void {
    this.zoneDealers      = [];
    this.dealerSearchTerm = '';
    this.dealerStateFilter = '';

    if (!this.selectedZone) return;

    const zone = this.selectedZone;
    const cached = this.zoneDealerCache.get(zone);
    if (cached) { this.zoneDealers = cached; return; }

    this.loadingDealers = true;
    const dealers$ = this.isAllZonesSelected
      ? this.zoneMasterService.getAllDealersForMapping()
      : this.zoneMasterService.getDealersByZone(zone);
    dealers$.subscribe({
      next: (res: ZoneDealerViewModel[]) => {
        const dealers = res ?? [];
        this.zoneDealerCache.set(zone, dealers);
        if (this.selectedZone === zone) {
          this.zoneDealers = dealers;
        }
        this.loadingDealers = false;
      },
      error: (err) => {
        console.error('Zone dealers load error', err);
        this.loadingDealers = false;
      },
    });
  }

  onAddZoneDealers(): void {
    if (!this.selectedZone) return;

    // 26.11.2026 - an empty selection is allowed: it removes this zone's dealers (Update)
    const sel = this.currentZoneSelection;
    if (sel.size === 0 && this.currentZoneAddedCount === 0) return;

    if (this.isAllZonesSelected) {
      const seen = new Set<number>();
      this.addedDealers = this.zoneDealers
        .filter(dealer => {
          if (!sel.has(dealer.dealerId) || seen.has(dealer.dealerId)) return false;
          seen.add(dealer.dealerId);
          return true;
        })
        .map(dealer => ({
          zone:       dealer.zone || '—',
          dealerId:   dealer.dealerId,
          dealerName: dealer.dealerName,
          dealerCode: dealer.dealerCode,
          cityName:   dealer.cityName ?? dealer.city,
          stateName:  dealer.stateName || dealer.state,
          isActive:   dealer.isActive,
        }));
      this.addedDealers.forEach(row => this.assignedDealersMap.delete((row.dealerCode || '').trim()));
      this.sortAddedDealers();
      this.syncPayloadFromAddedDealers();
      return;
    }

    const zone = this.selectedZone;

    this.addedDealers = this.addedDealers.filter(row => row.zone !== zone);

    this.zoneDealers
      .filter(d => sel.has(d.dealerId))
      .forEach(d => {
        this.addedDealers.push({
          zone,
          dealerId:   d.dealerId,
          dealerName: d.dealerName,
          dealerCode: d.dealerCode,
          cityName:   d.cityName ?? d.city,
          stateName:  d.stateName || d.state,
          isActive:   d.isActive,
        });

        this.assignedDealersMap.delete((d.dealerCode || '').trim());
      });

    this.sortAddedDealers();
    this.syncPayloadFromAddedDealers();
  }

  removeAddedDealer(dealerId: number, zone: string): void {
    const removedRow = this.addedDealers.find(r => r.dealerId === dealerId && r.zone === zone);

    this.addedDealers = this.addedDealers
      .filter(r => !(r.dealerId === dealerId && r.zone === zone));
    this.zoneSelectionMap.get(zone)?.delete(dealerId);

    if (removedRow) {
      const code = (removedRow.dealerCode || '').trim();
      const original = this.originalAssignedDealersMap.get(code);
      if (original) {
        this.assignedDealersMap.set(code, original);
      }
    }

    this.syncPayloadFromAddedDealers();
  }

  private pruneStaleAssignments(): void {
    if (!this.addedDealers.length || this.assignedDealersMap.size === 0) return;

    const stillValid: any[] = [];

    this.addedDealers.forEach(row => {
      const code     = (row.dealerCode || '').trim();
      const conflict = this.assignedDealersMap.get(code);

      if (conflict) {
        this.zoneSelectionMap.get(row.zone)?.delete(row.dealerId);
        this.removedDueToReassignment.push({
          dealerName: row.dealerName,
          assignedTo: conflict.employeeName || conflict.employeeCode,
        });
      } else {
        stillValid.push(row);
      }
    });

    if (this.removedDueToReassignment.length) {
      this.addedDealers = stillValid;
      this.syncPayloadFromAddedDealers();
    }
  }

  private syncPayloadFromAddedDealers(): void {
    this.rebuildAddedDealerIndexes();
    const zones = [...new Set(this.addedDealers.map(r => r.zone).filter(z => !!z && z !== '—'))];
    this.employeeData.mappedZones    = zones.join(',');
    this.employeeData.mappedZoneIds  = this.addedDealers.map(r => r.dealerId).join(',');
    this.employeeData.dealerCode     = this.addedDealers.map(r => r.dealerCode).join(',');
    this.selectedLocations           = this.addedDealers.map(r => r.dealerCode);
    this.zoneSelectionMap.set(
      this.allZonesValue,
      new Set(this.addedDealers.map(row => Number(row.dealerId)).filter(id => Number.isInteger(id) && id > 0))
    );
  }

  private rebuildAddedDealerIndexes(): void {
    this.addedDealerIds.clear();
    this.addedDealerIdsByZone.clear();
    this.addedDealerCountsByZone.clear();

    const zoneCounts = new Map<string, number>();
    this.addedDealers.forEach(row => {
      const zone = row.zone || '—';
      const dealerId = Number(row.dealerId);
      zoneCounts.set(zone, (zoneCounts.get(zone) ?? 0) + 1);

      if (!Number.isInteger(dealerId) || dealerId <= 0) return;
      this.addedDealerIds.add(dealerId);

      let zoneDealerIds = this.addedDealerIdsByZone.get(zone);
      if (!zoneDealerIds) {
        zoneDealerIds = new Set<number>();
        this.addedDealerIdsByZone.set(zone, zoneDealerIds);
      }
      zoneDealerIds.add(dealerId);
    });

    this.addedDealerCountsByZone = zoneCounts;
    this.addedZoneSummaryCache = [...zoneCounts.entries()]
      .map(([zone, count]) => ({ zone, count }))
      .sort((left, right) => left.zone.localeCompare(right.zone));
  }

  trackByDealerId(_index: number, dealer: ZoneDealerViewModel): number {
    return dealer.dealerId;
  }

  trackByAddedDealer(_index: number, dealer: { zone: string; dealerId: number }): string {
    return `${dealer.zone}:${dealer.dealerId}`;
  }

  /**
   * 26.11.2026 - edit mode: rebuild the Added table from mappedZones / mappedZoneIds.
   * All zones load together (forkJoin) so the table is built once, in zone order, and the
   * first saved zone opens with its full dealer list (added dealers ticked) so more can be added.
   * A saved dealer that is no longer in its zone is kept (code from the saved dealerCode list)
   * instead of being silently dropped on the next Save.
   */
  private restoreZoneDealerSelections(data: any): void {
    if (!data.mappedZones || !data.mappedZoneIds) return;

    const savedZones: string[] = String(data.mappedZones)
      .split(',').map((z: string) => z.trim()).filter(Boolean);
    const savedIds: number[] = String(data.mappedZoneIds)
      .split(',').map((id: string) => Number(id.trim())).filter(Boolean);
    const savedCodes: string[] = String(data.dealerCode || '')
      .split(',').map((c: string) => c.trim());

    if (!savedZones.length || !savedIds.length) return;

    const calls = savedZones.map(zone =>
      this.zoneMasterService.getDealersByZone(zone).pipe(catchError(() => of([] as ZoneDealerViewModel[]))));

    this.subscribeToPageLoad(forkJoin(calls), results => {
      const found = new Set<number>();

      results.forEach((res, i) => {
        const zone = savedZones[i];
        const list = res ?? [];
        this.zoneDealerCache.set(zone, list);

        const matched = list.filter(d => savedIds.includes(d.dealerId) && !found.has(d.dealerId));
        this.zoneSelectionMap.set(zone, new Set<number>(matched.map(d => d.dealerId)));

        matched.forEach(d => {
          found.add(d.dealerId);
          this.addedDealers.push({
            zone,
            dealerId:   d.dealerId,
            dealerName: d.dealerName,
            dealerCode: d.dealerCode,
            cityName:   d.cityName ?? d.city,
            stateName:  d.stateName || d.state,
            isActive:   d.isActive
          });
        });
      });

      // saved but not found in any zone list any more - keep them
      savedIds.forEach((id, idx) => {
        if (found.has(id)) return;
        const code = savedCodes[idx] || '';
        this.addedDealers.push({
          zone: '—',
          dealerId: id,
          dealerName: code || `Dealer #${id}`,
          dealerCode: code,
          cityName: '',
          stateName: '',
          notInZone: true
        });
      });

      this.sortAddedDealers();
      this.syncPayloadFromAddedDealers();
      this.pruneStaleAssignments();

      // open the first saved zone so its dealers are visible straight away
      if (!this.selectedZone) {
        this.selectedZone = savedZones[0];
        this.zoneDealers = this.zoneDealerCache.get(savedZones[0]) ?? [];
      }
    }, err => console.error('Saved zone dealer load error', err));
  }

  // =====================================================
  // ASSIGNED DEALERS
  // =====================================================

  loadAssignedDealers(): void {
    const excludeId = this.employeeData?.id || 0;

    this.subscribeToPageLoad(this.bgEmployeeService.getAssignedDealers(excludeId), (res: any[]) => {
        this.assignedDealersMap.clear();
        this.originalAssignedDealersMap.clear();

        (res ?? []).forEach(a => {
          const code = String(a.dealerCode ?? a.DealerCode ?? '').trim();
          if (!code) return;

          const info = {
            employeeCode: a.employeeCode ?? a.EmployeeCode ?? '',
            employeeName: a.employeeName ?? a.EmployeeName ?? '',
          };

          this.assignedDealersMap.set(code, info);
          this.originalAssignedDealersMap.set(code, info);
        });

        this.pruneStaleAssignments();
      }, (err) => console.error('Assigned dealers load error', err));
  }

  getDealerAssignment(dealerCode: string): { employeeCode: string; employeeName: string } | null {
    return this.assignedDealersMap.get((dealerCode || '').trim()) ?? null;
  }

  // =====================================================
  // DEPARTMENT -> ROLES
  // =====================================================

  @HostListener('document:click')
  closeCategoryDropdown(): void {
    this.isCategoryDropdownOpen = false;
  }

  loadDepartmentOptions(): void {
    this.departmentOptions = this.departments
      .filter(d => d.isActive)
      .map(d => ({ id: String(d.departmentId), name: d.departmentName }));
  }

  loadAllRoles(): void {
    this.subscribeToPageLoad(
      this.roleService.getRoles(),
      (res: any[]) => { this.allRoles = (res ?? []).map(r => ({ name: r.name ?? r.Name })); },
      (err) => console.error('Role load error', err)
    );
  }

  isDepartmentSelected(dept: string): boolean {
    return this.selectedDepartments.includes(dept);
  }

  onDepartmentToggle(dept: string, event: any): void {
    if (this.isHierarchyDepartment && !this.isLoginDepartmentAllowed(dept)) {
      event.target.checked = false;
      return;
    }
    if (event.target.checked) {
      if (!this.selectedDepartments.includes(dept)) this.selectedDepartments.push(dept);

      this.subscribeToPageLoad(
        this.roleService.getByCategory(dept),
        (res: any[]) => { this.rolesByDepartment[dept] = this.toRoleOptions(res); },
        () => { this.rolesByDepartment[dept] = []; }
      );
    } else {
      this.selectedDepartments = this.selectedDepartments.filter(d => d !== dept);
      const removed = (this.rolesByDepartment[dept] ?? []).map(r => r.name);
      delete this.rolesByDepartment[dept];
      this.selectedRoles = this.selectedRoles.filter(r => !removed.includes(r));
    }
  }

  /**
   * 26.11.2026 - api/Role/by-category returns { roleId, roleName }; the old mapping read r.name,
   * so every role came through without a name and could never be ticked -> Save stayed disabled.
   */
  private toRoleOptions(res: any[] | null | undefined): { name: string }[] {
    return (res ?? [])
      .map(r => ({ name: (r?.roleName ?? r?.RoleName ?? r?.name ?? r?.Name ?? '').toString().trim() }))
      .filter(r => !!r.name);
  }

  isRoleSelected(role: string): boolean {
    return this.selectedRoles.includes(role);
  }

  toggleRole(role: string, event: any): void {
    if (event.target.checked) {
      if (!this.selectedRoles.includes(role)) this.selectedRoles.push(role);
    } else {
      this.selectedRoles = this.selectedRoles.filter(r => r !== role);
    }
  }

  // =====================================================
  // DIGIT-ONLY INPUT HELPER
  // =====================================================

  onlyDigits(event: any, field: 'mobile' | 'pincode', maxLen: number): void {
    let value = String(event.target.value || '').replace(/\D/g, '');
    if (value.length > maxLen) value = value.slice(0, maxLen);
    this.employeeData[field] = value;
    event.target.value       = value;
  }

  // =====================================================
  // VALIDATION
  // =====================================================

  private validateForm(): boolean {
    this.errors = {};
    let valid   = true;
    const hierarchyErrors: string[] = [];

    if (!this.employeeData.designationId) {
      this.errors.designation = 'Select a designation.';
      valid = false;
    }

    if (!this.isValidMethodOfPayment(this.employeeData.methodOfPayment)) {
      this.errors.methodOfPayment = 'Enter a whole number greater than or equal to zero.';
      valid = false;
    }

    if (this.employeeData.actingManagerEmployeeId) {
      const effectiveFrom = String(this.employeeData.actingManagerEffectiveFrom ?? '');
      const effectiveUntil = String(this.employeeData.actingManagerEffectiveUntil ?? '');
      if (!effectiveFrom) {
        this.errors.actingManager = 'Select when the acting manager coverage starts.';
        valid = false;
      } else if (effectiveUntil && effectiveUntil < effectiveFrom) {
        this.errors.actingManager = 'The acting manager end date cannot be before its start date.';
        valid = false;
      }
    }

    if (this.isHierarchyDepartment && !this.employeeData.createLogin)
      hierarchyErrors.push('Enable a login account for ticket assignment access.');

    const mobile = String(this.employeeData.mobile ?? '').trim();
    if (!mobile) {
      this.errors.mobile = 'Mobile number is required.';
      valid = false;
    } else if (!/^\d{10}$/.test(mobile)) {
      this.errors.mobile = 'Mobile number must be exactly 10 digits.';
      valid = false;
    }

    const pincode = String(this.employeeData.pincode ?? '').trim();
    if (!pincode) {
      this.errors.pincode = 'Pincode is required.';
      valid = false;
    } else if (!/^\d{6}$/.test(pincode)) {
      this.errors.pincode = 'Pincode must be exactly 6 digits.';
      valid = false;
    }

    if (this.employeeData.createLogin && !this.isEditMode) {
      const pwd    = String(this.employeeData.password ?? '');
      const strong = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/;
      if (!strong.test(pwd)) {
        this.errors.password =
          'Password must be at least 6 chars with uppercase, lowercase, digit & special character.';
        valid = false;
      }
    }

    if (hierarchyErrors.length) valid = false;
    if (!valid) {
      const messages = [
        this.errors.mobile,
        this.errors.pincode,
        this.errors.password,
        this.errors.designation,
        this.errors.methodOfPayment,
        this.errors.actingManager,
        ...hierarchyErrors
      ].filter(Boolean);
      alert(messages.join('\n'));
    }

    return valid;
  }

  private isValidMethodOfPayment(value: unknown): boolean {
    if (value === null || value === undefined || String(value).trim() === '') return false;
    const methodOfPayment = Number(value);
    return Number.isInteger(methodOfPayment) && methodOfPayment >= 0;
  }

  /** 26.11.2026 - what still blocks Save (shown under the buttons) */
  get saveBlockers(): string[] {
    const d = this.employeeData;
    const out: string[] = [];
    if (!d.designationId) out.push('Designation');
    if (!this.isValidMethodOfPayment(d.methodOfPayment)) out.push('valid Method of Payment');
    if (!d.firstName?.trim()) out.push('First Name');
    if (!d.lastName?.trim()) out.push('Last Name');
    if (!d.gender) out.push('Gender');
    if (!/^\d{10}$/.test(String(d.mobile ?? ''))) out.push('Mobile (10 digits)');
    if (!d.state) out.push('State');
    if (!d.city) out.push('City');
    if (!/^\d{6}$/.test(String(d.pincode ?? ''))) out.push('Pincode (6 digits)');
    if (!d.dateOfJoin) out.push('Date of Joining');
    if (!d.dateOfBirth) out.push('Date of Birth');
    if (!d.effectiveDate) out.push('Effective Date');
    if (!d.department) out.push('Department');
    if (this.requiresDealerMapping && this.addedDealers.length === 0)
      out.push('at least one dealer (Zone & Dealer Mapping)');
    if (this.isHierarchyDepartment && !d.createLogin)
      out.push('Login account for ticket access');
    if (d.createLogin) {
      if (!d.emailId?.trim()) out.push('Login Email ID');
      if (!this.isEditMode && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(String(d.password ?? '')))
        out.push('Password (min 6 with upper, lower, number and symbol)');
    }
    return out;
  }

  get isFormValid(): boolean {
    const d = this.employeeData;

    const coreFilled =
      !!d.firstName?.trim() &&
      !!d.lastName?.trim() &&
      !!d.gender &&
      !!d.designationId &&
      this.isValidMethodOfPayment(d.methodOfPayment) &&
      /^\d{10}$/.test(String(d.mobile ?? '')) &&
      !!d.state && !!d.city &&
      /^\d{6}$/.test(String(d.pincode ?? '')) &&
      !!d.dateOfJoin && !!d.dateOfBirth && !!d.effectiveDate && !!d.department &&
      (!this.requiresDealerMapping || this.addedDealers.length > 0) &&
      (!this.isHierarchyDepartment || !!d.createLogin);

    if (!coreFilled) return false;

    if (d.createLogin) {
      const strongPwd = this.isEditMode
        ? true
        : /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,}$/.test(String(d.password ?? ''));

      const emailOk    = !!d.emailId?.trim();
      if (!emailOk || !strongPwd) return false;
    }

    return true;
  }

  // =====================================================
  // SUBMIT
  // =====================================================

  onSubmit(form: any): void {
    if (!this.validateForm()) return;
    this.saveErrorMessage = '';

    const roleMappings: { category: string; roleName: string }[] = [];
    this.selectedDepartments.forEach(dept => {
      (this.rolesByDepartment[dept] ?? []).forEach(r => {
        if (this.selectedRoles.includes(r.name)) {
          roleMappings.push({ category: dept, roleName: r.name });
        }
      });
    });

    const directDealerAssignments = this.requiresDealerMapping ? this.addedDealers : [];
    const zones       = [...new Set(directDealerAssignments.map(r => r.zone).filter(z => !!z && z !== '—'))];
    const dealerIds   = directDealerAssignments.map(r => r.dealerId);
    const dealerCodes = directDealerAssignments.map(r => r.dealerCode);

    const payload = {
      id:            this.employeeData.id || 0,
      employeeCode:  this.employeeData.employeeCode,
      firstName:     this.employeeData.firstName,
      lastName:      this.employeeData.lastName,
      gender:        this.employeeData.gender,
      mobile:        this.employeeData.mobile,
      emailId:       this.employeeData.createLogin ? this.employeeData.emailId : null,
      password:      this.employeeData.createLogin ? (this.employeeData.password || null) : null,
      state:         Number(this.employeeData.state),
      city:          Number(this.employeeData.city),
      pincode:       this.employeeData.pincode,
      dateOfJoin:    this.employeeData.dateOfJoin,
      dateOfBirth:   this.employeeData.dateOfBirth,
      effectiveDate: this.employeeData.effectiveDate,
      reportingTo:   this.employeeData.reportingTo,
      actingManagerEmployeeId: this.employeeData.actingManagerEmployeeId
        ? Number(this.employeeData.actingManagerEmployeeId)
        : null,
      actingManagerEffectiveFrom: this.employeeData.actingManagerEmployeeId
        ? this.dateFieldToIso(this.employeeData.actingManagerEffectiveFrom, false)
        : null,
      actingManagerEffectiveUntil: this.employeeData.actingManagerEmployeeId && this.employeeData.actingManagerEffectiveUntil
        ? this.dateFieldToIso(this.employeeData.actingManagerEffectiveUntil, true)
        : null,
      isActive:      this.employeeData.isActive ?? true,
      department:    this.employeeData.department ? Number(this.employeeData.department) : null,
      designationId: this.employeeData.designationId ? Number(this.employeeData.designationId) : null,
      payrollCode: this.employeeData.payrollCode?.trim() || null,
      dateOfAnniversary: this.employeeData.dateOfAnniversary || null,
      panNo: this.employeeData.panNo?.trim() || null,
      qualification: this.employeeData.qualification?.trim() || null,
      ledgerCode: this.employeeData.ledgerCode?.trim() || null,
      methodOfPayment: Number(this.employeeData.methodOfPayment ?? 0),
      bankName: this.employeeData.bankName?.trim() || null,
      ifscCode: this.employeeData.ifscCode?.trim() || null,
      micrCode: this.employeeData.micrCode?.trim() || null,
      accountNo: this.employeeData.accountNo?.trim() || null,
      loginRequired: this.employeeData.loginRequired?.trim() || null,
      dateOfExit: this.employeeData.dateOfExit || null,
      baseLocation: this.employeeData.baseLocation?.trim() || null,
      zoneCode: this.employeeData.zoneCode?.trim() || null,

      profileId:    this.pendingProfileId > 0 ? this.pendingProfileId : null,
      profileImage: this.imagePreview as string,
      email: this.employeeData.email?.trim() || null,

      mappedZones:   zones.join(','),
      mappedZoneIds: dealerIds.join(','),
      mappedZoneMasterIds: this.employeeData.mappedZoneMasterIds ?? null,
      dealerCode:    dealerCodes.join(','),
      locationCode:  dealerCodes.join(','),

      createLogin:         this.employeeData.createLogin ?? false,
      selectedDepartments: this.employeeData.createLogin ? this.selectedDepartments : [],
      roles:               this.employeeData.createLogin ? this.selectedRoles       : [],
      roleMappings:        this.employeeData.createLogin ? roleMappings              : [],

      // NEW — TSM traceability fields
      tsmCode:      this.tsmCode || null,
      areaOfficeId: this.employeeData.areaOfficeId || null,

      createdBy:   'admin',
      createdDate: new Date(),
      updatedBy:   'admin',
      updatedDate: new Date(),
    };

    const save$ = this.isEditMode
      ? this.bgEmployeeService.updateEmployee(payload)
      : this.bgEmployeeService.saveEmployee(payload);

    save$.subscribe({
      next: () => {
        alert(this.isEditMode ? 'Employee Updated Successfully' : 'Employee Saved Successfully');
        this.afterSave();
      },
      error: (err) => {
        const action = this.isEditMode ? 'update' : 'save';
        this.saveErrorMessage = `Could not ${action} employee. ${this.extractSaveError(err)}`;
        console.error('BG employee save failed.', { status: err?.status });
      },
    });
  }

  private extractSaveError(error: any): string {
    const body = error?.error ?? error;
    if (typeof body === 'string') {
      const text = body.trim();
      if (!text) return this.saveErrorFallback(error);
      try {
        return this.extractProblemMessage(JSON.parse(text)) ?? this.saveErrorFallback(error);
      } catch {
        return text;
      }
    }
    return this.extractProblemMessage(body) ?? this.saveErrorFallback(error);
  }

  private extractProblemMessage(body: any): string | null {
    const validationErrors = body?.errors;
    if (validationErrors && typeof validationErrors === 'object') {
      const messages = Object.values(validationErrors)
        .flatMap(value => Array.isArray(value) ? value : [value])
        .filter(value => typeof value === 'string' && value.trim());
      if (messages.length) return messages.join(' ');
    }
    const message = body?.message || body?.detail || body?.title;
    if (typeof message !== 'string' || !message.trim()) return null;
    try {
      const nested = JSON.parse(message);
      if (nested && typeof nested === 'object') {
        const nestedMessage = nested.message || nested.detail || nested.title;
        if (typeof nestedMessage === 'string' && nestedMessage.trim()) return nestedMessage;
        const nestedErrors = nested.errors;
        if (nestedErrors && typeof nestedErrors === 'object') {
          const nestedMessages = Object.values(nestedErrors)
            .flatMap(value => Array.isArray(value) ? value : [value])
            .filter(value => typeof value === 'string' && value.trim());
          if (nestedMessages.length) return nestedMessages.join(' ');
        }
        return null;
      }
    } catch {
      return message;
    }
    return message;
  }

  private saveErrorFallback(error: any): string {
    return error?.status
      ? `The server returned HTTP ${error.status}. Check the API logs for the underlying error.`
      : 'The server returned an unreadable error response. Check the API logs for details.';
  }

  private afterSave(): void {
    this.router.navigate(['/bgemployee-master']);
  }

  // =====================================================
  // FILE SELECT
  // =====================================================

  onFileSelect(event: any): void {
    this.selectedFile = event.target.files[0];
    if (this.selectedFile) {
      const reader  = new FileReader();
      reader.onload = (e) => { this.imagePreview = e.target?.result!; };
      reader.readAsDataURL(this.selectedFile);
    }
  }

  // =====================================================
  // AUTO-GENERATE EMPLOYEE CODE
  // =====================================================

  generateEmployeeCode(dealerCode: string): void {
    const prefix = 'BGTag';

    this.subscribeToPageLoad(this.bgEmployeeService.getEmployees(), (employees: any[]) => {
        let maxSeq = 0;
        (employees ?? []).forEach(e => {
          const code: string = e?.employeeCode ?? '';
          if (code.startsWith(prefix)) {
            const num = parseInt(code.substring(prefix.length), 10);
            if (!isNaN(num) && num > maxSeq) maxSeq = num;
          }
        });
        this.employeeData.employeeCode =
          prefix + (maxSeq + 1).toString().padStart(4, '0');
      }, (err) => {
        console.error('Employee code generation error', err);
        this.employeeData.employeeCode = prefix + '0001';
      });
  }

  // =====================================================
  // DATE FORMATTER
  // =====================================================

  formatDate(value: any): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm   = String(d.getMonth() + 1).padStart(2, '0');
    const dd   = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private dateFieldToIso(value: string, endOfDay: boolean): string | null {
    if (!value) return null;
    const time = endOfDay ? '23:59:59.999' : '00:00:00';
    const date = new Date(`${value}T${time}`);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  // =====================================================
  // BACK / CANCEL
  // =====================================================

  backToList(): void {
    this.router.navigate(['/bgemployee-master']);
  }
}