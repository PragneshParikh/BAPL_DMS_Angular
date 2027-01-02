// src\app\components\estimate\estimate.ts
import { Component, OnInit, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, FormArray, Validators } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router, ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';
import { EstimateService, JobTypeDropdownItem } from '../../core/services/estimate.service';
import { ReportService } from '../../core/services/report.service';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { Observable } from 'rxjs';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { JobCardService } from '../../core/services/job-card-service';
import { StorageService } from '../../core/services/storage';
import Swal from 'sweetalert2';

interface PartyDetails {
  partyName: string;
  partyMobile: string;
  address1: string;
  address2: string;
  state?: string;
  city?: string;
  email?: string;
  pin?: string;
}

interface BatteryDetail {
  serialNo?: number;
  batteryNo?: string;
}

interface ComponentDetail {
  serialNo?: number;
  componentNo?: string;
}

interface VehicleDetails {
  chassisNo: string;
  regNo: string;
  modelName: string;
  colorName: string;
  batteries?: BatteryDetail[];
  chargers?: ComponentDetail[];
  motors?: ComponentDetail[];
}

interface VehicleInfoResponse {
  partyDetails: PartyDetails;
  vehicleDetails: VehicleDetails;
}

@Component({
  selector: 'app-estimate',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './estimate.html'
})
export class Estimate implements OnInit {

  form!: FormGroup;

  readonly SUBMENU_ID = 98;
  canCreate = false;
  canEdit = false;
  canDownload = false;

  isSearching = false;
  isSaving = false;
  isSendingEstimate = false;
  searchError = '';
  saveError = '';
  saveSuccess = '';
  emailError = '';
  emailSuccess = '';
  customerFound = false;

  jobTypeList: JobTypeDropdownItem[] = [];

  // ── Edit mode ──
  isEditMode = false;

  // When routed to directly (/estimate/edit/:id) this is read from the URL.
  // When used embedded inside a modal (e.g. from the Estimate List's Edit
  // button) the host passes it in directly via this same @Input().
  @Input() estimateId: number | null = null;

  // True when this component is hosted inside another page's popup/modal
  // (rather than being navigated to as its own routed page). Suppresses the
  // page title and swaps "save then navigate + alert" for emitting `saved`
  // so the host can close its modal and refresh its own list.
  @Input() embedded = false;

  @Output() saved = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  // ── Chassis autosuggest ──
  // 01.01.2027 the SAME vehicles as the job card (B2B + B2C): dealer's sales, DMS job cards, service history,
  // Reg Nos; each row already carries the live vehicle master (components changed last, Reg No, insurance from
  // the VDN form / Vehicle Info Update, customer after Repo Billing / last job card, last km)
  filteredChassisList: any[] = [];
  showChassisDropdown = false;
  chassisSearching = false;
  private chassisTimer: any = null;
  private chassisSub: any = null;
  selectedRow: any = null;
  lastKms: number | null = null;
  regNo = '';
  modelName = '';
  controllerNos: string[] = [];
  converterNos: string[] = [];
  readonly issueTypes = ['Paid', 'U/W', 'FOC'];
  /** fixed-position style of each row's code dropdown (it was cut off inside the scrolling table) */
  rowDropdownStyle: { [index: number]: any } = {};

  // ── Read-only vehicle attributes, sourced live from chassis search ──
  batteryNos: string[] = [];
  motorNos: string[] = [];
  chargerNos: string[] = [];
  private vehicleDetails: VehicleDetails | null = null;
  private estimateDealerCode: string | null = null;
  private loadedEstimateJobTypeId: number | null = null;
  private loadedEstimateJobTypeName: string | null = null;

  // ── Per-row Parts/Labour code autosuggest ──
  rowSuggestions: { [index: number]: any[] } = {};
  rowShowDropdown: { [index: number]: boolean } = {};
  private searchDebounce: any = null;

  // ── Insurance ──
  showInsurancePopup = false;
  showInsuranceDropdown = false;
  insurancelist: any[] = [];
  filteredInsuranceList: any[] = [];
  insuranceParty = '';          // display-only text, resolved from selectedInsuranceId
  insuranceDescription = '';
  surveyorName = '';
  contactNumber = '';
  policyNo = '';
  insValidTill: string | null = null;
  zeroDep: 'Y' | 'N' = 'N';
  selectedInsuranceId: number | null = null;

  constructor(
    private fb: FormBuilder,
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    private estimateService: EstimateService,
    private reportService: ReportService,
    private ledgerMasterService: LedgerMasterService,
    private menuAccess: MenuAccessService,
    private jobCardService: JobCardService,
    private storageService: StorageService
  ) {
    this.form = this.fb.group({
      estimationNo: [{ value: '', disabled: true }],
      estimateDate: [this.getTodayIso()],
      searchNo: [''],
      chassisNo: [''],
      customerName: [''],
      customerAddress: [''],
      customerMobile: [''],
      customerPin: [''],
      customerEmail: [''],
      customerCity: [''],
      customerState: [''],
      kms: [null],
      jobTypeId: [null],
      estimateEmail: ['', Validators.email],
      details: this.fb.array([])
    });
  }

  ngOnInit(): void {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    this.loadJobTypes();
    this.loadInsuranceName();

    // Embedded usage (e.g. the Estimate List's Edit modal) passes the id
    // straight in via @Input(); routed usage reads it from the URL instead.
    const routeIdParam = this.route.snapshot.paramMap.get('id');
    const idToLoad = this.estimateId ?? (routeIdParam ? +routeIdParam : null);

    if (idToLoad) {
      this.isEditMode = true;
      this.estimateId = idToLoad;
      this.loadEstimateForEdit(this.estimateId);
    } else {
      this.loadNextEstimationNo();
    }
  }

  // Lets a host modal close this without saving (e.g. its own header ✕,
  // or a Cancel/Close button rendered here when embedded).
  onClose(): void {
    this.closed.emit();
  }

  // Only relevant for the routed (non-embedded) page — the embedded modal
  // version uses onClose()/Cancel instead, since there's no route to
  // navigate away from.
  goBack(): void {
    this.router.navigate(['/estimate']);
  }

  /** 02.01.2027 same rule as the job card: the odometer cannot be less than the last job card / service km */
  get kmsError(): string {
    const v = this.form.get('kms')?.value;
    if (v === null || v === undefined || String(v).trim() === '') return '';
    if (Number(v) < 0) return 'Odometer cannot be negative.';
    if (this.lastKms && Number(v) < this.lastKms) return `Odometer cannot be less than the last job card km (${this.lastKms} km).`;
    return '';
  }

  get detailsArray(): FormArray {
    return this.form.get('details') as FormArray;
  }

  get pageTitle(): string {
    return this.isEditMode ? 'Edit Estimate' : 'New Estimate';
  }

  private loadNextEstimationNo(): void {
    this.estimateService.getNextEstimationNo().subscribe({
      next: (no) => this.form.get('estimationNo')?.setValue(no),
      error: (err) => console.error('Failed to fetch next estimation no', err)
    });
  }

  private loadJobTypes(): void {
    this.estimateService.getJobTypes().subscribe({
      next: (list) => this.jobTypeList = list,
      error: (err) => console.error('Failed to fetch job types', err)
    });
  }


  private getTodayIso(): string {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  // ═══════════════════════════════════════════════════════════════════
  // EDIT MODE — load existing estimate
  // ═══════════════════════════════════════════════════════════════════

  private loadEstimateForEdit(id: number): void {
    this.estimateService.getById(id).subscribe({
      next: (res) => {
        this.estimateDealerCode = res.dealerCode || null;
        this.loadedEstimateJobTypeId = res.jobTypeId ?? null;
        this.loadedEstimateJobTypeName = res.jobTypeName || null;
        this.form.patchValue({
          estimationNo: res.estimationNo,
          estimateDate: res.estimateDate ? res.estimateDate.substring(0, 10) : this.getTodayIso(),
          searchNo: res.chassisNo,
          chassisNo: res.chassisNo,
          customerName: res.customerName,
          customerAddress: res.customerAddress,
          customerMobile: res.customerMobile,
          customerPin: res.customerPin,
          customerEmail: res.customerEmail,
          customerCity: res.customerCity,
          customerState: res.customerState,
          kms: res.kms,
          jobTypeId: res.jobTypeId
        });

        this.customerFound = true;

        // ── Insurance ──
        // These fields are optional on EstimateDetailResponse until the
        // backend adds matching columns — safe to read even if undefined.
        this.selectedInsuranceId = res.insuranceId || null;
        this.insuranceDescription = res.insDescription || '';
        this.surveyorName = res.surveyorName || '';
        this.contactNumber = res.contactNumber || '';
        this.policyNo = res.policyNo || '';
        this.insValidTill = res.insValidTill ? res.insValidTill.substring(0, 10) : null;
        this.zeroDep = res.zeroDepo ? 'Y' : 'N';

        if (this.selectedInsuranceId && this.insurancelist.length) {
          const match = this.insurancelist.find(x => x.id === this.selectedInsuranceId);
          this.insuranceParty = match?.ledgerName || '';
        }

        this.detailsArray.clear();
        (res.details || []).forEach(d => {
          const row = this.newDetailRow(d.itemType as 'Part' | 'Labour', d.id);
          row.patchValue({
            issueType: (d as any).issueType || 'Paid',
            itemCode: d.itemCode,
            itemDescription: d.itemDescription,
            qty: d.qty,
            rate: d.rate,
            discountPercent: d.discountPercent,
            cgstPercent: d.cgstPercent,
            sgstPercent: d.sgstPercent,
            igstPercent: d.igstPercent
          });
          this.detailsArray.push(row);
        });

        // Best-effort: re-fetch battery/motor/charger reference info for the
        // saved chassis. Non-critical — failure here shouldn't block
        // viewing/editing the rest of the estimate.
        if (res.chassisNo) {
          this.loadVehicleReferenceData(res.chassisNo);
        }
      },
      error: (err) => {
        this.saveError = err?.error?.message || 'Failed to load estimate for editing.';
      }
    });
  }

  /** edit mode: vehicle fields only (the saved customer / insurance / km of the estimate stay) */
  private loadVehicleReferenceData(chassisNo: string): void {
    this.jobCardService.getAllInspectedChassis(this.dealerForSearch(), 0, chassisNo, undefined, 'chassis').subscribe({
      next: (rows: any[]) => {
        const key = this.norm(chassisNo);
        const row = (rows || []).find(r => this.norm(r.chassisNumber) === key);
        if (row) this.applyVehicleRow(row, false);
      },
      error: () => { /* reference only */ }
    });
  }

  /** 02.01.2027 dropdown text split around the typed part, for highlighting (same as the job card) */
  hlParts(text: string | null | undefined): { pre: string; hit: string; post: string } {
    const t = String(text ?? '');
    const q = (this.form.get('searchNo')?.value ?? '').toString().trim();
    if (!q) return { pre: t, hit: '', post: '' };
    const i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return { pre: t, hit: '', post: '' };
    return { pre: t.slice(0, i), hit: t.slice(i, i + q.length), post: t.slice(i + q.length) };
  }

  private norm(v: any): string {
    return String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  private dealerForSearch(): any {
    const isSuperAdmin = (this.storageService.getRole() || '').toLowerCase() === 'superadmin';
    return this.estimateDealerCode || (isSuperAdmin ? null : this.storageService.getDealerCode());
  }

  // ═══════════════════════════════════════════════════════════════════
  // CHASSIS AUTOSUGGEST (same search as the job card)
  // ═══════════════════════════════════════════════════════════════════

  onChassisInput(): void {
    clearTimeout(this.chassisTimer);
    const text = (this.form.get('searchNo')?.value ?? '').toString().trim();
    if (!text) { this.filteredChassisList = []; this.showChassisDropdown = false; this.chassisSearching = false; return; }
    this.chassisSearching = true;
    this.showChassisDropdown = true;
    this.chassisTimer = setTimeout(() => this.runChassisSearch(text), 150);
  }

  onChassisFocus(): void {
    if (this.filteredChassisList.length) this.showChassisDropdown = true;
  }

  onChassisBlur(): void {
    setTimeout(() => {
      this.showChassisDropdown = false;
    }, 150);
  }

  private runChassisSearch(text: string, pickExact = false): void {
    this.chassisSub?.unsubscribe();
    this.chassisSearching = true;
    this.chassisSub = this.jobCardService.getAllInspectedChassis(this.dealerForSearch(), 0, text).subscribe({
      next: (rows: any[]) => {
        this.chassisSearching = false;
        this.isSearching = false;
        if ((this.form.get('searchNo')?.value ?? '').toString().trim() !== text) return;   // typed on
        const key = this.norm(text);
        const list = (rows || []).slice().sort((a, b) =>
          (this.norm(a.chassisNumber).startsWith(key) || this.norm(a.registerNo).startsWith(key) ? 0 : 1)
          - (this.norm(b.chassisNumber).startsWith(key) || this.norm(b.registerNo).startsWith(key) ? 0 : 1)
          || String(a.chassisNumber).localeCompare(String(b.chassisNumber)));
        this.filteredChassisList = list.slice(0, 30);
        if (pickExact) {
          const exact = list.find(r => this.norm(r.chassisNumber) === key || (r.registerNo && this.norm(r.registerNo) === key))
            || (list.length === 1 ? list[0] : null);
          if (exact) { this.selectChassisSuggestion(exact); return; }
          this.searchError = list.length
            ? 'Several vehicles match - select one from the list.'
            : 'No vehicle found for this chassis / registration number.';
          this.showChassisDropdown = list.length > 0;
          return;
        }
        this.showChassisDropdown = true;
      },
      error: () => {
        this.chassisSearching = false;
        this.isSearching = false;
        this.searchError = 'Error searching vehicle.';
      }
    });
  }

  selectChassisSuggestion(row: any): void {
    this.showChassisDropdown = false;
    this.searchError = '';
    const changed = this.norm(row.chassisNumber) !== this.norm(this.form.get('chassisNo')?.value);
    if (changed && this.selectedRow) this.clearInsurance();   // another vehicle: its own insurance
    this.form.patchValue({ searchNo: row.chassisNumber });
    this.applyVehicleRow(row, !this.isEditMode || changed);
  }

  // ═══════════════════════════════════════════════════════════════════
  // VEHICLE / CUSTOMER SEARCH
  // ═══════════════════════════════════════════════════════════════════

  onSearchEnter(event: Event): void {
    event.preventDefault();
    this.showChassisDropdown = false;
    this.searchVehicle();
  }

  searchVehicle(): void {
    const value = (this.form.get('searchNo')?.value ?? '').toString().trim();

    if (!value) {
      this.searchError = 'Enter a chassis or registration number to search.';
      this.customerFound = false;
      return;
    }

    this.isSearching = true;
    this.searchError = '';
    this.runChassisSearch(value, true);
  }

  /**
   * 01.01.2027 fills the estimate from a job-card chassis row: vehicle (Reg No, model, the battery / motor / charger /
   * controller / converter changed last), last km, and for a new estimate the customer (latest job card / owner
   * after Repo Billing, else the sale) and the insurance (VDN form / Vehicle Info Update).
   */
  private applyVehicleRow(row: any, fillCustomer: boolean): void {
    this.selectedRow = row;
    this.customerFound = true;
    this.regNo = row.registerNo || '';
    this.modelName = row.modelName || '';
    this.lastKms = row.vehiclePrevkms != null && Number(row.vehiclePrevkms) > 0 ? Number(row.vehiclePrevkms) : null;
    const one = (v: any) => (v ? [String(v)] : []);
    this.batteryNos = one(row.batteryNumber);
    this.motorNos = one(row.motorNo);
    this.chargerNos = one(row.chargerNumber);
    this.controllerNos = one(row.controllerNo);
    this.converterNos = one(row.converterNo);
    this.vehicleDetails = {
      chassisNo: row.chassisNumber, regNo: this.regNo, modelName: this.modelName, colorName: '',
      batteries: [{ serialNo: 1, batteryNo: row.batteryNumber || '' }],
      motors: [{ serialNo: 1, componentNo: row.motorNo || '' }],
      chargers: [{ serialNo: 1, componentNo: row.chargerNumber || '' }]
    };
    this.form.patchValue({ chassisNo: row.chassisNumber });
    if (!fillCustomer) return;

    const lastName = String(row.lastJobPartyName || '').trim();
    this.form.patchValue({
      customerName: lastName || row.customerName || '',
      customerMobile: (lastName ? row.lastJobMobile : row.customerMobile) || row.customerMobile || '',
      customerAddress: lastName ? '' : [row.address1, row.address2].filter(Boolean).join(', '),
      customerPin: lastName ? '' : (row.pin || ''),
      customerEmail: lastName ? '' : (row.customerEmail || ''),
      customerCity: lastName ? '' : (row.city || ''),
      customerState: lastName ? '' : (row.state || '')
    });
    const ledgerId = Number(lastName ? row.lastJobLedgerId : row.customerLedgerId) || 0;
    if (ledgerId) {
      const chassis = row.chassisNumber;
      this.http.get<any>(`${environment.apiUrl}/customer-ledger-lookup/${ledgerId}`).subscribe({
        next: l => {
          if (!l || this.selectedRow?.chassisNumber !== chassis) return;
          this.form.patchValue({
            customerName: l.ledgerName || this.form.get('customerName')?.value,
            customerMobile: l.mobileNumber || this.form.get('customerMobile')?.value,
            customerAddress: [l.address1, l.address2].filter(Boolean).join(', ') || this.form.get('customerAddress')?.value,
            customerPin: l.pin || this.form.get('customerPin')?.value,
            customerEmail: l.email || this.form.get('customerEmail')?.value,
            customerCity: l.city || this.form.get('customerCity')?.value,
            customerState: l.state || this.form.get('customerState')?.value
          });
        },
        error: () => { /* name / mobile of the row stay */ }
      });
    }

    // insurance of the vehicle (only fills what the estimate does not have yet)
    if (!this.hasInsurance && (row.insuranceLedgerId || row.insNo || row.insuranceExpDate)) {
      this.selectedInsuranceId = row.insuranceLedgerId || null;
      this.insuranceParty = row.insuranceCompany
        || this.insurancelist.find(x => x.id === row.insuranceLedgerId)?.ledgerName || '';
      this.policyNo = row.insNo || '';
      this.insValidTill = row.insuranceExpDate ? String(row.insuranceExpDate).substring(0, 10) : null;
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // PARTS & LABOUR — rows
  // ═══════════════════════════════════════════════════════════════════

  private newDetailRow(itemType: 'Part' | 'Labour', id: number = 0): FormGroup {
    return this.fb.group({
      id: [id],
      itemType: [itemType],
      issueType: ['Paid'],   // 01.01.2027 Paid / U/W / FOC
      linkedPartCode: [''],  // 02.01.2027 labour added automatically for this part (not saved)
      itemCode: [''],
      itemDescription: [''],
      qty: [1],
      rate: [0],
      discountPercent: [0],
      cgstPercent: [0],
      sgstPercent: [0],
      igstPercent: [0]
    });
  }
  addPart(): void {
    this.detailsArray.push(this.newDetailRow('Part'));
    const newIndex = this.detailsArray.length - 1;
    this.performItemSearch(newIndex, 100);
  }

  addLabour(): void {
    this.detailsArray.push(this.newDetailRow('Labour'));
    const newIndex = this.detailsArray.length - 1;
    this.performItemSearch(newIndex, 100);
  }

  removeDetail(index: number): void {
    const v = this.detailsArray.at(index)?.value;
    this.detailsArray.removeAt(index);
    // 02.01.2027 removing a part also removes the labour that was added for it
    if (v?.itemType === 'Part') this.removeLinkedRows(String(v.itemCode || '').trim().toUpperCase());
    this.rowSuggestions = {};
    this.rowShowDropdown = {};
  }

  getRowAmount(index: number): number {
    const row = this.detailsArray.at(index).value;
    // 02.01.2027 FOC = free of charge: ₹0, no GST (same as the Repair Bill)
    if (this.isFoc(row.issueType)) return 0;
    const qty = Number(row.qty) || 0;
    const rate = Number(row.rate) || 0;
    const base = qty * rate;
    const discount = base * (Number(row.discountPercent) || 0) / 100;
    const taxable = base - discount;
    const gstPercent = (Number(row.cgstPercent) || 0)
                     + (Number(row.sgstPercent) || 0)
                     + (Number(row.igstPercent) || 0);
    const gst = taxable * gstPercent / 100;
    return Math.round((taxable + gst) * 100) / 100;
  }

    isFoc(issueType: any): boolean { return String(issueType || '').trim().toUpperCase() === 'FOC'; }

  get subTotalParts(): number {
    let total = 0;
    for (const i of this.partIndices) {
      total += this.getRowAmount(i);
    }
    return Math.round(total * 100) / 100;
  }

  get subTotalLabour(): number {
    let total = 0;
    for (const i of this.labourIndices) {
      total += this.getRowAmount(i);
    }
    return Math.round(total * 100) / 100;
  }
  get grandTotal(): number {
    let total = 0;
    for (let i = 0; i < this.detailsArray.length; i++) {
      total += this.getRowAmount(i);
    }
    return Math.round(total * 100) / 100;
  }

  // ═══════════════════════════════════════════════════════════════════
  // PARTS & LABOUR — per-row code autosuggest
  // ═══════════════════════════════════════════════════════════════════

  onItemCodeInput(index: number, event?: Event): void {
    this.placeDropdown(index, event);
    if (this.searchDebounce) clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => this.performItemSearch(index), 250);
  }

  onItemCodeFocus(index: number, event?: Event): void {
    this.placeDropdown(index, event);
    this.performItemSearch(index);
  }

  /** 01.01.2027 the suggestion list opens in front of the page (position: fixed) under the code cell - it was
   *  cut off / hidden behind the next section inside the scrolling table */
  private placeDropdown(index: number, event?: Event): void {
    const cell = (event?.target as HTMLElement | null)?.closest('td');
    if (!cell) return;
    const r = cell.getBoundingClientRect();
    const spaceBelow = window.innerHeight - r.bottom;
    const height = 260;
    this.rowDropdownStyle[index] = {
      position: 'fixed', left: `${r.left}px`, width: `${Math.max(r.width, 460)}px`, zIndex: 2050,
      maxHeight: `${height}px`, overflowY: 'auto',
      ...(spaceBelow < height && r.top > spaceBelow
        ? { bottom: `${window.innerHeight - r.top}px` }
        : { top: `${r.bottom}px` })
    };
  }

  @HostListener('window:scroll')
  @HostListener('window:resize')
  onWindowMove(): void {
    if (Object.values(this.rowShowDropdown).some(v => v)) this.rowShowDropdown = {};
  }

  onItemCodeBlur(index: number): void {
    setTimeout(() => {
      this.rowShowDropdown[index] = false;
    }, 150);
  }

  triggerItemSearch(index: number, event?: Event): void {
    this.placeDropdown(index, event);
    this.performItemSearch(index);
  }

    private performItemSearch(index: number, maxResults: number = 20): void {
      const row = this.detailsArray.at(index);
      const itemType = row.get('itemType')?.value;
      const query = (row.get('itemCode')?.value ?? '').toString().trim();

      // 01.01.2027 parts: Spares Item Master; labour: Labour Rate Master; GST by the customer's state
      const state = (this.form.get('customerState')?.value || '').toString();
      const dealer = this.estimateDealerCode || undefined;
      // 02.01.2027 labour (linked and Add Labour) only for this vehicle's model
      const oemModelId = Number(this.selectedRow?.oemModelId) || null;
      const model = this.modelName || this.selectedRow?.modelName || '';
      const search$: Observable<any[]> = itemType === 'Part'
        ? this.estimateService.searchParts(query, maxResults, state, dealer, oemModelId, model)
        : this.estimateService.searchLabour(query, maxResults, state, dealer, oemModelId, model);

      search$.subscribe({
        next: (results: any[]) => {
          this.rowSuggestions[index] = results;
          this.rowShowDropdown[index] = true;
        },
        error: () => {
          this.rowSuggestions[index] = [];
          this.rowShowDropdown[index] = true;
        }
      });
    }

  selectItemSuggestion(index: number, item: any): void {
    const row = this.detailsArray.at(index);
    const itemType = row.get('itemType')?.value;

    if (itemType === 'Part') {
      const oldKey = String(row.value.itemCode || '').trim().toUpperCase();
      row.patchValue({
        itemCode: item.itemCode,
        itemDescription: item.itemDescription,
        rate: item.rate,
        cgstPercent: item.cgstPercent,
        sgstPercent: item.sgstPercent,
        igstPercent: item.igstPercent
      });

      // 02.01.2027 the part's linked labour (Labour Rate Master, part-wise) follows the part's Issue Type
      this.partLinks[String(item.itemCode || '').trim().toUpperCase()] = item.linkedLabours?.length
        ? item.linkedLabours
        : (item.linkedLabourCode ? [{
            labourCode: item.linkedLabourCode, labourDescription: item.linkedLabourDescription, rate: item.linkedLabourRate,
            cgstPercent: item.linkedLabourCgstPercent, sgstPercent: item.linkedLabourSgstPercent, igstPercent: item.linkedLabourIgstPercent
          }] : []);
      if (oldKey && oldKey !== String(item.itemCode || '').trim().toUpperCase()) this.removeLinkedRows(oldKey);
      this.syncLinkedLabour(row);
    } else {
      row.patchValue({
        linkedPartCode: '',   // picked by hand: no longer managed by its part
        itemCode: item.labourCode,
        itemDescription: item.labourDescription,
        rate: item.rate,
        cgstPercent: item.cgstPercent,
        sgstPercent: item.sgstPercent,
        igstPercent: item.igstPercent
      });
    }

    this.rowShowDropdown[index] = false;
  }

  // ═══════════════════════════════════════════════════════════════════
  // 02.01.2027 LINKED LABOUR of a part (same rule as the Repair Bill)
  //  - U/W part   -> its warranty labour (code WL...) as U/W
  //  - Paid / FOC -> its other linked labour, with the part's Issue Type
  //  Changing the part's Issue Type (or the part) swaps the labour added for it; removing the part removes it.
  //  A labour row added or changed by hand is never touched.
  // ═══════════════════════════════════════════════════════════════════
  private partLinks: { [partCode: string]: any[] } = {};

  onIssueTypeChange(index: number, event?: Event): void {
    const row = this.detailsArray.at(index);
    if (!row || row.value.itemType !== 'Part') return;
    // the value chosen in the dropdown (the form control may not be updated yet when (change) runs)
    const chosen = (event?.target as HTMLSelectElement | null)?.value;
    if (chosen) row.patchValue({ issueType: chosen }, { emitEvent: false });
    this.syncLinkedLabour(row);
  }

  private isWarrantyLabour(code: string): boolean { return String(code || '').trim().toUpperCase().startsWith('WL'); }

  /** 02.01.2027 linked labour of a part, for this vehicle's model (existing Repair Bill rule):
   *   - U/W part        -> only its warranty labour (code WL...), as U/W
   *   - Paid / FOC part -> only its other labour (PL...), with the part's Issue Type
   *  Changing the part's Issue Type swaps them (PL <-> WL) and sets the Issue Type on its labour rows, saved ones too. */
  private syncLinkedLabour(partRow: any): void {
    const part = partRow?.value;
    if (!part || part.itemType !== 'Part') return;
    const key = String(part.itemCode || '').trim().toUpperCase();
    if (!key) return;
    const issue = part.issueType || 'Paid';
    const isUw = issue === 'U/W';
    const links = this.partLinks[key] || [];
    const allCodes = new Set(links.map(l => String(l.labourCode || '').trim().toUpperCase()).filter(Boolean));
    const wanted = links.filter(l => isUw ? this.isWarrantyLabour(l.labourCode) : !this.isWarrantyLabour(l.labourCode));
    const wantedCodes = new Set(wanted.map(l => String(l.labourCode || '').trim().toUpperCase()));

    // labour rows of this part (added for it, or - estimate opened again - a labour code linked to it)
    for (let i = this.detailsArray.length - 1; i >= 0; i--) {
      const r = this.detailsArray.at(i);
      const v = r.value;
      if (v.itemType !== 'Labour') continue;
      const code = String(v.itemCode || '').trim().toUpperCase();
      const ofThisPart = v.linkedPartCode === key || (!v.linkedPartCode && allCodes.has(code));
      if (!ofThisPart) continue;
      if (wantedCodes.has(code) || (allCodes.size === 0)) {
        r.patchValue({ issueType: this.isWarrantyLabour(code) ? 'U/W' : issue, linkedPartCode: key }, { emitEvent: false });
      } else {
        this.detailsArray.removeAt(i);   // PL for a U/W part / WL for a Paid part
      }
    }

    for (const l of wanted) {
      const code = String(l.labourCode || '').trim();
      if (!code) continue;
      const exists = this.labourIndices.some(i => (this.detailsArray.at(i).value.itemCode || '').trim().toLowerCase() === code.toLowerCase());
      if (exists) continue;
      const row = this.newDetailRow('Labour');
      row.patchValue({
        issueType: this.isWarrantyLabour(code) ? 'U/W' : issue,
        linkedPartCode: key,
        itemCode: code,
        itemDescription: l.labourDescription || '',
        rate: l.rate ?? 0,
        cgstPercent: l.cgstPercent ?? 0,
        sgstPercent: l.sgstPercent ?? 0,
        igstPercent: l.igstPercent ?? 0
      });
      this.detailsArray.push(row);
    }
    this.rowSuggestions = {};
    this.rowShowDropdown = {};
  }

  private removeLinkedRows(partKey: string): void {
    if (!partKey) return;
    for (let i = this.detailsArray.length - 1; i >= 0; i--) {
      const v = this.detailsArray.at(i).value;
      if (v.itemType === 'Labour' && v.linkedPartCode === partKey && !(Number(v.id) > 0)) this.detailsArray.removeAt(i);
    }
    this.rowSuggestions = {};
    this.rowShowDropdown = {};
  }

  clearItemSelection(index: number): void {
    const row = this.detailsArray.at(index);
    if (row.value.itemType === 'Part') this.removeLinkedRows(String(row.value.itemCode || '').trim().toUpperCase());
    row.patchValue({
      itemCode: '',
      itemDescription: '',
      rate: 0,
      cgstPercent: 0,
      sgstPercent: 0,
      igstPercent: 0
    });
    this.rowSuggestions[index] = [];
    this.rowShowDropdown[index] = false;
  }

  // ═══════════════════════════════════════════════════════════════════
  // INSURANCE
  // ═══════════════════════════════════════════════════════════════════

  private loadInsuranceName(): void {
    this.ledgerMasterService.getInsuranceLedgers().subscribe({
      next: (res: any[]) => {
        this.insurancelist = res || [];
        this.filteredInsuranceList = [...this.insurancelist];

        // If we already loaded an estimate in edit mode before this
        // resolved, back-fill the display name now that the list exists.
        if (this.selectedInsuranceId && !this.insuranceParty) {
          const match = this.insurancelist.find(x => x.id === this.selectedInsuranceId);
          if (match) this.insuranceParty = match.ledgerName;
        }
      },
      error: (err) => console.error('Failed to fetch insurance ledgers', err)
    });
  }

  openInsurancePopup(): void {
    this.showInsurancePopup = true;
  }

  closeInsurancePopup(): void {
    this.showInsurancePopup = false;
    this.showInsuranceDropdown = false;
  }

  onInsuranceSearch(): void {
    if (!this.insuranceParty?.trim()) {
      this.filteredInsuranceList = [...this.insurancelist];
      this.showInsuranceDropdown = this.insurancelist.length > 0;
      return;
    }

    this.filteredInsuranceList = this.insurancelist.filter((x: any) =>
      x.ledgerName?.toLowerCase().includes(this.insuranceParty.toLowerCase())
    );
    this.showInsuranceDropdown = true;
  }

  selectInsurance(item: any): void {
    this.insuranceParty = item.ledgerName;
    this.selectedInsuranceId = item.id;
    this.showInsuranceDropdown = false;
  }

  /** 02.01.2027 surveyor contact: digits only, a valid 10-digit mobile number (6-9 first) */
  onContactInput(value: string): void {
    this.contactNumber = String(value ?? '').replace(/\D/g, '').slice(0, 10);
  }
  get contactError(): string {
    const v = (this.contactNumber || '').trim();
    if (!v) return '';
    return /^[6-9]\d{9}$/.test(v) ? '' : 'Enter a valid 10-digit mobile number (starting with 6, 7, 8 or 9).';
  }

  saveInsurance(): void {
    if (this.contactError) return;
    this.showInsurancePopup = false;
  }

  clearInsurance(): void {
    this.insuranceParty = '';
    this.insuranceDescription = '';
    this.surveyorName = '';
    this.contactNumber = '';
    this.policyNo = '';
    this.insValidTill = null;
    this.zeroDep = 'N';
    this.selectedInsuranceId = null;
  }

  // True once ANY insurance detail has been entered/loaded — checking all
  // fields (not just party/id) so the button reliably flips to "Edit"
  // after Save even if the user filled in e.g. Policy No. or Surveyor Name
  // without picking/typing an Insurance Party.
  get hasInsurance(): boolean {
    return !!(
      this.selectedInsuranceId ||
      this.insuranceParty?.trim() ||
      this.insuranceDescription?.trim() ||
      this.surveyorName?.trim() ||
      this.contactNumber?.trim() ||
      this.policyNo?.trim() ||
      this.insValidTill
    );
  }

  // ═══════════════════════════════════════════════════════════════════
  // SAVE (create or update)
  // ═══════════════════════════════════════════════════════════════════

  onSave(then?: () => void): void {
    if (this.kmsError) {
      this.saveError = this.kmsError;
      return;
    }
    if (this.contactError) {
      this.saveError = 'Insurance contact number: ' + this.contactError;
      return;
    }
    this.isSaving = true;
    this.saveError = '';
    this.saveSuccess = '';

    const raw = this.form.getRawValue();

    const model = {
      estimationNo: raw.estimationNo,
      estimateDate: raw.estimateDate,
      chassisNo: raw.chassisNo,
      customerName: raw.customerName,
      customerMobile: raw.customerMobile,
      customerAddress: raw.customerAddress,
      customerPin: raw.customerPin,
      customerEmail: raw.customerEmail,
      customerCity: raw.customerCity,
      customerState: raw.customerState,
      kms: raw.kms,
      jobTypeId: raw.jobTypeId,

      // ── Insurance ──
      // NOTE: the backend EstimateCreateViewModel / EstimateHeader entity
      // need matching properties for these to actually persist. Until then
      // ASP.NET Core's model binder will silently drop the unknown fields.
      insuranceId: this.selectedInsuranceId || null,
      insDescription: this.insuranceDescription || '',
      surveyorName: this.surveyorName || '',
      contactNumber: this.contactNumber || '',
      policyNo: this.policyNo || '',
      insValidTill: this.insValidTill || null,
      zeroDepo: this.zeroDep === 'Y',

      details: raw.details.map((d: any, i: number) => ({
        id: d.id || 0,
        itemType: d.itemType,
        issueType: d.issueType || 'Paid',
        itemCode: d.itemCode,
        itemDescription: d.itemDescription,
        qty: d.qty,
        rate: d.rate,
        discountPercent: d.discountPercent,
        cgstPercent: d.cgstPercent,
        sgstPercent: d.sgstPercent,
        igstPercent: d.igstPercent,
        amount: this.getRowAmount(i)
      }))
    };

    const save$: Observable<any> = this.isEditMode && this.estimateId
      ? this.estimateService.update(this.estimateId, model)
      : this.estimateService.create(model);

    save$.subscribe({
      next: (result: any) => {
        this.isSaving = false;

        if (this.embedded) {
          // Let the host (e.g. the Estimate List's Edit modal) decide what
          // happens next — it closes the modal and refreshes its own list.
          this.saved.emit();
        } else {
          if (!this.isEditMode) {
            this.estimateId = Number(result);
            this.isEditMode = true;
          }
          this.form.get('estimateEmail')?.setValue(raw.customerEmail || '');
          this.refreshDetailIds();
          this.saveSuccess = this.isEditMode
            ? 'Estimate saved successfully. Enter an email to send the estimate PDF.'
            : 'Estimate saved successfully.';
          then?.();
        }
      },
      error: (err) => {
        this.isSaving = false;
        this.saveError = err?.error?.message || 'Failed to save estimate.';
      }
    });
  }

  /** 02.01.2027 after a save the lines on screen get their saved ids - the next save then updates them instead of
   *  deleting and adding them again */
  private refreshDetailIds(): void {
    if (!this.estimateId) return;
    this.estimateService.getById(this.estimateId).subscribe({
      next: res => {
        const saved = [...(res?.details || [])];
        const used = new Set<number>();
        for (let i = 0; i < this.detailsArray.length; i++) {
          const row = this.detailsArray.at(i);
          const v = row.value;
          if (Number(v.id) > 0) { used.add(Number(v.id)); continue; }
          const match = saved.find(d => !used.has(d.id) && d.itemType === v.itemType
            && (d.itemCode || '') === (v.itemCode || '') && Number(d.qty) === Number(v.qty));
          if (match) { used.add(match.id); row.patchValue({ id: match.id }, { emitEvent: false }); }
        }
      },
      error: () => { /* ids refresh on the next load */ }
    });
  }

  onEmailEstimate(): void {
    if (!this.estimateId) return;

    const emailControl = this.form.get('estimateEmail');
    emailControl?.markAsTouched();
    if (!emailControl || emailControl.invalid) {
      this.emailError = 'Enter a valid email address.';
      this.emailSuccess = '';
      return;
    }

    const recipient = emailControl.value.toString().trim();
    this.isSendingEstimate = true;
    this.emailError = '';
    this.emailSuccess = '';

    this.estimateService.emailEstimate(this.estimateId, recipient).subscribe({
      next: () => {
        this.isSendingEstimate = false;
        this.emailSuccess = `Estimate PDF emailed successfully to ${recipient}.`;
      },
      error: (error: HttpErrorResponse) => {
        this.isSendingEstimate = false;
        console.error('Failed to email estimate PDF.', error);
        const status = error.status > 0 ? ` (HTTP ${error.status})` : '';
        this.emailError = `Unable to email the estimate PDF${status}.`;
      }
    });
  }

    get partIndices(): number[] {
      return this.detailsArray.controls
        .map((_, i) => i)
        .filter(i => this.detailsArray.at(i).value.itemType === 'Part');
    }

    get labourIndices(): number[] {
      return this.detailsArray.controls
        .map((_, i) => i)
        .filter(i => this.detailsArray.at(i).value.itemType === 'Labour');
    }
  async onCreateJobCard(): Promise<void> {
    if (!this.estimateId) {
      await Swal.fire({
        icon: 'warning',
        title: 'Save estimate first',
        text: 'Save this estimate before creating a job card.'
      });
      return;
    }

    const raw = this.form.getRawValue();
    const vehicle = this.vehicleDetails;
    const row = this.selectedRow || {};
    // 01.01.2027 everything the estimate resolved goes to the job card (B2B and B2C use the same DMS job card)
    const common = {
      fromEstimate: true,
      estimateId: this.estimateId,
      estimationNo: raw.estimationNo,
      chassisNo: raw.chassisNo,
      vehiclekms: raw.kms,
      jobtype: raw.jobTypeId,
      customerName: raw.customerName,
      customerMobile: raw.customerMobile,
      customerEmail: raw.customerEmail,
      customerAddress: raw.customerAddress,
      customerPin: raw.customerPin,
      customerCity: raw.customerCity,
      customerState: raw.customerState,
      registerNo: this.regNo || vehicle?.regNo || '',
      modelName: this.modelName || vehicle?.modelName || '',
      colorName: vehicle?.colorName || '',
      batteryNo: this.batteryNos[0] || '',
      motorNo: this.motorNos[0] || '',
      chargerNo: this.chargerNos[0] || '',
      controllerNo: this.controllerNos[0] || '',
      converterNo: this.converterNos[0] || '',
      oemModelId: row.oemModelId || null,
      insuranceExpDate: this.insValidTill || row.insuranceExpDate || null,
      insuranceNo: this.policyNo || '',
      insuranceParty: this.insuranceParty || ''
    };
    const jobTypeName = this.jobTypeList.find(x => x.id === Number(raw.jobTypeId))?.jobTypeName
      || (this.loadedEstimateJobTypeId === Number(raw.jobTypeId) ? this.loadedEstimateJobTypeName : '')
      || '';
    const result = await Swal.fire({
      title: 'Select Job Card Type',
      showDenyButton: true,
      showCancelButton: false,
      confirmButtonText: 'B2B',
      denyButtonText: 'B2C',
      buttonsStyling: false,
      customClass: {
        confirmButton: 'btn btn-primary me-2',
        denyButton: 'btn btn-primary'
      },
      didOpen: () => {
        const container = Swal.getContainer();
        if (container) container.style.zIndex = '2101';
      }
    });

    if (result.isConfirmed) {
      // 01.01.2027 B2B job cards are made in the DMS job card (/job-card-addForm/b2b), like the B2B list's Add
      await this.router.navigate(['/job-card-addForm', 'b2b'], {
        queryParams: this.estimateDealerCode ? { dealer: this.estimateDealerCode } : undefined,
        state: { ...common, jobTypeId: raw.jobTypeId, jobTypeName }
      });
      return;
    }
    if (!result.isDenied) return;

    await this.router.navigate(['/job-card-addForm', 'new'], { state: common });
  }

    onPrint(): void {
    if (!this.estimateId) return;
    // 02.01.2027 the print is made from the SAVED estimate: save first, so insurance / issue types / parts changed
    // on screen are printed too (before, unsaved insurance was missing on the print)
    if (!this.embedded && this.canEdit) {
      this.onSave(() => this.downloadPrint());
      return;
    }
    this.downloadPrint();
  }

  private downloadPrint(): void {
    if (!this.estimateId) return;
    this.estimateService.downloadPdf(this.estimateId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: (err) => {
        this.saveError = err?.error?.message || 'Failed to generate print PDF.';
      }
    });
  }
}