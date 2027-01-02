//src\app\components\job-card\job-card-addForm\job-card-add-form\job-card-add-form.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { JobType, locationAreaMaster } from '../../../../constant';
import { StorageService } from '../../../../core/services/storage';
import { LocationName } from '../../../../ViewModels/ReceiptEntryModel';
import { JobCardService } from '../../../../core/services/job-card-service';
import { selectLeadData } from '../../../../store/CRM/crm_selector';
import { NgbDropdownModule, NgbModal, NgbTimepickerModule } from '@ng-bootstrap/ng-bootstrap';
import Swal from 'sweetalert2';
import { icons } from '../../../../core/data';
import { Console, error, info } from 'console';
import { constrainedMemory, title } from 'process';
import { text } from 'stream/consumers';
import { Route, Router } from '@angular/router';
import { ToastService } from '../../../../shared/toaster/toast-service';
import { delay } from 'lodash';
import { LoaderService } from '../../../../core/services/loader';
import { EbwInvoiceService } from '../../../../core/services/ebw-invoice-service';
import { LocationMasterService } from '../../../../core/services/location-master-service';
import { ComplaintmasterService } from '../../../../core/services/complaintmaster-service';
import { GroupMasterService } from '../../../../core/services/group-master-service';
import { PrefixService } from '../../../../core/services/prefix';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../../environments/environment';
import { MenuAccessService } from '../../../../core/services/menu-access.service';
import { ChassisSearchService } from '../../../../core/services/chassis-search-service';
import { NgSelectModule } from '@ng-select/ng-select';
import { CustomerLedger, LedgerPicker } from '../../../../shared/ledger-picker/ledger-picker';
// Service history lookup + OCR scan (added 18.11.2026)
import { catchError, firstValueFrom, forkJoin, of, switchMap } from 'rxjs';
import { JobcardPhotoService, JobCardPhotoRow, PendingPhoto } from '../../../../core/services/jobcard-photo.service';
import { JobcardServiceHistoryLookupService, ShHistoryCard, ShScope, ShSuggestion, ShVehicle } from '../../../../core/services/jobcard-service-history-lookup.service';
import { ModewiseServiceScheduleService } from '../../../../core/services/modewise-servicescheduleservice';
import { Form22MasterService } from '../../../../core/services/form22masterservice';
// import { VehicleOcrService, OcrCandidate, extractCandidates, editDistance, isConfident, VoteTracker } from '../../../../core/services/vehicle-ocr.service';   // 24.11.2026 OCR disabled

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-job-card-add-form',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbDropdownModule, NgSelectModule, LedgerPicker],
  templateUrl: './job-card-add-form.html',
  styleUrl: './job-card-add-form.scss',
})
export class JobCardAddForm {
  // job related dropdown binding
  SUBMENU_ID = 23;
  // 29.12.2026 B2B job cards are made in DMS with this same form (/job-card-addForm/b2b, B2B Job Card rights 160):
  // InwardType fixed to B2B, the masters tagged B2B / Both, back to the B2B Job Card list. Nothing goes to JobCardScanner.
  isB2B = false;
  /** 30.12.2026 B2B job card: Priority (B2B Priority Master) is required in place of Service Type */
  selectedPriority: any = '';
  priorityList: { id: number; priorityName: string }[] = [];
  /** 02.01.2027 stored priority -> name shown in the select ("High", or an old Id such as "1" -> its name) */
  priorityNameOf(v: any): string {
    const s = String(v ?? '').trim();
    if (!s) return '';
    const byId = /^\d+$/.test(s) ? this.priorityList.find(p => p.id === Number(s)) : undefined;
    return byId ? byId.priorityName : s;
  }
  private loadPriorities(): void {
    this.http.get<any[]>(`${environment.apiUrl}/job-category/b2b-priority`).subscribe({
      next: rows => this.priorityList = (rows || [])
        .filter((r: any) => (r.isActive ?? r.IsActive) !== false)
        .map((r: any) => ({ id: Number(r.id ?? r.Id), priorityName: String(r.priorityName ?? r.PriorityName ?? '') })),
      error: () => this.priorityList = []
    });
  }
  /** 29.12.2026 red border on the required header fields after a Save with one of them empty */
  showHeaderValidation = false;
  /** chassis box: chassis no. or reg no., spaces and dashes ignored */
  private chassisKey(v: any): string { return String(v ?? '').toLowerCase().replace(/[\s-]/g, ''); }
  get jobCategory(): 'B2B' | 'B2C' { return this.isB2B ? 'B2B' : 'B2C'; }
  get listRoute(): string { return this.isB2B ? '/b2bjobcards' : '/job-card'; }
  canCreate = false;
  canEdit = false;
  
  private activeChassisToken = 0;
  private lockedCustomerName: string | null = null;
  jobTypeList: any[] = [];
  jobSourceList: any[] = [];
  serviceHeadList: any[] = [];
  serviceTypeList: any[] = [];
  locations: LocationName[];
  chassisList: any[] = [];
  pdiCheckList: any[] = [];
  complaintList: any[] = [];
  jobCardDetailsView: any[] = []
  serviceHistoryList: any[] = []
  serviceScheduleLoading = false;
  showServiceSchedule = false;
  private serviceScheduleRequestId = 0;
  filteredChassisList: any[] = [];
  jobTypeId: number = 0
  hasEbw = false;
  ebwSchemeName: string = '';
  ebwExpiryDate: string = '';
  ebwInvoiceId: number | null = null;   // NEW
  ebwBillNo: any = null;                // NEW
  selectedJobtype: any;
  selectedJobSources: any;
  selectedServiceHead: any;
  selectedServiceType: any;
  selectedLocation: string = '';
  selectedChassis: string = '';
  invoiceNo: string = '';
  couponNo: string = '';
  inwardType: string = 'B2C';   // Job Category - B2C by default
  modelName = '';
  registerNo = '';
  vehicleKms: number = 0;
  jobPrefix: string = '';
  jobInDate: any = toLocalDateInputValue(new Date());
  jobInTime: any = this.getCurrentTime();
  jobNo: number = 0;
  manualJobNo: number = 0;
  estDelDate: any = toLocalDateInputValue(new Date());
  estDelTime: string = this.getCurrentTime();
  supervisor: '';
  technician: '';
  jobEstimate: number = 0;
  airPressureRear: number = 0;
  airPressureFront: number = 0;
  observation: '';
  supervisorComment: '';
  batteryNumber: string = '';
  batteryCapacity: string = '';
  batteryChemestry: string = '';
  batteryMake: string = '';
  chargerNumber: string = '';
  controllerNo: string = '';
  converterNo: string = '';
  motorNo: string = '';
  odoReading: number = 0.0;
  duration: number = 0.0;
  durationType: string = '';
  expireWarrentyDate: string = '';
  chassiseditData: any = null;
  repairBillStatus: string;
  fromEstimateData: any = null;
  chassisLoading = false;

  // ===== Global chassis search (modal) — logic reused from ebw-invoice.ts,
  // presented as a modal via NgbModal rather than an inline collapsible box =====
  globalChassisSearchTerm: string = '';
  globalChassisSuggestions: any[] = [];
  globalSuggestLoading = false;
  private globalSuggestTimer: any;
  globalSaleData: any = null;
  globalSearchNotFound: boolean = false;
  globalSearching: boolean = false;
  private globalSearchModalRef: any = null;

  // ===== Find vehicle: service history (My dealer / All dealers) + live scan — 18.11.2026 / 21.11.2026 =====
  /** false = "My dealer" (default), true = "All dealers"; SuperAdmin has no dealer → always all */
  shAllDealers = false;
  /** number read by the live scan - shown as "✓ found" while it is looked up */
  shFound = '';
  shLiveGuess = '';
  shLiveHint = false;
  /** chassis the "Vehicle details fetched" card belongs to, and where its data came from */
  shDetailsChassis = '';
  shDetailsSource = '';
  private shLoopId = 0;
  shSearchTerm = '';
  shSuggestions: (ShSuggestion & { ocrDistance?: number })[] = [];
  shSuggestLoading = false;
  shLoading = false;
  shCard: ShHistoryCard | null = null;
  shNotFound = false;
  shError = '';
  shScanMode = false;
  shCameraOn = false;
  shOcrBusy = false;
  shOcrError = '';
  shOcrText = '';
  shOcrCandidates: { value: string; kind: string }[] = [];   // OCR disabled 24.11.2026 (stays empty)
  shPreviewUrl: string | null = null;
  /** past jobs of the vehicle filled from service history (shown only while that chassis is selected) */
  shPastJobs: Record<string, any>[] = [];
  shPastJobsChassis = '';
  shLastKms: number | null = null;
  /** 24.11.2026 Service Card History (B2C only): DMS B2C job cards of the chassis + imported service history (all dealers), newest first */
  serviceCardHistory: { source: string; jobNo: string; jobDate: string | null; regNo: string; kms: number | null; jobType: string;
    serviceHead: string; complaint: string; location: string; status: string; dealer: string }[] = [];
  serviceCardHistoryLoading = false;
  showServiceCardHistory = true;
  private serviceCardHistoryChassis = '';

  /** 25.11.2026 Photos tab (required for a new job card): picked photos waiting for upload + photos already saved (edit) */
  pendingPhotos: PendingPhoto[] = [];
  savedPhotos: JobCardPhotoRow[] = [];
  photoError = '';
  private shTimer: any;
  private shStream: MediaStream | null = null;
  private shModalRef: any = null;

  chargerMake: string = '';
  batteryVoltage: string = '';
  capacityAH: string = '';
  batteryDischarge: string = '';
  batteryCCV: string = '';
  batteryOCV: string = '';
  isPdiModalOpen = false;
  isEditMode = false;
  editId: number = 0;

  isOpen: any = {
    job: true,
    battery: false,
    voice: false,
    comments: false,
    labour: false,
    affectedparts: false,
    insurance: false,
    photos: false
  };

  customerObj = {
    customerLedgerId: 0,
    customerName: '',
    customerMobile: '',
    customerAltMobile: '',
    customerEmail: '',
    address1: '',
    address2: '',
    city: '',
    state: '',
    pin: '',
    modelName: '',
    chassisNo: '',
    registerNo: '',
    motorNo: '',
    batteryNo: '',
    saleDate: "",
    insuranceExpDate: "",
    nextServiceDueDate: "",
    rsaRenewalDate: "",
    remarks: ''
  };

  complaintObj = {
    customerVoice: '',
    complaintCode: '',
    complaint: '',
    complaintId: 0
  };
  isPdiSaved = false;

  dealerCode: string = '';
  groupMasterList: any[] = [];
  selectedComplaintGroupId: number | null = null;
  complaintMasterList: any[] = [];
  filteredComplaints: any[] = [];
  showComplaintDropdown = false;
  oemModelId: any;
  showComplaintValidation: boolean;
  isSuperAdmin: boolean;
  estNo: string;
  vehiclePrevkms: any;
  kmsError: string;


  constructor(private storageService: StorageService,
    private locationService: LocationMasterService,
    private router: Router,
    private jobCardService: JobCardService,
    private complaintMasterService: ComplaintmasterService,
    private groupMasterService: GroupMasterService,
    private http: HttpClient,
    private prefixService: PrefixService,
    public toastr: ToastService,
    private modalService: NgbModal,
    private loader: LoaderService,
    private ebwInvoiceService: EbwInvoiceService,
    private menuAccess: MenuAccessService,
    private chassisSearchService: ChassisSearchService,
    private toaster: ToastService,
    private shLookup: JobcardServiceHistoryLookupService,
    private photoService: JobcardPhotoService,
    private modelwiseServiceScheduleService: ModewiseServiceScheduleService,
    private form22MasterService: Form22MasterService
    /* , private vehicleOcr: VehicleOcrService   24.11.2026 OCR disabled */) { }

  ngOnInit(): void {
    this.isB2B = (this.router.url || '').split('?')[0].replace(/\/+$/, '').toLowerCase().endsWith('/job-card-addform/b2b');
    if (this.isB2B) { this.SUBMENU_ID = 160; this.inwardType = 'B2B'; this.loadPriorities(); }
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    } else {
      this.dealerCode = null;
    }

    if (history.state?.fromEstimate) {
      this.fromEstimateData = history.state;
      this.vehicleKms = Number(this.fromEstimateData.vehiclekms) || 0;
      this.jobEstimate = Number(this.fromEstimateData.estimateId) || 0;
      this.estNo = this.fromEstimateData.estimationNo || '';
      this.applyEstimateVehicleDetails();
    }
    this.loadPrefix();
    this.fetchLocations();
    this.loadJobTypes();
    this.loadJobSorces();
    this.loadGroupMaster();
    this.loadComplaintMaster();

    const data = history.state.data;

    if (data) {
      this.isEditMode = true;
      this.chassiseditData = data;
      this.patchEditData(data);
    }

    //this.loadPdiData(this.oemModelId);
    if (!this.isEditMode) {
      this.getJobNo();
    }
  }

    loadPrefix(): void {
      this.loader.show();
      const dealerCode = this.storageService.getDealerCode();
      // 02.01.2027 Prefix Master > Job Card > Job Type: B2C (1) / B2B (2), each its own number series.
      // B2B without its own prefix: the Job Card prefix with "B2B-" in front, so B2B and B2C never share a number.
      // B2C without a Job Type prefix: the Job Card prefix as before.
      const jobType = this.isB2B ? 2 : 1;
      this.prefixService.getPrefixByDealerModuleBillingType(dealerCode, 'job_card', jobType).subscribe({
        next: (res: string) => {
          if (String(res ?? '').trim()) { this.loader.hide(); this.setPrefixBase(res); return; }
          this.isB2B ? this.loadJobCardPrefixForB2B(dealerCode) : this.loadPlainJobCardPrefix(dealerCode);
        },
        error: () => this.isB2B ? this.loadJobCardPrefixForB2B(dealerCode) : this.loadPlainJobCardPrefix(dealerCode)
      });
    }

    private loadPlainJobCardPrefix(dealerCode: string): void {
      const module = 'job_card';
      this.prefixService.getPrefixByDealerByModule(dealerCode, module).subscribe({
        next: (res: string) => {
          this.loader.hide();
          // 29.12.2026 the Prefix Master code without its own running number ("JC/288/26-27/1" -> "JC/288/26-27");
          // the job card number shown and saved is that code + separator + Job No. ("JC/288/26-27/4")
          this.setPrefixBase(res);
          // FIXED: this used to also do
          //   const parts = res.split('/');
          //   this.jobNo = parseInt(parts[parts.length - 1], 10);
          // which raced against getJobNo() (a different endpoint reading a
          // different source of truth) to set the same field. jobNo is now
          // only ever set by getJobNo().
        }, error: (err) => {
          this.loader.hide();
          console.error(err);
        }
      })
    }
  /** 02.01.2027 B2B without its own prefix: "B2B-" + the Job Card prefix */
  private loadJobCardPrefixForB2B(dealerCode: string): void {
    this.prefixService.getPrefixByDealerByModule(dealerCode, 'job_card').subscribe({
      next: (res: string) => {
        this.loader.hide();
        const s = String(res ?? '').trim();
        if (s) this.setPrefixBase(s.toUpperCase().startsWith('B2B') ? s : `B2B-${s}`);
      },
      error: (err) => { this.loader.hide(); console.error(err); }
    });
  }

  get isBatteryReadOnly(): boolean {
    return !!this.selectedJobtype;
  }
  //Fetech Dealer Location
  fetchLocations(): void {
    // FIXED: removed the redundant `this.loadPrefix();` call that used to
    // be here — ngOnInit already calls loadPrefix() once. Calling it again
    // here fired a second, unnecessary HTTP request on every page load.
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
 
    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    } else {
      this.dealerCode = null;
    }
    this.locationService.getLocationList(this.dealerCode).subscribe({
      next: (data: any[]) => {
 
        // only Workshop (id = 2)
        this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
 
        if (!this.isSuperAdmin) {
          this.dealerCode = this.storageService.getDealerCode();
        } else {
          this.dealerCode = null;
        }
        const codeOf = (location: any) =>
          String(location.locCode ?? location.loccode ?? location.LocationCode ?? '');
        const loginLocationCode = this.storageService.getLoginLocationCode().trim().toLowerCase();
        const workingDealerCode = (this.dealerCode || '').trim().toLowerCase();
        this.locations = (data || [])
          .map((location: any) => ({
            ...location,
            locCode: codeOf(location),
            locname: location.locname ?? location.Locname ?? location.locationName ?? '',
            dealerCode: location.dealerCode ?? location.DealerCode ?? location.dealercode ?? location.Dealercode ?? ''
          }))
          .filter((location: any) =>
            Number(location.locareadidNo ?? location.locareaidno ?? location.Locareaidno) === 2 &&
            /W\d*$/i.test(codeOf(location)) &&
            (this.isSuperAdmin || !workingDealerCode ||
              (location.dealerCode
                ? String(location.dealerCode).trim().toLowerCase() === workingDealerCode
                : codeOf(location).trim().toLowerCase().startsWith(workingDealerCode))) &&
            (!loginLocationCode || codeOf(location).trim().toLowerCase() === loginLocationCode)
          );
        const defaultLocationCode = this.locations[0] ? codeOf(this.locations[0]) : '';

        if (!this.isEditMode && !this.selectedLocation) {
          this.selectedLocation = defaultLocationCode;
        }
        // EDIT MODE FIX
        if (this.isEditMode && this.chassiseditData) {
          const savedLocation =
            this.chassiseditData.jobCardHeader.serviceloc || defaultLocationCode;
          const match = this.locations.find(
            location => codeOf(location).toLowerCase() === String(savedLocation).toLowerCase()
          );
          this.selectedLocation = match ? codeOf(match) : savedLocation;
        }
      },
      error: (err) => {
        console.error('Error fetching locations', err);
      }
    });
  }

  /** 28.12.2026 "Change customer ledger": this job card is saved for the picked customer ledger.
   *  29.12.2026 also the "Job" button (new Ledger Type Job customer). Only this job card's Customer Details change: the sale
   *  stays as it is and older job cards keep their own customer (service history). The next job card of this chassis
   *  starts with the Job customer of its last job card (loadLastJobLedger). */
  onLedgerPicked(l: CustomerLedger): void {
    this.customerPick = { chassis: this.selectedChassis || '', ledger: l };   // a later chassis lookup must not overwrite it
    this.estimateCustomerChangedByHand = true;
    this.fillCustomerFromLedger(l);
    const kind = (l.ledgerType || '').toLowerCase() === 'job' ? ' (Job)' : '';
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: `Customer changed to ${l.ledgerName}${kind}`, showConfirmButton: false, timer: 2500 });
  }

  // 29.12.2026 customer chosen for this job card: picked by hand, or the Job ledger of this chassis's last job card
  // 30.12.2026 PDI: the dealer's own ledger (pdi = true)
  private customerPick: { chassis: string; ledger: CustomerLedger; pdi?: boolean } | null = null;

  /** 30.12.2026 Job Type PDI (pre-delivery inspection of a vehicle still in the dealer's stock) */
  get isPdi(): boolean { return Number(this.selectedJobtype) === 1; }
  /** PDI of a dealer employee: only vehicles at his location (Employee Master location); the global search shows all */
  private pdiLocation(): string | undefined {
    if (!this.isPdi || !this.storageService.isDealerEmployeeLogin()) return undefined;
    return this.storageService.getLoginLocationCode() || undefined;
  }
  /** 31.12.2026 where the PDI list looks: an employee's location, else all locations of the dealer */
  get pdiScopeLabel(): string {
    const loc = this.pdiLocation();
    const dlr = this.dealerCode || this.storageService.getDealerCode() || '';
    return loc ? `your location ${loc} (dealer ${dlr})` : `the stock of dealer ${dlr || 'all dealers'}`;
  }
  /** PDI: Customer Details = the dealer's own ledger (the vehicle is not sold), no sale date */
  private applyPdiCustomer(selected: any, token: number): void {
    const id = Number(selected?.customerLedgerId) || 0;
    const base: any = { id, ledgerName: selected?.customerName || selected?.partyName || '', mobileNumber: selected?.customerMobile || '' };
    this.customerPick = { chassis: this.selectedChassis || '', ledger: base, pdi: true };
    this.reapplyCustomerPick();
    if (!id) return;
    this.http.get<CustomerLedger | null>(`${environment.apiUrl}/customer-ledger-lookup/${id}`).subscribe({
      next: l => {
        if (token !== this.activeChassisToken || !l?.id || !this.customerPick?.pdi) return;
        this.customerPick = { chassis: this.selectedChassis || '', ledger: l, pdi: true };
        this.reapplyCustomerPick();
      },
      error: () => { /* name / mobile from the chassis list stay */ }
    });
  }

  /** new job card: the Job customer (Ledger Type Job) used on the last job card of this chassis, if any */
  private loadLastJobLedger(chassisNo: string, token: number): void {
    if (this.isEditMode || !chassisNo) return;
    if (this.customerPick && this.customerPick.chassis !== chassisNo) this.customerPick = null;
    if (this.customerPick) { this.reapplyCustomerPick(); return; }
    const params: Record<string, string> = { chassisNo };
    if (this.dealerCode) params['dealerCode'] = this.dealerCode;
    this.http.get<CustomerLedger | null>(`${environment.apiUrl}/customer-ledger-lookup/last-job`, { params }).subscribe({
      next: l => {
        if (token !== this.activeChassisToken || !l?.id || this.customerPick) return;
        this.customerPick = { chassis: chassisNo, ledger: l };
        this.reapplyCustomerPick();
        this.toastr.show(`Customer from the last job card of this chassis (Job): ${l.ledgerName}`, { classname: 'bg-info text-white', delay: 4000 });
      },
      error: () => { /* best effort: the sale / history customer stays */ }
    });
  }

  /** the chosen customer wins over the sale / service-history customer filled by the chassis lookups */
  private reapplyCustomerPick(): void {
    const p = this.customerPick;
    if (p && !this.isEditMode && p.chassis === (this.selectedChassis || '')) {
      this.fillCustomerFromLedger(p.ledger);
      if (p.pdi) this.customerObj.saleDate = '';   // 30.12.2026 PDI: not sold yet
    }
    // 01.01.2027 a job card made from an estimate keeps the estimate's customer (it may have been corrected there),
    // unless the customer was changed here by hand
    if (!this.isEditMode && this.fromEstimateData && !this.estimateCustomerChangedByHand) {
      this.applyEstimateCustomerDetails(this.selectedChassis || '');
    }
  }
  private estimateCustomerChangedByHand = false;

  private fillCustomerFromLedger(l: CustomerLedger): void {
    this.customerObj.customerLedgerId = l.id;
    this.customerObj.customerName = l.ledgerName || '';
    this.customerObj.customerMobile = l.mobileNumber || '';
    this.customerObj.customerAltMobile = l.alternateMobileNo || '';
    this.customerObj.customerEmail = l.email || '';
    this.customerObj.address1 = l.address1 || '';
    this.customerObj.address2 = l.address2 || '';
    this.customerObj.city = l.city || '';
    this.customerObj.state = l.state || '';
    this.customerObj.pin = l.pin || '';
  }

  loadComplaintMaster(): void {
    // 28.12.2026 B2C job card: no B2B complaints (Complaint Master - Job Category)
    // 29.12.2026 B2B job card: B2B / Both complaints
    // 30.12.2026 no fallback to all complaints any more: the B2B job card showed the B2C groups' complaints
    this.complaintMasterService.getComplaintMasterList(this.jobCategory).subscribe({
      next: (res: any) => {
        this.complaintMasterList = res || [];
        this.complaintList = this.complaintList.map((complaint: any) => {
          const master = this.complaintMasterList.find((item: any) =>
            item.complaintName?.toLowerCase() === complaint.complaintCode?.toLowerCase()
          );
          const groupId = Number(master?.groupName ?? master?.GroupName) || null;
          const group = this.groupMasterList.find((item: any) => Number(item.id) === groupId);

          return {
            ...complaint,
            groupId,
            groupName: group?.groupName ?? master?.complaintGroupName ?? master?.ComplaintGroupName ?? ''
          };
        });
      },
      error: (err) => {
        console.error('Error fetching complaint master', err);
        this.toastr.show('Failed to load Complaint Master.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  loadGroupMaster(): void {
    this.groupMasterService.getGroupMasterList().subscribe({
      next: (res: any) => {
        this.groupMasterList = res || [];
      },
      error: (err) => {
        console.error('Error fetching group master', err);
        this.toastr.show('Failed to load Group Master.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  // filterChassis() {
  //   const value = (this.selectedChassis || '').toLowerCase();

  //   this.filteredChassisList = this.chassisList
  //     .filter(x =>
  //       x.chassisNumber?.toLowerCase().includes(value)
  //     )
  //     .slice(0, 10);
  // }


// 24.12.2026 typing in "Select Chassis" was slow: every key drew the whole chassis list (thousands of rows) and
// nothing showed until the full list had loaded. Now at most 30 matches are drawn, and from 3 characters the API is
// asked for just the matching chassis, so results come in a second even while the full list is still loading.
private chassisSearchTimer: any;
private chassisSearchTerm = '';
chassisSearching = false;
/** 24.12.2026 the API answered for the typed text and nothing matched */
chassisNoMatch = false;

filterChassis() {
  const value = (this.selectedChassis || '').toLowerCase().trim();
  const key = this.chassisKey(value);

  this.filteredChassisList = (this.chassisList || [])
    .filter(x => this.matchesCriteria(x, key))
    .sort((a, b) => (a.chassisNumber || '').localeCompare(b.chassisNumber || ''))
    .slice(0, 30);

  clearTimeout(this.chassisSearchTimer);
  this.chassisNoMatch = false;
  if (value.length < 1) { this.chassisSearching = false; return; }   // 31.12.2026 from 1 character (was 2)
  // 24.12.2026 from 2 characters: full list not here yet (or no job type chosen), or nothing in it -> ask the API
  // for this text straight away (short 150 ms pause only so each key press does not fire a call)
  // 28.12.2026 always ask the API for the typed text (the local list now holds only earlier matches, not every chassis)
  this.chassisSearching = this.filteredChassisList.length === 0;
  this.chassisSearchTimer = setTimeout(() => this.searchChassisOnServer(value), 150);
}

private chassisSearchSub: any;
private chassisInFlight = '';
private searchChassisOnServer(value: string) {
  // 28.12.2026 one request at a time: the same text is never asked twice while it is running, and a newer text
  // cancels the older request (several identical requests were piling up as "Pending")
  if (value === this.chassisInFlight) return;
  if (value === this.chassisSearchTerm && this.filteredChassisList.length > 0) { this.chassisSearching = false; return; }
  this.chassisSearchSub?.unsubscribe();
  this.chassisInFlight = value;
  this.chassisSearchTerm = value;
  this.chassisSearching = true;
  // 02.01.2027 B2B and B2C: the same list - the dealer's own vehicles (any other vehicle via Global Search)
  const dealerCode = this.storageService.getRole().toLowerCase() === 'superadmin' ? null : this.storageService.getDealerCode();
  this.chassisSearchSub = this.jobCardService.getAllInspectedChassis(dealerCode as any, this.selectedJobtype, value, this.pdiLocation(), this.criteria).subscribe({
    next: (res: any[]) => {
      this.chassisSearching = false;
      this.chassisInFlight = '';
      if ((this.selectedChassis || '').toLowerCase().trim() !== value) return;   // user typed on
      if (this.chassisPicked) return;   // 31.12.2026 picked meanwhile (e.g. global search)
      const known = new Set((this.chassisList || []).map(x => (x.chassisNumber || '').toUpperCase()));
      const extra = (res || []).filter(x => !known.has((x.chassisNumber || '').toUpperCase()));
      if (extra.length) this.chassisList = [...(this.chassisList || []), ...extra];
      // 29.12.2026 the API also matches the Reg No (job cards / service history): keep everything it returned for this text
      const key = this.chassisKey(value);
      const fromServer = new Set((res || []).map(x => (x.chassisNumber || '').toUpperCase()));
      this.filteredChassisList = (this.chassisList || [])
        .filter(x => fromServer.has((x.chassisNumber || '').toUpperCase()) || this.matchesCriteria(x, key))
        .sort((a, b) => (a.chassisNumber || '').localeCompare(b.chassisNumber || ''))
        .slice(0, 30);
      this.chassisNoMatch = this.filteredChassisList.length === 0;
    },
    error: () => { this.chassisSearching = false; this.chassisInFlight = ''; }
  });
}

  // 31.12.2026 a chassis taken from the list / global search / history: stop any typed search still running, so its
  // "No chassis found" answer (or the blur toast) does not show for a chassis that is already picked
  private pickedChassis = '';
  get chassisPicked(): boolean {
    return !!this.pickedChassis && (this.selectedChassis || '').trim().toUpperCase() === this.pickedChassis;
  }
  private markChassisPicked(chassis: string): void {
    clearTimeout(this.chassisSearchTimer);
    this.chassisSearchSub?.unsubscribe();
    this.chassisInFlight = '';
    this.chassisSearching = false;
    this.chassisNoMatch = false;
    this.pickedChassis = (chassis || '').trim().toUpperCase();
  }
  onChassisFocus(): void {
    if (!this.chassisPicked) this.filterChassis();
  }

  selectChassis(item: any) {
    this.markChassisPicked(item.chassisNumber);
    this.selectedChassis = item.chassisNumber;
    this.filteredChassisList = [];

    this.onChassisChange(); // existing method call
  }

  hideChassisDropdown() {
    setTimeout(() => {
      this.filteredChassisList = [];
      // 31.12.2026 typed text that is not a chassis of the list (nothing picked): ask for a correct one
      const v = (this.selectedChassis || '').trim().toUpperCase();
      if (!v || this.isEditMode || this.chassisPicked) return;
      const ok = (this.chassisList || []).some(x => (x.chassisNumber || '').toUpperCase() === v);
      if (!ok) this.toaster.show(`Please select a correct ${this.criteria === 'reg' ? 'Reg No.' : 'Chassis No.'} from the list.`,
        { classname: 'bg-danger text-white', delay: 3000 });
    }, 250);
  }

  // ===== 31.12.2026 Search Criteria (Chassis No. / Reg No.) =====
  /** chosen on the job card; PDI always searches by Chassis No. */
  searchCriteria: 'chassis' | 'reg' = 'chassis';
  // 02.01.2027 criteria button menu
  criteriaOpen = false;
  pickCriteria(c: 'chassis' | 'reg'): void {
    this.criteriaOpen = false;
    if (this.searchCriteria === c) return;
    this.searchCriteria = c;
    this.onSearchCriteriaChange();
  }
  closeCriteriaMenu(): void { setTimeout(() => this.criteriaOpen = false, 150); }
  get criteria(): 'chassis' | 'reg' { return this.isPdi ? 'chassis' : this.searchCriteria; }
  onSearchCriteriaChange(): void {
    this.selectedChassis = '';
    this.filteredChassisList = [];
    this.chassisNoMatch = false;
    this.chassisSearchTerm = '';
  }
  /** 1-3 characters: from the start; 4+: anywhere (same as the server) - only the chosen field */
  private matchesCriteria(x: any, key: string): boolean {
    if (!key) return true;
    const field = this.chassisKey(this.criteria === 'reg' ? x.registerNo : x.chassisNumber);
    return key.length < 4 ? field.startsWith(key) : field.includes(key);
  }
  /** dropdown text split around the typed part, for highlighting */
  hlParts(text: string | null | undefined): { pre: string; hit: string; post: string } {
    const t = String(text ?? '');
    const q = (this.selectedChassis || '').trim();
    if (!q) return { pre: t, hit: '', post: '' };
    const i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return { pre: t, hit: '', post: '' };
    return { pre: t.slice(0, i), hit: t.slice(i, i + q.length), post: t.slice(i + q.length) };
  }

  // ===== Global chassis search (modal) =====================================
  // Opens a modal (same NgbModal pattern this file already uses for the PDI
  // Checklist popup) so the user can look up a chassis that isn't in this
  // dealer's own inspected-lot list — e.g. a vehicle sold by another dealer.

  // openGlobalChassisSearch(content: any) {
  //   this.globalChassisSearchTerm = this.selectedChassis || '';
  //   this.globalSaleData = null;
  //   this.globalSearchNotFound = false;

  //   this.globalSearchModalRef = this.modalService.open(content, {
  //     size: 'lg',
  //     centered: true,
  //     backdrop: 'static'
  //   });
  // }

  // closeGlobalSearchModal() {
  //   this.globalSearchModalRef?.dismiss();
  //   this.globalSearchModalRef = null;
  //   this.globalChassisSearchTerm = '';
  //   this.globalSaleData = null;
  //   this.globalSearchNotFound = false;
  // }

  // searchGlobalChassis() {
  //   if (!this.globalChassisSearchTerm) {
  //     this.toaster.show('Enter a Chassis No to search.', { classname: 'bg-warning text-white', delay: 4000 });
  //     return;
  //   }
  //   this.globalSearching = true;
  //   this.globalSaleData = null;
  //   this.globalSearchNotFound = false;

  //   this.chassisSearchService.getGlobalChassisDetails(this.globalChassisSearchTerm).subscribe({
  //     next: (res: any) => {
  //       this.globalSearching = false;
  //       this.globalSaleData = res;
  //     },
  //     error: (err) => {
  //       this.globalSearching = false;
  //       console.error(err);
  //       this.globalSearchNotFound = true;
  //     },
  //   });
  // }
  
    openGlobalChassisSearch(content: any) {
    this.globalChassisSearchTerm = this.selectedChassis || '';
    this.globalSaleData = null;
    this.globalSearchNotFound = false;
    this.globalChassisSuggestions = [];

    this.globalSearchModalRef = this.modalService.open(content, {
      size: 'lg',
      centered: true,
      backdrop: 'static'
    });
  }

  closeGlobalSearchModal() {
    clearTimeout(this.globalSuggestTimer);
    this.globalChassisSuggestions = [];
    this.globalSearchModalRef?.dismiss();
    this.globalSearchModalRef = null;
    this.globalChassisSearchTerm = '';
    this.globalSaleData = null;
    this.globalSearchNotFound = false;
  }

  onGlobalChassisInput() {
    this.globalSaleData = null;
    this.globalSearchNotFound = false;
    clearTimeout(this.globalSuggestTimer);

    const term = (this.globalChassisSearchTerm || '').trim();
    if (term.length < 3) {
      this.globalChassisSuggestions = [];
      return;
    }

    this.globalSuggestTimer = setTimeout(() => {
      this.globalSuggestLoading = true;
      // 30.12.2026 PDI: the dealer's stock at ALL its locations (an employee's own list shows only his location)
      if (this.isPdi) {
        this.jobCardService.getAllInspectedChassis(this.dealerCode as any, 1, term).subscribe({
          next: (res: any[]) => {
            this.pdiGlobalRows = res || [];
            this.globalChassisSuggestions = this.pdiGlobalRows.map(x => ({
              chassisNo: x.chassisNumber, regNo: x.registerNo, customerName: 'In stock', dealerCode: this.dealerCode || '' }));
            this.globalSuggestLoading = false;
          },
          error: () => { this.globalChassisSuggestions = []; this.globalSuggestLoading = false; }
        });
        return;
      }
      this.chassisSearchService.searchGlobalChassisList(term).subscribe({
        next: (res: any) => {
          this.globalChassisSuggestions = res || [];
          this.globalSuggestLoading = false;
        },
        error: () => {
          this.globalChassisSuggestions = [];
          this.globalSuggestLoading = false;
        }
      });
    }, 300);
  }

  private pdiGlobalRows: any[] = [];
  selectGlobalChassis(item: any) {
    // 30.12.2026 PDI: a stock vehicle of any location of the dealer - use it like a pick from the chassis list
    if (this.isPdi) {
      const row = this.pdiGlobalRows.find(x => x.chassisNumber === item.chassisNo);
      if (row) {
        if (!(this.chassisList || []).some(x => x.chassisNumber === row.chassisNumber)) this.chassisList = [...(this.chassisList || []), row];
        this.closeGlobalSearchModal();
        this.selectChassis(row);
        return;
      }
    }
    this.globalChassisSearchTerm = item.chassisNo;
    this.globalChassisSuggestions = [];
    this.searchGlobalChassis();
  }

  // searchGlobalChassis() {
  //   if (!this.globalChassisSearchTerm) {
  //     this.toaster.show('Enter a Chassis No to search.', { classname: 'bg-warning text-white', delay: 4000 });
  //     return;
  //   }

  //   this.globalChassisSuggestions = [];
  //   this.globalSearching = true;
  //   this.globalSaleData = null;
  //   this.globalSearchNotFound = false;

  //   this.chassisSearchService.getGlobalChassisDetails(this.globalChassisSearchTerm).subscribe({
  //     next: (res: any) => {
  //       this.globalSearching = false;
  //       this.globalSaleData = res;
  //     },
  //     error: (err) => {
  //       this.globalSearching = false;
  //       console.error(err);
  //       this.globalSearchNotFound = true;
  //     },
  //   });
  // }

//  async searchGlobalChassis() {
//   if (!this.globalChassisSearchTerm) {
//     this.toaster.show('Enter a Chassis No to search.', { classname: 'bg-warning text-white', delay: 4000 });
//     return;
//   }

//   this.globalChassisSuggestions = [];
//   this.globalSearching = true;
//   this.globalSaleData = null;
//   this.globalSearchNotFound = false;

//   const term = this.globalChassisSearchTerm.trim();
//   const cleanKey = term.toUpperCase().replace(/[^A-Z0-9]/g, '');

//   try {
//     const [res, hv] = await Promise.all([
//       firstValueFrom(this.chassisSearchService.getGlobalChassisDetails(term)),
//       cleanKey ? this.exactHistory(cleanKey, 'all').catch(() => null) : Promise.resolve(null),
//     ]);

//     const finalKey = (res?.chassisNo || cleanKey).toUpperCase().replace(/[^A-Z0-9]/g, '');
//     const historyData =
//       hv || (finalKey && finalKey !== cleanKey ? await this.exactHistory(finalKey, 'all').catch(() => null) : null);

//     const custJob = historyData ? this.latestCustomerJob(historyData) : null;
//     const resolvedPartyName =
//       custJob?.['PartyName'] ||
//       res?.partyName ||
//       res?.customerName ||
//       '';

//     this.globalSaleData = {
//       ...res,
//       partyName: resolvedPartyName,
//       customerName: resolvedPartyName,
//     };
//   } catch (err) {
//     console.error(err);
//     this.globalSearchNotFound = true;
//   } finally {
//     this.globalSearching = false;
//   }
// }


async searchGlobalChassis() {
    const term = (this.globalChassisSearchTerm || '').trim();
    if (!term) {
      this.toaster.show('Enter a Chassis No to search.', { classname: 'bg-warning text-white', delay: 4000 });
      return;
    }

    this.globalChassisSuggestions = [];
    this.globalSearching = true;
    this.globalSaleData = null;
    this.globalSearchNotFound = false;

    // 31.12.2026 PDI: only a vehicle in the dealer's stock (not invoiced, any location of the dealer) - a sold vehicle
    // (with its customer and sale date) must not be taken for PDI
    if (this.isPdi) {
      const k = term.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const n = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      try {
        const rows: any[] = await firstValueFrom(this.jobCardService.getAllInspectedChassis(this.dealerCode as any, 1, term)) || [];
        const row = rows.find(x => n(x.chassisNumber) === k || n(x.registerNo) === k) || (rows.length === 1 ? rows[0] : null);
        if (row) {
          this.pdiGlobalRows = [row];
          this.globalSaleData = {
            chassisNo: row.chassisNumber, registerNo: row.registerNo, customerName: row.customerName, partyName: row.customerName,
            mobileNo: row.customerMobile, modelName: row.modelName, dealerCode: this.dealerCode || '', saleDate: null, _pdiRow: row
          };
        } else {
          this.globalSearchNotFound = true;
        }
      } catch { this.globalSearchNotFound = true; }
      this.globalSearching = false;
      return;
    }

    const cleanKey = term.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const norm = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    const localMatch = (this.chassisList || []).find(
      x => norm(x.chassisNumber) === cleanKey || norm(x.registerNo) === cleanKey
    );

    try {
      const [res, hv, currentVehicle] = await Promise.all([
        firstValueFrom(this.chassisSearchService.getGlobalChassisDetails(term)).catch(() => null),
        cleanKey ? this.exactHistory(cleanKey, 'all').catch(() => null) : Promise.resolve(null),
        firstValueFrom(this.http.get<any>(`${environment.apiUrl}/VehicleInfo`, {
          params: { chassisNo: term, regNo: term }
        })).catch(() => null),
      ]);
      const currentParty = currentVehicle?.partyDetails;
      const currentVehicleDetails = currentVehicle?.vehicleDetails;

      const finalKey = (res?.chassisNo || localMatch?.chassisNumber || cleanKey)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');

      const historyData =
        hv || (finalKey && finalKey !== cleanKey ? await this.exactHistory(finalKey, 'all').catch(() => null) : null);

      const custJob = historyData ? this.latestCustomerJob(historyData) : null;

      if (!res && !localMatch && !historyData && !currentVehicle) {
        this.globalSearchNotFound = true;
        return;
      }

      const resolvedPartyName =
        currentParty?.partyName ||
        res?.partyName ||
        res?.customerName ||
        localMatch?.partyName ||
        localMatch?.customerName ||
        custJob?.['PartyName'] ||
        '';

      this.globalSaleData = {
        ...(localMatch ? {
          chassisNo: localMatch.chassisNumber,
          registerNo: localMatch.registerNo,
          customerName: localMatch.customerName,
          mobileNo: localMatch.customerMobile,
          customerEmail: localMatch.customerEmail,
          address1: localMatch.address1,
          address2: localMatch.address2,
          city: localMatch.city,
          state: localMatch.state,
          pin: localMatch.pin,
          modelName: localMatch.modelName,
          colourName: localMatch.colourName,
          invoiceNo: localMatch.invoiceNo,
          saleDate: localMatch.saleDate,
          batteryNumber: localMatch.batteryNumber,
          motorNo: localMatch.motorNo,
          chargerNumber: localMatch.chargerNumber,
          controllerNo: localMatch.controllerNo,
          converterNo: localMatch.converterNo,
          batteryMake: localMatch.batteryMake,
          batteryCapacity: localMatch.batteryCapacity,
          batteryChemestry: localMatch.batteryChemestry,
          oemModelId: localMatch.oemModelId,
          vehiclePrevKms: localMatch.vehiclePrevkms,
          odoReading: localMatch.odoReading,
          duration: localMatch.duration,
          durationType: localMatch.durationType,
          expireWarrentyDate: localMatch.expireWarrentyDate,
          nextserviceDueDate: localMatch.nextserviceDueDate,
          insuranceExpDate: localMatch.insuranceExpDate,
          dealerCode: this.dealerCode || this.storageService.getDealerCode()
        } : {}),
        ...(res || {}),
        chassisNo: res?.chassisNo || localMatch?.chassisNumber || historyData?.chassisNo || term,
        registerNo: res?.registerNo || localMatch?.registerNo || currentVehicleDetails?.regNo || historyData?.regNo || '',
        customerLedgerId: currentParty?.ledgerId || res?.customerLedgerId || localMatch?.customerLedgerId || 0,
        partyName: resolvedPartyName,
        customerName: resolvedPartyName,
        mobileNo: currentParty?.partyMobile || res?.mobileNo || localMatch?.customerMobile || custJob?.['MobileNumber'] || '',
        customerAltMobile: currentParty?.partyAltMobile || res?.customerAltMobile || '',
        customerEmail: currentParty?.email || res?.customerEmail || res?.email || localMatch?.customerEmail || '',
        address1: currentParty?.address1 || res?.address1 || res?.address || localMatch?.address1 || '',
        address2: currentParty?.address2 || res?.address2 || localMatch?.address2 || '',
        city: currentParty?.city || res?.city || localMatch?.city || '',
        state: currentParty?.state || res?.state || localMatch?.state || '',
        pin: currentParty?.pin || res?.pin || res?.pincode || localMatch?.pin || '',
        modelName: res?.modelName || localMatch?.modelName || currentVehicleDetails?.modelName || historyData?.model || '',
        colourName: res?.colourName || localMatch?.colourName || currentVehicleDetails?.colorName || '',
        saleDate: res?.saleDate || localMatch?.saleDate || historyData?.saleDate || null,
        dealerCode: res?.dealerCode || localMatch?.dealerCode || currentVehicle?.dealerDetails?.dealerCode || this.dealerCode || this.storageService.getDealerCode() || '-'
      };
    } catch (err) {
      console.error(err);
      this.globalSearchNotFound = true;
    } finally {
      this.globalSearching = false;
    }
  }
  // Applies the globally-found chassis into this form and closes the modal.
  // This chassis isn't in the dealer's own inspected-lot list (chassisList
  // only ever holds this dealer's own vehicles), so onChassisChange()'s local
  // find() would never match it. This method now mirrors onChassisChange()
  // field-for-field instead of only filling customer/basic info — the backend
  // (GetGlobalChassisDataAsync) has been extended to also return battery
  // details, OemModelId and warranty (OdoReading/Duration/DurationType/
  // ExpireWarrentyDate), so "Valid till", "In Warranty Expired on", PDI
  // checklist and EBW lookup all populate exactly like a normal dropdown pick.
  applyGlobalChassisResult() {
    if (!this.globalSaleData) return;

    // 31.12.2026 PDI: only a stock vehicle - use it like a pick from the chassis list (dealer as customer, no sale date)
    if (this.isPdi) {
      const row = this.globalSaleData._pdiRow;
      if (!row) {
        this.toaster.show('PDI is only for a vehicle in your stock (not invoiced). This chassis is already sold.', { classname: 'bg-warning text-white', delay: 5000 });
        return;
      }
      if (!(this.chassisList || []).some(x => x.chassisNumber === row.chassisNumber)) this.chassisList = [...(this.chassisList || []), row];
      this.closeGlobalSearchModal();
      this.selectChassis(row);
      return;
    }

    const data = this.globalSaleData;

    this.markChassisPicked(this.globalChassisSearchTerm);
    this.selectedChassis = this.globalChassisSearchTerm;
    this.filteredChassisList = [];

    // ===== Same field set as onChassisChange() =====
    this.invoiceNo = data.invoiceNo || '';
    this.couponNo = this.selectedChassis.slice(-13);
    this.inwardType = this.isB2B ? 'B2B' : (data.inwardType || 'B2C');
    this.vehiclePrevkms = data.vehiclePrevKms || 0;

    // this.customerObj.customerLedgerId = data.customerLedgerId || 0;
    // this.customerObj.customerName = data.customerName || '';
    // this.customerObj.customerMobile = data.mobileNo || '';
    const saleCustomerName = data.customerName || '';
    const saleCustomerMobile = data.mobileNo || '';
    this.customerObj.customerLedgerId = data.customerLedgerId || 0;
    this.customerObj.customerName = '';       
    this.customerObj.customerMobile = '';
    this.customerObj.customerAltMobile = data.customerAltMobile || '';
    this.customerObj.customerEmail = data.customerEmail || data.email || '';
    this.customerObj.address1 = data.address1 || '';
    this.customerObj.address2 = data.address2 || '';
    this.customerObj.city = data.city || '';
    this.customerObj.state = data.state || '';
    this.customerObj.pin = data.pin || '';
    // this.customerObj.saleDate = data.saleDate ? String(data.saleDate).split('T')[0] : '';
    // this.customerObj.nextServiceDueDate = data.nextserviceDueDate ? String(data.nextserviceDueDate).split('T')[0] : '';
    // this.customerObj.insuranceExpDate = data.insuranceExpDate ? String(data.insuranceExpDate).split('T')[0] : '';
 
    this.customerObj.saleDate = this.toDisplayDateDDMMYYYY(data.saleDate);
    this.customerObj.nextServiceDueDate = this.toDisplayDateDDMMYYYY(data.nextserviceDueDate || data.nextServiceDueDate);
    this.customerObj.insuranceExpDate = this.toDisplayDateDDMMYYYY(data.insuranceExpDate);
   
     this.modelName = data.modelName
      ? data.modelName + (data.colourName ? ` (${data.colourName})` : '')
      : (data.modelName || '');

    this.registerNo = data.registerNo || '';

    // Battery details — same fields onChassisChange() sets
    this.batteryCapacity = data.batteryCapacity || '';
    this.batteryMake = data.batteryMake || '';
    this.batteryChemestry = data.batteryChemestry || '';
    this.batteryNumber = data.batteryNumber || '';
    this.motorNo = data.motorNo || '';
    this.controllerNo = data.controllerNo || '';
    this.converterNo = data.converterNo || '';
    this.chargerNumber = data.chargerNumber || '';

    // Warranty — same fields onChassisChange() sets, driving "Valid till" /
    // "In Warranty Expired on" in the Job Basic Information header
    this.odoReading = data.odoReading || 0;
    this.duration = data.duration || 0;
    this.durationType = data.durationType || '';
    this.expireWarrentyDate = data.expireWarrentyDate || '';
    this.oemModelId = data.oemModelId || 0;
    this.loadServiceHistory(this.selectedChassis);

    if (this.oemModelId) {
      this.loadPdiData(this.oemModelId);
    }

    this.loadEbwInfo(this.selectedChassis);

    // /VehicleInfo fallback — only fills whatever the DMS query above didn't
    // already resolve (e.g. if battery/motor rows are missing from
    // ChassisBatteryDetails but exist in the separate VehicleInfo source).
    this.http.get<any>(`${environment.apiUrl}/VehicleInfo`, {
      params: { chassisNo: this.selectedChassis, regNo: this.selectedChassis }
    }).subscribe({
      next: (res) => {
        const vd = res?.vehicleDetails;
        if (!vd) return;
        const vehicleModelId = Number(vd.oemModelId) || this.oemModelId;
        this.oemModelId = vehicleModelId;

        if (!this.modelName) {
          this.modelName = vd.modelName
            ? vd.modelName + (vd.colorName ? ` (${vd.colorName})` : '')
            : this.modelName;
        }
        this.loadServiceHistory(this.selectedChassis);
        this.registerNo = this.registerNo || vd.regNo || '';

        this.batteryNumber = this.batteryNumber || vd.batteries?.[0]?.batteryNo || '';
        this.batteryMake = this.batteryMake || vd.batteries?.[0]?.batteryMake || '';
        this.batteryCapacity = this.batteryCapacity || vd.batteries?.[0]?.capacity || '';
        this.batteryChemestry = this.batteryChemestry || vd.batteries?.[0]?.chemicalType || '';

        this.motorNo = this.motorNo || vd.motors?.[0]?.componentNo || '';
        this.chargerNumber = this.chargerNumber || vd.chargers?.[0]?.componentNo || '';
        this.controllerNo = this.controllerNo || vd.controllers?.[0]?.componentNo || '';
        this.converterNo = this.converterNo || vd.converters?.[0]?.componentNo || '';
      },
      error: () => {
        // best-effort only — don't block job card creation if this lookup fails
      }
    });
        // The current DMS chassis ledger takes precedence over older service-history owners.
    const histKey = (this.selectedChassis || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const useSaleCustomer = () => {
      if (saleCustomerName) this.customerObj.customerName = saleCustomerName;
      if (saleCustomerMobile) this.customerObj.customerMobile = saleCustomerMobile;
      if (this.customerObj.saleDate) {
        this.customerObj.saleDate = this.toDisplayDateDDMMYYYY(this.customerObj.saleDate);
      }
      this.loadCurrentChassisParty(this.selectedChassis, this.activeChassisToken);
    };
    this.exactHistory(histKey, 'all')
      .then(hv => { if (hv) this.fillFromServiceHistory(hv); useSaleCustomer(); })
      .catch(() => useSaleCustomer());

   
    this.closeGlobalSearchModal();
  }


  
  allowOnlyNumbers(
    event: any,
    field: 'rear' | 'front' | 'altMobile' | 'manualno'
  ) {
    const value = event.target.value.replace(/\D/g, '');
    event.target.value = value;

    switch (field) {
      case 'rear':
        this.airPressureRear = value;
        break;

      case 'front':
        this.airPressureFront = value;
        break;

      case 'altMobile':
        this.customerObj.customerAltMobile = value;
        break;

      case 'manualno':
        this.manualJobNo = value;
        break;
    }
  }


  onComplaintSearch(event: any): void {
    const value = String(event.target.value ?? '').trim().toLowerCase();

    // User ne typing start ki -> previous selection invalid
    this.complaintObj.complaintId = 0;
    this.complaintObj.complaint = '';
    this.filterComplaints(value);
  }

  onComplaintFocus(): void {
    this.filterComplaints('');
  }

  /**
   * 30.12.2026 B2C: Group Master first, then its Complaint Name. B2B has no Group Master: Complaint Name straight from the
   * B2B complaints (search by typing). If B2B complaints get a group later, the Group Master shows on B2B too.
   */
  get useComplaintGroup(): boolean {
    return !this.isB2B || (this.complaintMasterList || []).some((x: any) => Number(x.groupName ?? x.GroupName) > 0);
  }

  private filterComplaints(value: string): void {
    if (!this.useComplaintGroup) {
      this.filteredComplaints = (this.complaintMasterList || []).filter((x: any) =>
        String(x.complaintName ?? x.ComplaintName ?? '').toLowerCase().includes(value));
      this.showComplaintDropdown = this.filteredComplaints.length > 0;
      return;
    }
    if (this.selectedComplaintGroupId === null) {
      this.filteredComplaints = [];
      this.showComplaintDropdown = false;
      return;
    }

    this.filteredComplaints = this.complaintMasterList.filter(x =>
      Number(x.groupName ?? x.GroupName) === this.selectedComplaintGroupId &&
      String(x.complaintName ?? x.ComplaintName ?? '').toLowerCase().includes(value)
    );

    this.showComplaintDropdown = this.filteredComplaints.length > 0;
  }

  onComplaintGroupChange(): void {
    this.complaintObj.complaintCode = '';
    this.complaintObj.complaint = '';
    this.complaintObj.complaintId = 0;
    this.filteredComplaints = [];
    this.showComplaintDropdown = false;
  }


  selectComplaint(item: any): void {
    this.complaintObj.complaintCode = item.complaintName;
    this.complaintObj.complaint = item.complaintName;
    this.complaintObj.complaintId = item.id;

    this.filteredComplaints = [];
    this.showComplaintDropdown = false;
  }

  loadJobTypes() {
    this.selectedJobtype = '';
    this.jobCardService.getJobType(this.jobCategory).subscribe({
      next: (res) => {
        this.jobTypeList = res;

        if (this.isEditMode) {
          this.selectedJobtype = this.chassiseditData.jobCardHeader.jobtype;
          this.onJobType(true);
        } else if (this.fromEstimateData?.jobtype) {
          this.selectedJobtype = this.fromEstimateData.jobtype;
          this.onJobType(false, true);
        }
      },
      error: (err) => {
        console.error('Error fetching job types', err);
      }
    });
  }
  loadServiceHistory(chassisNo: string) {
    this.loadServiceCardHistory(chassisNo);   // 24.11.2026 full Service Card History + Previous Kms from the last job card
    const requestId = ++this.serviceScheduleRequestId;
    const saleDate = this.customerObj.saleDate;
    this.serviceHistoryList = [];

    if (!chassisNo || !saleDate) {
      this.serviceScheduleLoading = false;
      return;
    }

    this.serviceScheduleLoading = true;
    const modelId = Number(this.oemModelId);
    if (modelId) {
      this.loadModelServiceSchedule(chassisNo, modelId, saleDate, requestId);
      return;
    }

    this.form22MasterService.getOemModelList().subscribe({
      next: (models: any[]) => {
        if (requestId !== this.serviceScheduleRequestId || chassisNo !== this.selectedChassis) return;

        const modelIdFromName = this.findOemModelId(models);
        if (!modelIdFromName) {
          this.serviceScheduleLoading = false;
          console.error('Could not resolve OEM model for service schedule', {
            modelName: this.modelName,
            chassisNo
          });
          this.toaster.show('Could not identify the OEM model for this chassis service schedule.', {
            classname: 'bg-warning text-white',
            delay: 5000
          });
          return;
        }

        this.oemModelId = modelIdFromName;
        this.loadModelServiceSchedule(chassisNo, modelIdFromName, saleDate, requestId);
      },
      // error: (err) => {
        
      //   this.toastr.show("Something went wrong");
      //   console.error(err);
      error: err => {
        if (requestId !== this.serviceScheduleRequestId) return;
        this.serviceScheduleLoading = false;
        console.error('Error resolving OEM model for service schedule', err);
        this.toaster.show('Could not identify the OEM model for this chassis service schedule.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private loadModelServiceSchedule(
    chassisNo: string,
    modelId: number,
    saleDate: string,
    requestId: number
  ): void {
    this.modelwiseServiceScheduleService.getModelwiseservicescheduleList(modelId).subscribe({
      next: (res: any[]) => {
        if (requestId !== this.serviceScheduleRequestId || chassisNo !== this.selectedChassis) return;

        const schedules = Array.isArray(res) ? res : [];
        if (!schedules.length && this.normalizeModelName(this.modelName)) {
          this.form22MasterService.getOemModelList().subscribe({
            next: (models: any[]) => {
              if (requestId !== this.serviceScheduleRequestId || chassisNo !== this.selectedChassis) return;
              const modelIdFromName = this.findOemModelId(models);
              if (modelIdFromName && modelIdFromName !== modelId) {
                this.oemModelId = modelIdFromName;
                this.loadModelServiceSchedule(chassisNo, modelIdFromName, saleDate, requestId);
                return;
              }
              this.serviceHistoryList = [];
              this.serviceScheduleLoading = false;
            },
            error: err => {
              if (requestId !== this.serviceScheduleRequestId) return;
              this.serviceScheduleLoading = false;
              console.error('Error validating OEM model for service schedule', err);
            }
          });
          return;
        }

        const effectiveDates = schedules
          .map(item => this.toDateKey(item.effectiveDate))
          .filter((date): date is string => !!date)
          .sort();
        const latestEffectiveDate = effectiveDates[effectiveDates.length - 1] ?? null;
        const activeSchedules = schedules
          .filter(item => !latestEffectiveDate || this.toDateKey(item.effectiveDate) === latestEffectiveDate)
          .sort((a, b) => Number(a.seqno ?? 0) - Number(b.seqno ?? 0));

        let previousGraceDate: Date | null = null;
        this.serviceHistoryList = activeSchedules.map((item, index) => {
          const configuredDueDate = this.addDaysToDate(saleDate, Number(item.daysFrom) || 0);
          const nextAllowedDate = previousGraceDate
            ? this.addDaysToDate(previousGraceDate, 1)
            : null;
          const dueDate = configuredDueDate && nextAllowedDate && configuredDueDate < nextAllowedDate
            ? nextAllowedDate
            : configuredDueDate;
          const graceDate = dueDate ? this.addDaysToDate(dueDate, 15) : null;
          previousGraceDate = graceDate;
          return {
            srno: item.id ?? index + 1,
            serviceHead: item.serviceHead || item.serviceHeadName || '',
            serviceType: item.serviceType || item.serviceTypeName || '',
            serviceseq: item.seqno ?? index + 1,
            dueDate,
            graceDate,
            serviceStatus: graceDate && this.startOfDay(graceDate).getTime() < this.startOfDay(new Date()).getTime()
              ? 'Lapsed'
              : 'Upcoming',
            dealerName: '',
            jobDate: null
          };
        });
        this.applyServiceCardHistoryToSchedules();
        this.serviceScheduleLoading = false;

        const jobCardId = Number(this.chassiseditData?.jobCardHeader?.id) || 0;
        this.jobCardService.getJobCardServiceHistory(chassisNo, jobCardId).subscribe({
          next: (history: any[]) => {
            if (requestId !== this.serviceScheduleRequestId || chassisNo !== this.selectedChassis) return;
            const claimed = new Map(
              (Array.isArray(history) ? history : [])
                .filter(row => String(row.serviceStatus || '').toLowerCase() === 'availed')
                .map(row => [Number(row.srno), row])
            );
            this.serviceHistoryList = this.serviceHistoryList.map(row => {
              const claim = claimed.get(Number(row.srno));
              return claim
                ? { ...row, serviceStatus: 'Availed', dealerName: claim.dealerName || row.dealerName || '', jobDate: claim.claimDate }
                : row;
            });
          },
          error: err => console.error('Error fetching claimed service schedules', err)
        });
      },
      error: err => {
        if (requestId !== this.serviceScheduleRequestId) return;
        this.serviceScheduleLoading = false;
        console.error('Error fetching model service schedules', err);
        this.toaster.show('Could not load service schedules for this model.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private normalizeModelName(value: unknown): string {
    return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  private findOemModelId(models: any[]): number | null {
    const vehicleModel = this.normalizeModelName(this.modelName);
    const candidates = (Array.isArray(models) ? models : [])
      .map(model => ({
        id: Number(model.oemmodelId ?? model.oemModelId ?? model.id),
        name: this.normalizeModelName(model.oemModelName ?? model.modelName)
      }))
      .filter(model => model.id > 0 && model.name && vehicleModel.startsWith(model.name))
      .sort((a, b) => b.name.length - a.name.length);
    return candidates[0]?.id ?? null;
  }

  private toDateKey(value: unknown): string | null {
    if (!value) return null;
    const datePart = String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0];
    if (datePart) return datePart;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return null;
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private addDaysToDate(value: string | Date, days: number): Date | null {
    let date: Date;
    if (value instanceof Date) {
      date = new Date(value.getFullYear(), value.getMonth(), value.getDate());
    } else {
      const dateValue = String(value ?? '').trim().split('T')[0];
      const ymd = dateValue.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
      const dmy = dateValue.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
      if (ymd) {
        date = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
      } else if (dmy) {
        date = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      } else {
        const parsed = new Date(dateValue);
        if (Number.isNaN(parsed.getTime())) return null;
        date = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
      }
    }

    if (Number.isNaN(date.getTime())) return null;
    date.setDate(date.getDate() + days);
    return date;
  }

  private startOfDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  /**
   * 24.11.2026 - Service Card History of the selected chassis, B2C sources only (never the B2B / JobCardScanner data):
   *   1. DMS B2C job cards (api/JobCard/GetJobCardList, chassis filter, from 01.01.2000 to today)
   *   2. imported service history (api/jobcard-servicehistory-lookup/vehicle, all dealers)
   * Previous Kms (header) = the KMs of the latest of these job cards when that is higher than what the chassis data gave.
   * Not changed in edit mode, so editing an old job card is not blocked by later readings.
   */
  loadServiceCardHistory(chassisNo: string) {
    const chassis = (chassisNo || '').trim();
    this.serviceCardHistoryChassis = chassis;
    this.serviceCardHistory = [];
    if (!chassis) return;
    this.serviceCardHistoryLoading = true;
    const currentJobId = this.chassiseditData?.jobCardHeader?.id || 0;
    const today = new Date();
    const toDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const dms$ = this.jobCardService.getJobCardList({ dealerCode: this.isSuperAdmin ? null : this.storageService.getDealerCode(), fromDate: '2000-01-01', toDate, chassisNo: chassis })
      .pipe(catchError(() => of([])));
    const imported$ = this.shLookup.vehicle(chassis, 'all').pipe(catchError(() => of(null)));
    forkJoin([dms$, imported$]).subscribe(([dms, imported]: [any, any]) => {
      if (this.serviceCardHistoryChassis !== chassis) return;   // another chassis was picked meanwhile
      const rows: typeof this.serviceCardHistory = [];
      const dmsList: any[] = Array.isArray(dms) ? dms : (dms?.data || []);
      for (const it of dmsList) {
        const h = it?.jobCardHeader || {};
        if (String(it?.jobCardCustomer?.chassisNo || h.chassisno || '').trim().toUpperCase() !== chassis.toUpperCase()) continue;
        if (currentJobId && h.id === currentJobId) continue;
        rows.push({
          source: 'DMS', jobNo: String(h.jobNo ?? ''), jobDate: h.jobinDate || h.createdDate || null,
          regNo: it?.jobCardCustomer?.registerNo || '', kms: h.vehiclekms != null && h.vehiclekms !== '' ? Number(h.vehiclekms) : null,
          jobType: it?.jobtype || '', serviceHead: [it?.serviceHead, it?.serviceType].filter(Boolean).join(' / '),
          complaint: it?.complaint || '', location: it?.location || '', status: h.jobStatus || '', dealer: h.dealerCode || ''
        });
      }
      for (const v of (imported?.vehicles || [])) {
        if (String(v?.chassisNo || '').trim().toUpperCase() !== chassis.toUpperCase()) continue;
        for (const j of (v.jobs || [])) {
          rows.push({
            source: 'Service history', jobNo: String(j['JobNo'] ?? ''), jobDate: j['JobDate'] || null, regNo: j['RegNo'] || v.regNo || '',
            kms: j['KMS'] != null && j['KMS'] !== '' && !isNaN(Number(j['KMS'])) ? Number(j['KMS']) : null,
            jobType: j['JobType'] || '', serviceHead: j['ServiceHead'] || '', complaint: '', location: j['Location'] || '',
            status: j['JobStatus'] || j['Status'] || '', dealer: j['CompName'] || j['DealerCode'] || ''
          });
        }
      }
      rows.sort((a, b) => (b.jobDate ? new Date(b.jobDate).getTime() : 0) - (a.jobDate ? new Date(a.jobDate).getTime() : 0));
      this.serviceCardHistory = rows;
      this.applyServiceCardHistoryToSchedules();
      this.serviceCardHistoryLoading = false;
      // const last = rows.find(r => r.kms !== null);
      // if (!this.isEditMode && last && last.kms !== null && last.kms > (Number(this.vehiclePrevkms) || 0)) {
      //   this.vehiclePrevkms = last.kms;
      //   this.kmsError = this.vehicleKms !== null && this.vehicleKms !== undefined && String(this.vehicleKms).trim() !== '' && Number(this.vehicleKms) < last.kms
      //     ? `Odometer cannot be less than the last job card km (${last.kms} km).` : '';
      // }

        const jobDate = this.chassiseditData?.jobCardHeader?.jobinDate;
        const currentTime = this.isEditMode && jobDate ? new Date(jobDate).getTime() : null;

        const last = rows.find(r =>
          r.kms !== null &&
          (currentTime === null ||
            (!!r.jobDate && new Date(r.jobDate).getTime() <= currentTime))
        );

        if (last && last.kms !== null &&
            (this.isEditMode || last.kms > (Number(this.vehiclePrevkms) || 0))) {
          this.vehiclePrevkms = last.kms;
          this.kmsError = this.vehicleKms !== null && this.vehicleKms !== undefined &&
            String(this.vehicleKms).trim() !== '' && Number(this.vehicleKms) < last.kms
              ? `Odometer cannot be less than the last job card km (${last.kms} km).`
              : '';
        }
    }, () => { this.serviceCardHistoryLoading = false; });
  }

  private applyServiceCardHistoryToSchedules(): void {
     if (!this.serviceHistoryList.length || this.serviceCardHistoryChassis.toUpperCase() !== this.selectedChassis.toUpperCase()) {
       return;
     }

     this.serviceHistoryList = this.serviceHistoryList.map(schedule => {
       const serviceType = this.normalizeModelName(schedule.serviceType);
       const completed = serviceType
         ? this.serviceCardHistory.find(history => {
           const jobType = this.normalizeModelName(history.jobType);
           const historyService = this.normalizeModelName(history.serviceHead);
           return jobType === serviceType || historyService.includes(serviceType);
         })
         : null;

       return {
         ...schedule,
         dealerName: completed?.dealer?.trim() || '',
         ...(completed ? { serviceStatus: 'Availed', jobDate: completed.jobDate } : {})
       };
     });
  }

  loadJobSorces() {
    this.selectedJobSources = '';
    // 29.12.2026 B2B job card: B2B / Both job sources (all if none is tagged B2B yet)
    this.jobCardService.getJobSource(this.jobCategory).pipe(
      switchMap((r: any) => this.isB2B && !(r?.length) ? this.jobCardService.getJobSource() : of(r))
    ).subscribe({
      next: (res) => {
        this.jobSourceList = res;

        this.selectedJobSources = this.isEditMode
          ? this.chassiseditData?.jobCardHeader?.jobSource
          : this.jobSourceList?.[0]?.jobSourceId;
      },
      error: (err) => {
        console.error('Error fetching job types', err);
      }
    });
  }

  // loadChassisList() {

  //   this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

  //   if (!this.isSuperAdmin) {
  //     this.dealerCode = this.storageService.getDealerCode();
  //   } else {
  //     this.dealerCode = null;
  //   }
  //   this.jobTypeId = this.selectedJobtype

  //   this.jobCardService.getAllInspectedChassis(this.dealerCode, this.jobTypeId).subscribe(res => {
  //     this.chassisList = res;
  //     //console.log("Chassislist bind", this.chassisList);

  //     if (this.isEditMode && this.chassiseditData) {
  //       this.customerObj.saleDate = this.chassisList[0].saleDate?.split('T')[0];
  //       this.customerObj.insuranceExpDate = this.chassisList[0].insuranceExpDate?.split('T')[0];
  //       this.customerObj.nextServiceDueDate = this.chassisList[0].nextserviceDueDate?.split('T')[0];
  //       this.selectedChassis = this.chassiseditData.jobCardHeader.chassisno;

  //       setTimeout(() => {
  //         this.onChassisChange();
  //       }, 0);
  //     }

  //   });
  // }

  loadChassisList() {

  this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

  if (!this.isSuperAdmin) {
    this.dealerCode = this.storageService.getDealerCode();
  } else {
    this.dealerCode = null;
  }
  this.jobTypeId = this.selectedJobtype;

  this.chassisLoading = true;                                  
  this.jobCardService.getAllInspectedChassis(this.dealerCode, this.jobTypeId).subscribe({
    next: res => {
      this.chassisList = res;
      this.chassisLoading = false;                             

      // if (this.isEditMode && this.chassiseditData) {
      //   this.customerObj.saleDate = this.chassisList[0].saleDate?.split('T')[0];
      //   this.customerObj.insuranceExpDate = this.chassisList[0].insuranceExpDate?.split('T')[0];
      //   this.customerObj.nextServiceDueDate = this.chassisList[0].nextserviceDueDate?.split('T')[0];
      //   this.selectedChassis = this.chassiseditData.jobCardHeader.chassisno;

      //   setTimeout(() => {
      //     this.onChassisChange();
      //   }, 0);
      // }
      if (this.isEditMode && this.chassiseditData) {
      this.fillEditModeDetails();
    }
    },
    error: () => { this.chassisLoading = false; }               
  });
}
   private fillEditModeDetails(): void {
  const chassis = this.chassiseditData?.jobCardHeader?.chassisno;
  if (!chassis) return;
  this.selectedChassis = chassis;

  const s: any = this.chassisList?.find(x => x.chassisNumber == chassis);
  if (s) {
    this.customerObj.customerEmail = this.customerObj.customerEmail
      || s.customerEmail
      || s.CustomerEmail
      || s.email
      || s.Email
      || '';
    this.odoReading = s.odoReading;
    this.duration = s.duration;
    this.durationType = s.durationType;
    this.expireWarrentyDate = s.expireWarrentyDate;
    this.oemModelId = s.oemModelId ?? s.OemModelId;
  }
  this.loadServiceHistory(chassis);
  this.loadEbwInfo(chassis);

  if (this.oemModelId) {
    this.jobCardService.getPdiChecklist(this.oemModelId).subscribe((res: any) => {
      const saved = this.chassiseditData?.pdiChecklistChassiWise || [];
      this.pdiCheckList = res.map((m: any) => {
        const v = saved.find((x: any) => x.pdichecklistMasterId === m.id);
        return v ? { ...m, isStatus: v.isStatus, remarks: v.remarks } : m;
      });
    });
  }

  this.http.get<any>(`${environment.apiUrl}/VehicleInfo`, { params: { chassisNo: chassis } })
    .subscribe({
      // next: (res) => {
      //   this.customerObj.insuranceExpDate =
      //   this.customerObj.insuranceExpDate ||
      //   this.toDateInputValue(res?.vehicleDetails?.policyExpiryDate);
      //   const p = res?.partyDetails;
      //   if (!p) return;
      //   console.log('saved ledger:', this.customerObj.customerLedgerId, 'api ledger:', p.ledgerId);
      //   if (this.customerObj.customerLedgerId && p.ledgerId &&
      //       p.ledgerId != this.customerObj.customerLedgerId) return;

      //   const c = this.customerObj;
      //   c.customerEmail = c.customerEmail || p.email || '';
      //   c.address1 = c.address1 || p.address1 || '';
      //   c.address2 = c.address2 || p.address2 || '';
      //   c.city = c.city || p.city || '';
      //   c.state = c.state || p.state || '';
      //   c.pin = c.pin || p.pin || '';
      // },
      next: (res) => {
  const p = res?.partyDetails;
  const c = this.customerObj;
  console.log('VehicleInfo party:', p, 'saved customer:', c);
  if (!p) return;

  const sameCustomer =
    !c.customerLedgerId ||
    c.customerLedgerId == p.ledgerId ||
    this.normalizeName(c.customerName) === this.normalizeName(p.partyName) ||
    c.customerMobile === p.partyMobile;
  if (!sameCustomer) return;

  c.customerEmail = c.customerEmail || p.email || '';
  c.address1 = c.address1 || p.address1 || '';
  c.address2 = c.address2 || p.address2 || '';
  c.city = c.city || p.city || '';
  c.state = c.state || p.state || '';
  c.pin = c.pin || p.pin || '';

  c.insuranceExpDate = c.insuranceExpDate ||
    this.toDateInputValue(res?.vehicleDetails?.policyExpiryDate);
},
      error: (err) => console.error('VehicleInfo error', err)
    });
}
  loadPdiData(oemModelId: number) {

    this.jobCardService.getPdiChecklist(oemModelId).subscribe(res => {
      this.pdiCheckList = res
    });
  }
  toggle(section: string) {
    Object.keys(this.isOpen).forEach(key => {
      this.isOpen[key] = false;
    });

    this.isOpen[section] = true;
  }

  onLocationChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.selectedLocation = target.value;
  }


//   onJobType(isEdit = false, isFromEstimate: boolean = false) {
//     if (!this.selectedJobtype) return;

//     // FIXED: this method never branched on isSuperAdmin like every other
//     // chassis/location loader in this component does (fetchLocations,
//     // loadChassisList). It always sent the logged-in user's own dealerCode,
//     // so even a true SuperAdmin session got scoped to their own dealer and
//     // never saw other dealers' chassis (e.g. isSuperAdmin bypass in
//     // GetAllInspectedLotChassisAsync's "isSuperAdmin || v.DealerId == dealerCode"
//     // check never actually triggered because dealerCode was never null here).
//     this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
//     if (!this.isSuperAdmin) {
//       this.dealerCode = this.storageService.getDealerCode();
//     } else {
//       this.dealerCode = null;
//     }

//     // Load chassis
//     this.jobCardService
//       .getAllInspectedChassis(this.dealerCode, this.selectedJobtype)
//       .subscribe(res => {
//         this.chassisList = res;
//       });

//     // Load service heads
//     this.jobCardService
//       .getServiceHead(this.selectedJobtype)
//       .subscribe((res: any[]) => {

//         this.serviceHeadList = res;

//         // EDIT MODE
//         if (isEdit) {

//           this.selectedServiceHead =
//             this.chassiseditData.jobCardHeader.servicehead;

//           this.loadServiceType(this.selectedServiceHead, true);

//           return;
//         }

//         // FIXED: same missing branch here — this second dealerCode
//         // assignment (used for the chassis reload just below) also ignored
//         // isSuperAdmin.
//         if (!this.isSuperAdmin) {
//           this.dealerCode = this.storageService.getDealerCode();
//         } else {
//           this.dealerCode = null;
//         }

//         // Load chassis
//         this.jobCardService
//           .getAllInspectedChassis(this.dealerCode, this.selectedJobtype)
//           .subscribe(res => {
//             this.chassisList = res;

//             if (isFromEstimate && this.fromEstimateData?.chassisNo) {
//               const match = this.chassisList.find(
//                 x => x.chassisNumber == this.fromEstimateData.chassisNo
//               );

//               if (match) {
//                 // Found in the inspected-lot list — reuse the normal path so we
//                 // get full battery/motor/warranty data, same as edit mode.
//                 this.selectedChassis = this.fromEstimateData.chassisNo;
//                 this.onChassisChange();
//               } else {
//                 // Estimate chassis isn't in this dealer's inspected-lot list
//                 // (e.g. a walk-in) — fall back to what Estimate already resolved.
//                 this.applyEstimateVehicleFallback();
//               }
//             }
//           });

//         // Load service heads
//         this.jobCardService
//           .getServiceHead(this.selectedJobtype)
//           .subscribe((res: any[]) => {
//             this.serviceHeadList = res;

//             if (isEdit) {
//               this.selectedServiceHead = this.chassiseditData.jobCardHeader.servicehead;
//               this.loadServiceType(this.selectedServiceHead, true);
//               return;
//             }

//             if (this.serviceHeadList.length > 0) {
//               this.selectedServiceHead = this.serviceHeadList[0].serviceHeadId;
//               this.loadServiceType(this.selectedServiceHead);
//             } else {
//               this.selectedServiceHead = '';
//               this.selectedServiceType = '';
//               this.serviceTypeList = [];
//             }
//           });
//       });
// }

onJobType(isEdit = false, isFromEstimate: boolean = false) {
  if (!this.selectedJobtype) return;

  this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
  this.dealerCode = this.isSuperAdmin ? null : this.storageService.getDealerCode();

  // ===== 1) Chassis load =====
  // 28.12.2026 the full chassis list (SuperAdmin: all dealers; a dealer: every sold vehicle) took minutes and kept
  // "Searching chassis..." busy, because the typed search waited behind it. A new job card no longer loads it: the
  // typed search (from 2 characters) asks the API for just the matching chassis (at most 60). Edit / from-estimate
  // still load it, they need the job card's own chassis.
  if (!isEdit && !isFromEstimate) {
    this.chassisList = [];
    this.chassisLoading = false;
    if (this.customerPick?.pdi) this.customerPick = null;
    // 31.12.2026 PDI needs a stock vehicle: a chassis picked before (maybe sold, with its customer / sale date) is cleared
    if (this.isPdi && this.selectedChassis) {
      this.selectedChassis = '';
      this.customerObj.saleDate = '';
      this.toaster.show('PDI: select a vehicle from your stock.', { classname: 'bg-info text-white', delay: 3000 });
    }
    this.filterChassis();
    // 30.12.2026 PDI: the dealer's stock (not yet invoiced) is short - load it so the list shows on focus
    if (this.isPdi) {
      this.chassisLoading = true;
      this.jobCardService.getAllInspectedChassis(this.dealerCode as any, 1, undefined, this.pdiLocation()).subscribe({
        next: res => { if (!this.isPdi) return; this.chassisList = res || []; this.chassisLoading = false; this.filterChassis(); },
        error: () => { this.chassisLoading = false; }
      });
    }
  } else {
  const chassisLookup = isEdit
    ? this.chassiseditData?.jobCardHeader?.chassisno
    : this.fromEstimateData?.chassisNo;
  this.chassisLoading = true;
  this.jobCardService
    .getAllInspectedChassis(this.dealerCode, this.selectedJobtype, chassisLookup)
    .subscribe({
      next: res => {
        this.chassisList = res || [];
        this.chassisLoading = false;
        this.filterChassis();   

        if (isEdit) {
          this.fillEditModeDetails();
        }

        if (!isEdit && isFromEstimate && this.fromEstimateData?.chassisNo) {
          const match = this.chassisList.find(
            x => x.chassisNumber == this.fromEstimateData.chassisNo
          );

          if (match) {
            this.selectedChassis = this.fromEstimateData.chassisNo;
            this.onChassisChange();
          } else {
            this.applyEstimateVehicleFallback();
          }
        }
      },
      error: () => {
        this.chassisLoading = false;
      }
    });
  }

  // ===== 2) Service heads =====
  this.jobCardService
    .getServiceHead(this.selectedJobtype, this.jobCategory)
    .subscribe((res: any[]) => {
      this.serviceHeadList = res;

      if (isEdit) {
        this.selectedServiceHead = this.chassiseditData.jobCardHeader.servicehead;
        this.loadServiceType(this.selectedServiceHead, true);
        return;
      }

      if (this.serviceHeadList.length > 0) {
        this.selectedServiceHead = this.serviceHeadList[0].serviceHeadId;
        this.loadServiceType(this.selectedServiceHead);
      } else {
        this.selectedServiceHead = '';
        this.selectedServiceType = '';
        this.serviceTypeList = [];
      }
    });
}
  onServiceHeadChange() {
    this.loadServiceType(this.selectedServiceHead);
  }

  loadServiceType(serviceHeadId: number, isEdit = false) {

    this.jobCardService
      .getServiceType(serviceHeadId)
      .subscribe((res: any[]) => {

        this.serviceTypeList = res;

        // EDIT MODE
        if (isEdit) {

          this.selectedServiceType =
            this.chassiseditData.jobCardHeader.servicetype;

          return;
        }

        // SINGLE VALUE AUTO SELECT
        if (this.serviceTypeList.length === 1) {

          this.selectedServiceType =
            this.serviceTypeList[0].serviceTypeId;

        }
        else {

          this.selectedServiceType = '';

        }

      });
  }

//   onChassisChange() {
//     //debugger;
//     if (!this.selectedChassis) return;
//     this.loadServiceHistory(this.selectedChassis);

//     const selected = this.chassisList.find(
//       x => x.chassisNumber == this.selectedChassis
//     );

//     if (!selected) return;

//     this.invoiceNo = selected.invoiceNo;
//     this.couponNo = this.selectedChassis.slice(-13);
//     this.inwardType = this.isB2B ? 'B2B' : (selected.inwardType || 'B2C');
//     this.vehiclePrevkms = selected.vehiclePrevkms;
//     this.customerObj.customerLedgerId = selected.customerLedgerId;
//     this.customerObj.customerName = selected.partyName ;
//     this.customerObj.customerMobile = selected.customerMobile;
//     this.customerObj.customerAltMobile = selected.customerAltMobile;
//     this.customerObj.saleDate = selected.saleDate?.split('T')[0];
//     this.customerObj.nextServiceDueDate = selected.nextserviceDueDate?.split('T')[0];
//     this.customerObj.insuranceExpDate = selected.insuranceExpDate?.split('T')[0];

//     this.modelName = selected.modelName
//       + (selected.colourName ? ' (' + selected.colourName + ')' : '');

//     this.registerNo = selected.registerNo;
//     this.batteryCapacity = selected.batteryCapacity;
//     this.batteryMake = selected.batteryMake;
//     this.batteryChemestry = selected.batteryChemestry;
//     this.batteryNumber = selected.batteryNumber;
//     this.motorNo = selected.motorNo;
//     this.controllerNo = selected.controllerNo;
//     this.converterNo = selected.converterNo;
//     this.chargerNumber = selected.chargerNumber;
//     this.odoReading = selected.odoReading;
//     this.duration = selected.duration;
//     this.durationType = selected.durationType;
//     this.expireWarrentyDate = selected.expireWarrentyDate;
//     this.oemModelId = selected.oemModelId;

//     if (this.oemModelId) {
//       this.loadPdiData(this.oemModelId);
//     }

//     this.loadEbwInfo(this.selectedChassis); // NEW
//     this.applyPartyNameFromHistory(this.selectedChassis, false);
//   }

//  private async applyPartyNameFromHistory(chassisNo: string, showToast = false): Promise<void> {
//   const cleanKey = (chassisNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
//   if (!cleanKey) return;

//   try {
//     const hv: any = await this.exactHistory(cleanKey, 'all');
//     if (!hv) return;

//     const jobs: any[] = Array.isArray(hv.jobs) ? hv.jobs : [];
//     const norm = (s: any) => String(s || '').trim().toLowerCase();

//     const sortedJobs = [...jobs].sort((a, b) => {
//       const da = new Date(a?.['JobCardDate'] || a?.['CreatedDate'] || 0).getTime();
//       const db = new Date(b?.['JobCardDate'] || b?.['CreatedDate'] || 0).getTime();
//       return db - da;
//     });

//     const partyJob =
//       sortedJobs.find(j => norm(j?.['PartyName'])) ||
//       (typeof this.latestCustomerJob === 'function' ? this.latestCustomerJob(hv) : null);

//     const partyName = String(
//       partyJob?.['PartyName'] || hv?.['PartyName'] || hv?.['CustomerName'] || ''
//     ).trim();

//     if (partyName) {
//       this.customerObj.customerLedgerId = 0;
//       this.customerObj.customerName = partyName;

//       const partyMobile = String(
//         partyJob?.['PartyMobile'] ||
//         partyJob?.['CustomerMobile'] ||
//         partyJob?.['MobileNo'] ||
//         hv?.['CustomerMobile'] ||
//         ''
//       ).trim();

//       if (partyMobile) {
//         this.customerObj.customerMobile = partyMobile;
//       }

//     }
//   } catch (err) {
//     console.warn('applyPartyNameFromHistory failed:', err);
//   }
// }

onChassisChange() {
  if (!this.selectedChassis) return;

  const token = ++this.activeChassisToken;

  const selected = this.chassisList.find(
    x => x.chassisNumber == this.selectedChassis
  );

  if (!selected) return;

  // 31.12.2026 open job card of this chassis: say who opened it (an open DMS job card blocks a new one)
  if (!this.checkOpenJobCard(selected)) { this.selectedChassis = ''; return; }

  this.invoiceNo = selected.invoiceNo;
  this.couponNo = this.selectedChassis.slice(-13);
  this.inwardType = this.isB2B ? 'B2B' : (selected.inwardType || 'B2C');
  this.vehiclePrevkms = selected.vehiclePrevkms;
  this.customerObj.customerLedgerId = selected.customerLedgerId;

  // Fakt selected.partyName vapra — lagech bind hoil
  const partyName = String(selected.partyName || '').trim();
  this.customerObj.customerName =
    partyName && partyName.toLowerCase() !== 'ram auto' ? partyName : '';

  this.customerObj.customerMobile = selected.customerMobile || '';
  this.customerObj.customerAltMobile = selected.customerAltMobile;
  this.customerObj.customerEmail = selected.customerEmail || '';
  this.customerObj.address1 = selected.address1 || '';
  this.customerObj.address2 = selected.address2 || '';
  this.customerObj.city = selected.city || '';
  this.customerObj.state = selected.state || '';
  this.customerObj.pin = selected.pin || '';
  // this.customerObj.saleDate = selected.saleDate?.split('T')[0];
  // this.customerObj.nextServiceDueDate = selected.nextserviceDueDate?.split('T')[0];
  // this.customerObj.insuranceExpDate = selected.insuranceExpDate?.split('T')[0];
  this.customerObj.saleDate = selected.saleDate?.split('T')[0];
  this.customerObj.nextServiceDueDate = selected.nextserviceDueDate?.split('T')[0];
  this.customerObj.insuranceExpDate = selected.insuranceExpDate?.split('T')[0];
  this.applyEstimateCustomerDetails(this.selectedChassis);

    const rawSaleDate =
    selected?.saleDate ??
    selected?.SaleDate ??
    selected?.invoiceDate ??
    selected?.InvoiceDate ??
    '';

  this.customerObj.saleDate = this.toDisplayDateDDMMYYYY(rawSaleDate);
  this.customerObj.nextServiceDueDate = this.toDisplayDateDDMMYYYY( selected.nextserviceDueDate || selected.nextServiceDueDate);
  this.customerObj.insuranceExpDate = this.toDisplayDateDDMMYYYY(selected.insuranceExpDate);
    this.modelName = selected.modelName + (selected.colourName ? ' (' + selected.colourName + ')' : '');

  this.registerNo = selected.registerNo;
  this.batteryCapacity = selected.batteryCapacity;
  this.batteryMake = selected.batteryMake;
  this.batteryChemestry = selected.batteryChemestry;
  this.batteryNumber = selected.batteryNumber;
  this.motorNo = selected.motorNo;
  this.controllerNo = selected.controllerNo;
  this.converterNo = selected.converterNo;
  this.chargerNumber = selected.chargerNumber;
  this.odoReading = selected.odoReading;
  this.duration = selected.duration;
  this.durationType = selected.durationType;
  this.expireWarrentyDate = selected.expireWarrentyDate;
  this.oemModelId = selected.oemModelId ?? selected.OemModelId;
  this.loadServiceHistory(this.selectedChassis);

  if (this.oemModelId) {
    this.loadPdiData(this.oemModelId);
  }

  this.loadEbwInfo(this.selectedChassis);

  // 30.12.2026 PDI: the vehicle is in the dealer's stock - Customer Details = the dealer, no sale date, no last customer
  if (this.isPdi && !this.isEditMode) {
    this.customerObj.saleDate = '';
    this.applyPdiCustomer(selected, token);
    return;
  }
  if (this.customerPick?.pdi) this.customerPick = null;

  // 31.12.2026 the customer of the chassis's latest job (DMS job card or merged service history) is kept
  this.applyLastJobPick(selected, token);

  if (!this.customerObj.customerName) {
    void this.applyPartyNameFromHistory(this.selectedChassis, false, token);
  }
  this.loadCurrentChassisParty(this.selectedChassis, token);
}

/** 31.12.2026 new job card: Customer Details = customer of the latest job of this chassis (a hand-picked / Job ledger still wins) */
private applyLastJobPick(selected: any, token: number): void {
  if (this.isEditMode || !String(selected?.lastJobPartyName || '').trim()) return;
  if (this.customerPick && this.customerPick.chassis === (this.selectedChassis || '')) return;   // picked by hand
  const chassis = this.selectedChassis || '';
  const id = Number(selected.lastJobLedgerId) || 0;
  const base: any = { id, ledgerName: selected.lastJobPartyName, mobileNumber: selected.lastJobMobile || '' };
  this.customerPick = { chassis, ledger: base };
  this.reapplyCustomerPick();
  if (!id) return;
  this.http.get<CustomerLedger | null>(`${environment.apiUrl}/customer-ledger-lookup/${id}`).subscribe({
    next: l => {
      if (token !== this.activeChassisToken || !l?.id || this.customerPick?.chassis !== chassis || this.customerPick.ledger?.id !== id) return;
      this.customerPick = { chassis, ledger: l };
      this.reapplyCustomerPick();
    },
    error: () => { /* name / mobile of the last job stay */ }
  });
}

/** 31.12.2026 an open job card of this chassis: in this DMS it blocks a new one; an open history job only warns */
private checkOpenJobCard(selected: any): boolean {
  if (this.isEditMode || this.isPdi || !selected?.openJobCardNo) return true;
  const when = selected.openJobDate ? ` on ${this.toDisplayDateDDMMYYYY(selected.openJobDate)}` : '';
  const who = selected.openJobOpenedBy ? ` by ${selected.openJobOpenedBy}` : '';
  const where = selected.openJobDealer ? ` at ${selected.openJobDealer}` : '';
  if (selected.openJobInDms) {
    Swal.fire({
      icon: 'warning', title: 'Job card still open',
      text: `Job card ${selected.openJobCardNo} of this chassis is open (opened${who}${where}${when}). Close it with a billed Repair Bill or a Material Transfer before opening a new job card.`
    });
    return false;
  }
  this.toaster.show(`Service history shows job ${selected.openJobCardNo} of this chassis not closed (${(who + where + when).trim()}).`,
    { classname: 'bg-warning text-dark', delay: 6000 });
  return true;
}

private loadCurrentChassisParty(chassisNo: string, token: number): void {
  if (!chassisNo) return;
  this.loadLastJobLedger(chassisNo, token);   // 29.12.2026

  this.http.get<any>(`${environment.apiUrl}/VehicleInfo`, {
    params: { chassisNo }
  }).subscribe({
    next: (res) => {
      if (token !== this.activeChassisToken) return;
      const party = res?.partyDetails;
      if (!String(party?.partyName || '').trim()) { this.reapplyCustomerPick(); return; }

      this.customerObj.customerLedgerId = party.ledgerId ?? this.customerObj.customerLedgerId;
      this.customerObj.customerName = party.partyName;
      this.customerObj.customerMobile = party.partyMobile || this.customerObj.customerMobile;
      this.customerObj.customerAltMobile = party.partyAltMobile || this.customerObj.customerAltMobile;
      this.customerObj.customerEmail = party.email || this.customerObj.customerEmail;
      this.customerObj.address1 = party.address1 || this.customerObj.address1;
      this.customerObj.address2 = party.address2 || this.customerObj.address2;
      this.customerObj.city = party.city || this.customerObj.city;
      this.customerObj.state = party.state || this.customerObj.state;
      this.customerObj.pin = party.pin || this.customerObj.pin;
      this.reapplyCustomerPick();
    },
    error: (err) => {
      console.error('Could not resolve the current chassis customer from VehicleInfo.', err);
      this.reapplyCustomerPick();
    }
  });
}

  private async applyPartyNameFromHistory(
    chassisNo: string,
    showToast = false,
    token: number = this.activeChassisToken
  ): Promise<void> {
    const cleanKey = (chassisNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanKey) return;

    try {
      const hv: any = await this.exactHistory(cleanKey, 'all');
      if (token !== this.activeChassisToken || !hv) return;

      const jobs: any[] = Array.isArray(hv.jobs) ? hv.jobs : [];
      const sortedJobs = [...jobs].sort((a, b) => {
        const da = new Date(a?.['JobCardDate'] || a?.['JobDate'] || a?.['CreatedDate'] || 0).getTime();
        const db = new Date(b?.['JobCardDate'] || b?.['JobDate'] || b?.['CreatedDate'] || 0).getTime();
        return db - da;
      });

      const latestWithParty =
        sortedJobs.find(j => String(j?.['PartyName'] ?? '').trim() !== '') ||
        (typeof this.latestCustomerJob === 'function' ? this.latestCustomerJob(hv) : null);

      const dbPartyName = String(
        latestWithParty?.['PartyName'] ?? hv?.['PartyName'] ?? hv?.['CustomerName'] ?? ''
      ).trim();

      if (dbPartyName && !String(this.customerObj.customerName || '').trim()) {
        this.customerObj.customerLedgerId = 0;
        this.customerObj.customerName = dbPartyName;

        const dbMobile = String(
          latestWithParty?.['MobileNumber'] ??
          latestWithParty?.['PartyMobile'] ??
          latestWithParty?.['CustomerMobile'] ??
          hv?.['CustomerMobile'] ??
          ''
        ).trim();

        if (dbMobile) {
          this.customerObj.customerMobile = dbMobile;
        }
      }
      this.reapplyCustomerPick();
    } catch (err) {
      console.warn('applyPartyNameFromHistory failed:', err);
    }
  }

  private fillFromServiceHistory(v: ShVehicle) {
    const token = this.activeChassisToken;
    const jobs = this.sortedJobs(v);
    const pick = (key: string): string => {
      for (const j of jobs) {
        const x = j?.[key];
        if (x !== null && x !== undefined && String(x).trim() !== '') return String(x).trim();
      }
      return '';
    };
    const filled: string[] = [];
    const take = (current: any, value: string, label: string) => {
      if (current || !value) return current;
      filled.push(label);
      return value;
    };

    if (token !== this.activeChassisToken) return;

    this.registerNo = take(this.registerNo, v.regNo || '', 'Reg No');
    this.modelName = take(this.modelName, v.model || pick('Model'), 'Model');

    const dbPartyName = pick('PartyName') || String((v as any)?.['PartyName'] ?? '').trim();
    const dbMobile = pick('MobileNumber');

    if (dbPartyName) {
      this.customerObj.customerLedgerId = 0;
      this.customerObj.customerName = dbPartyName;
      if (dbMobile) {
        this.customerObj.customerMobile = dbMobile;
      }
      filled.push('Customer');
    } else if (!this.customerObj.customerMobile && dbMobile) {
      this.customerObj.customerMobile = dbMobile;
    }
    this.applyEstimateCustomerDetails(this.selectedChassis);
    this.reapplyCustomerPick();   // 29.12.2026

    // this.customerObj.saleDate = take(
    //   this.customerObj.saleDate,
    //   v.saleDate ? String(v.saleDate).split('T')[0] : '',
    //   'Sale Date'
    // );
    this.customerObj.saleDate = take(
      this.customerObj.saleDate,
      v.saleDate ? this.toDisplayDateDDMMYYYY(v.saleDate) : '',
      'Sale Date'
    );
    this.loadServiceHistory(this.selectedChassis);
    this.batteryNumber = take(this.batteryNumber, pick('BatterySerialNo1'), 'Battery No');

    this.shPastJobs = jobs;
    this.shPastJobsChassis = this.selectedChassis;
    this.shDetailsChassis = this.selectedChassis;

    const kms = jobs.length ? Number(jobs[0]?.['KMS']) : NaN;
    this.shLastKms = isNaN(kms) ? null : kms;
    if (!this.vehiclePrevkms && this.shLastKms) {
      this.vehiclePrevkms = this.shLastKms;
    }

    const msg = jobs.length
      ? `Service history: ${jobs.length} past job(s) found.` +
        (filled.length ? ` Filled: ${filled.join(', ')}.` : '') +
        ' Please verify before saving.'
      : 'Vehicle selected. No past jobs in service history.';
    this.toaster.show(msg, { classname: 'bg-success text-white', delay: 5000 });
  }

onChassisInputEnter(event: Event) {
  event.preventDefault();
  const val = (this.selectedChassis || '').trim();
  if (!val) return;

  this.filteredChassisList = [];

  const exactLocal = this.chassisList.find(
    x =>
      x.chassisNumber?.toLowerCase() === val.toLowerCase() ||
      x.registerNo?.toLowerCase() === val.toLowerCase()
  );

  if (exactLocal) {
    this.markChassisPicked(exactLocal.chassisNumber);
    this.selectedChassis = exactLocal.chassisNumber;
    this.onChassisChange();
    return;
  }

  this.lookupScanned(val);
  // this.applyPartyNameFromHistory(val, false);
}

  private loadEbwInfo(chassisNo: string): void {
    this.ebwExpiryDate = '';
    this.hasEbw = false;
    this.ebwInvoiceId = null;
    this.ebwBillNo = null;

    this.ebwInvoiceService.getByChassisNo(chassisNo).subscribe({
      next: (res: any) => {
        if (!res) return; // no EBW purchased — nothing to show, this is normal

        this.hasEbw = true;
        this.ebwExpiryDate = res.warrantyEndDate || '';
        this.ebwSchemeName = res.schemeName || '';
        this.ebwInvoiceId = res.id || null;
        this.ebwBillNo = res.billNo || null;

        // Only fill battery number if the inspected-lot list didn't already have one
        if (!this.batteryNumber && res.batteryNumber) {
          this.batteryNumber = res.batteryNumber;
        }
      },
      error: () => {
        // best-effort — don't block job card creation if this lookup fails
      }
    });
  }

  openEbwInvoice(): void {
    if (!this.ebwInvoiceId) return;
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/ebw-invoice', this.ebwInvoiceId])
    );
    window.open(url, '_blank');
  }
  // PDiChecklist popup
  openPdiModal(content: any) {

    if (!this.selectedChassis || this.selectedChassis.trim() === '') {
      Swal.fire({
        icon: 'warning',
        text: 'Please select chassis number before opening PDI checklist',
        width: '300px'
      });
      return;
    }

    //  EDIT MODE → data preserve
    if (this.isEditMode && this.chassiseditData?.pdiChecklistChassiWise?.length) {

      const savedPdi = this.chassiseditData.pdiChecklistChassiWise;

      this.pdiCheckList = this.pdiCheckList.map(item => {

        const match = savedPdi.find(
          (x: any) => x.pdichecklistMasterId === item.id
        );

        return {
          ...item,
          isStatus: match ? match.isStatus : true,
          remarks: match ? match.remarks : ''
        };
      });

    } else {
      //  ADD MODE → default
      this.pdiCheckList = this.pdiCheckList.map(x => ({
        ...x,
        isStatus: false,
        remarks: ''
      }));
    }

    this.modalService.open(content, {
      size: 'xl',
      centered: true,
      backdrop: 'static',
      keyboard: false
    });
  }
  validatePdi(): boolean {
    return this.pdiCheckList.every(x =>
      x.isStatus !== null && x.isStatus !== undefined && x.remarks && x.remarks.trim() !== ''
    );
  }
  onClose(modal: any) {
    // if (!this.validatePdi()) {
    //   Swal.fire({
    //     icon: 'error',
    //     title: 'Incomplete Checklist',
    //     text: 'Please complete all PDI items before closing',
    //     width: '300px'
    //   });
    //   return;
    // }

    modal.dismiss();
  }


  // add complain section 
  addComplaint() {

    if (
      !this.complaintObj.customerVoice ||
      !this.complaintObj.complaint ||
      (this.useComplaintGroup && this.selectedComplaintGroupId === null)
    ) {
      Swal.fire({
        icon: 'error',
        title: 'Validation',
        text: this.useComplaintGroup ? 'Please fill Customer Voice, Group Master, and Complaint Name.' : 'Please fill Customer Voice and Complaint Name.',
        width: '300px'
      });
      return;
    }

    // Complaint Code Validation
    if (!this.complaintObj.complaintId) {
      this.toastr.show('Please select a valid Complaint Code from dropdown', {
        classname: 'bg-warning text-white',
        delay: 2000
      });
      return;
    }

    this.complaintList.push({
      ...this.complaintObj,
      groupId: this.selectedComplaintGroupId,
      groupName: this.groupMasterList.find(
        (group: any) => Number(group.id) === this.selectedComplaintGroupId
      )?.groupName ?? ''
    });

    // Reset fields
    this.selectedComplaintGroupId = null;
    this.filteredComplaints = [];
    this.showComplaintDropdown = false;
    this.complaintObj = {
      customerVoice: '',
      complaintCode: '',
      complaintId: 0,
      complaint: ''
    };
  }
  deleteComplaint(index: number) {
    this.complaintList.splice(index, 1);
  }
  calculateEstimatedDelivery() {

    if (!this.jobInDate || !this.jobInTime) {
      return;
    }

    const dateTime = new Date(`${this.jobInDate}T${this.jobInTime}`);

    // Add 30 minutes
    dateTime.setMinutes(dateTime.getMinutes() + 30);

    // Date
    this.estDelDate = toLocalDateInputValue(dateTime);

    // Time
    this.estDelTime = dateTime.toTimeString().substring(0, 5);
  }

  savePdi() {

    if (this.pdiCheckList.length == 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please Add atleast one checklist for this model.',
        width: '300px'
      });
      return;
    }
    this.pdiCheckList = this.pdiCheckList.map(x => ({
      ...x,
      isStatus: x.isStatus === true,
      remarks: x.remarks || ''
    }));

    this.isPdiSaved = true;

    Swal.fire({
      icon: 'success',
      title: 'PDI Checklist has been done.',
      timer: 1500,
      showConfirmButton: false
    }).then(() => {
      this.modalService.dismissAll();
    });
  }
  //insert jobcard
  isSubmitted = false;
  isSaving = false;
  saveJobCard() {
    // NEW: hard stop for re-entrant calls — double-click, a second (click)/(ngSubmit)
    // firing, or the user clicking again before the loader visually blocks input.
    if (this.isSaving) {
      return;
    }

    this.isSubmitted = true;

    if (this.selectedJobtype == 1 && this.pdiCheckList.length == 0) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please Add atleast one checklist for this model.',
        width: '300px'
      });
      return;
    }

    if (!this.supervisor) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please select Supervisor.',
        width: '300px'
      });
      return;
    }
    if (!this.technician) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please select Technician.',
        width: '300px'
      });
      return;
    }
    if (!this.selectedJobSources) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please select Job Source.',
        width: '300px'
      });
      return;
    }
    // 25.11.2026 Odometer (km) is required and can never be less than the last job card's reading (every user)
    const kmsEntered = this.vehicleKms !== null && this.vehicleKms !== undefined && String(this.vehicleKms).trim() !== '';
    const kms = Number(this.vehicleKms);
    const lastKms = Number(this.vehiclePrevkms) || 0;
    if (!kmsEntered || isNaN(kms) || kms < 0) {
      this.kmsError = 'Odometer (km) is required.';
      Swal.fire({ icon: 'warning', title: 'Validation', text: 'Please enter Odometer (km).', width: '300px' });
      return;
    }
    if (kms < lastKms) {
      this.kmsError = `Odometer cannot be less than the last job card km (${lastKms} km).`;
      Swal.fire({ icon: 'warning', title: 'Validation', text: this.kmsError, width: '320px' });
      return;
    }

    // 25.11.2026 Photos tab: at least one photo for a new job card (and for an edited one that has none yet)
    // 28.12.2026 not required on the B2C job card (Photos section hidden); 02.01.2027 B2B: required again
    if (this.isB2B && this.pendingPhotos.length === 0 && this.savedPhotos.length === 0 && !this.isEditMode) {
      this.photoError = 'At least one photo is required.';
      this.isOpen.photos = true;
      Swal.fire({ icon: 'warning', title: 'Validation', text: 'Please attach at least one photo (Photos tab).', width: '300px' });
      return;
    }

    const jobIn = new Date(`${this.jobInDate}T${this.jobInTime}`);
    const estDel = new Date(`${this.estDelDate}T${this.estDelTime}`);

    if (estDel <= jobIn) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Estimated Delivery Date & Time should be greater than Job In Date & Time.',
        width: '350px'
      });
      return;
    }
    if (!this.observation) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Observation required.',
        width: '350px'
      });
      return;
    }
    if (!this.supervisorComment) {
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Supervisor Comment required.',
        width: '350px'
      });
      return;
    }

    this.showComplaintValidation = false;

    if (
      this.complaintObj.customerVoice?.trim() ||
      this.complaintObj.complaint?.trim() ||
      this.selectedComplaintGroupId !== null
    ) {
      this.showComplaintValidation = true;
      this.isOpen.voice = true;
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please click Add to save the Customer Voice details.',
        width: '350px'
      });
      return;
    }

    if (this.complaintList.length === 0) {
      this.showComplaintValidation = true;
      this.isOpen.voice = true;
      Swal.fire({
        icon: 'warning',
        title: 'Validation',
        text: 'Please add at least one Customer Voice.',
        width: '350px'
      });
      return;
    }

    if (this.selectedJobtype == 1 && !this.isPdiSaved) {
      Swal.fire('Error', 'Please complete PDI first', 'error');
      return;
    }

    if (!this.selectedChassis || this.selectedChassis.trim() === '') {
      this.toaster.show("Please select chassis number.", { classname: 'bg-warning text-white', delay: 5000 })
      return;
    } else if (!this.selectedJobtype || this.selectedJobtype === '') {
      this.toaster.show("Please select Job type.", { classname: 'bg-warning text-white', delay: 5000 })
      return;
    }
    // 29.12.2026 required: Job Type, Service Head, Service Location, and
    //   B2C: Service Type (when the head has service types)  |  30.12.2026 B2B: Priority (no Service Type)
    const blank = (v: any) => v === null || v === undefined || String(v).trim() === '' || String(v) === '0';
    if (blank(this.selectedServiceHead)) {
      this.showHeaderValidation = true;
      this.toaster.show("Please select Service Head.", { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }
    if (this.isB2B && blank(this.selectedPriority)) {
      this.showHeaderValidation = true;
      this.toaster.show("Please select Priority.", { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }
    if (!this.isB2B && (this.serviceTypeList?.length || 0) > 0 && blank(this.selectedServiceType)) {
      this.showHeaderValidation = true;
      this.toaster.show("Please select Service Type.", { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }
    if (blank(this.selectedLocation)) {
      this.showHeaderValidation = true;
      this.toaster.show("Please select Service Location.", { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }

    const dealerCode = this.storageService.getDealerCode();
    const userId = this.storageService.getUserId();

    const jobCardHeader = {
      id: this.isEditMode ? this.editId : 0,
      jobtype: this.selectedJobtype || 0,
      dealerCode: dealerCode,
      invoiceNo: this.invoiceNo,
      chassisno: this.selectedChassis,
      vehiclekms: Number(this.vehicleKms) || 0,
      servicehead: this.selectedServiceHead ? Number(this.selectedServiceHead) : null,
      servicetype: !this.isB2B && this.selectedServiceType ? Number(this.selectedServiceType) : null,
      priority: this.isB2B && this.selectedPriority ? String(this.selectedPriority) : null,   // 02.01.2027 priority NAME (column is nvarchar)
      serviceloc: this.selectedLocation || "",
      couponno: this.couponNo,
      inwardType: this.isB2B ? 'B2B' : this.inwardType,
      jobprefix: this.jobPrefix,
      jobinDate: this.jobInDate || null,
      jobinTime: this.jobInTime || null,
      jobNo: Number(this.jobNo) || 0,
      manualjobNo: Number(this.manualJobNo) || 0,
      estNo: this.estNo || 0,
      estdelDate: this.estDelDate || null,
      estdelTime: this.estDelTime || null,
      jobSource: this.selectedJobSources ? Number(this.selectedJobSources) : null,
      supervisor: this.supervisor,
      technician: this.technician,
      jobestmate: Number(this.jobEstimate),
      airpressureRearTyre: Number(this.airPressureRear) || 0,
      airpressurefrontTyre: Number(this.airPressureFront) || 0,
      observation: this.observation || "",
      supervisorComment: this.supervisorComment || "",
      isPdiSuccess: true,
      createdBy: userId,
      updatedBy: userId
    };

    const jobCardBattery = {
      dealerCode: dealerCode,
      batteryMake: this.batteryMake,
      batterySerialNo: this.batteryNumber,
      batteryOcv: this.batteryOCV,
      batteryCcv: this.batteryCCV,
      batteryDischarge: this.batteryDischarge,
      batteryCapacityAh: this.capacityAH,
      batteryVoltage: this.batteryVoltage,
      motorDrawing: this.motorNo,
      chargerMake: this.chargerMake,
      chargerNo: this.chargerNumber,
      converterNo: this.converterNo,
      controllerNo: this.controllerNo,
      batteryChemical: this.batteryChemestry,
      batteryCapacity: this.batteryCapacity,
      createdBy: userId,
      updatedBy: userId
    };

    const jobCardCustomer = {
      customerLedgerId: Number(this.customerObj.customerLedgerId) > 0
        ? Number(this.customerObj.customerLedgerId)
        : null,
      customerName: this.customerObj.customerName || null,
      customerMobile: this.customerObj.customerMobile || null,
      customerAltMobile: this.customerObj.customerAltMobile || null,
      customerEmail: this.customerObj.customerEmail || null,
      address1: this.customerObj.address1 || null,
      address2: this.customerObj.address2 || null,
      city: this.customerObj.city || null,
      state: this.customerObj.state || null,
      pin: this.customerObj.pin || null,
      modelName: this.modelName || null,
      chassisNo: this.selectedChassis || null,
      registerNo: this.registerNo || null,
      motorNo: this.motorNo || null,
      batteryNo: this.batteryNumber || null,
      // saleDate: this.customerObj.saleDate || null,
      // insuranceExpDate: this.customerObj.insuranceExpDate || null,
      saleDate: this.toDateInputValue(this.customerObj.saleDate) || null,
      insuranceExpDate: this.toDateInputValue(this.customerObj.insuranceExpDate) || null,
      nextServiceDueDate: this.customerObj.nextServiceDueDate || null,
      rsaRenewalDate: this.customerObj.rsaRenewalDate || null,
      remarks: this.customerObj.remarks || null,
      createdBy: userId,
      updatedBy: userId
    };

    const jobCardComplaint = this.complaintList.map(x => ({
      id: x.id || 0,
      dealerCode: dealerCode,
      customerVoice: x.customerVoice,
      complaintCode: x.complaintCode,
      complaint: x.complaint,
      createdBy: userId,
      updatedBy: userId
    }));

    const JobCardpdiChecklist = this.pdiCheckList.map(x => ({
      pdichecklistMasterId: x.id,
      oemModelId: x.oemModelId,
      isStatus: x.isStatus,
      remarks: x.remarks,
      createdBy: userId,
      updatedBy: userId
    }));

    const payload = {
      jobCardHeader,
      jobCardBattery,
      jobCardCustomer,
      jobCardComplaint,
      pdiChecklistChassiWise: JobCardpdiChecklist
    };

    const apiCall = this.isEditMode
      ? this.jobCardService.updateJobCard(payload)
      : this.jobCardService.insertJobCard(payload);

    this.isSaving = true; // NEW: lock out further calls until this request settles
    this.loader.show();
    // 25.11.2026: the photos are uploaded right after the job card is saved (linkUploadedPhotos)
    Promise.resolve(this.pendingPhotos.slice()).then(uploaded => {
    apiCall.subscribe({
      next: (res: any) => {
        const savedId = this.isEditMode ? this.chassiseditData?.jobCardHeader?.id : (res?.id ?? res?.Id);
        this.linkUploadedPhotos(savedId, uploaded);
        this.isSaving = false; // NEW
        this.toastr.show(`${this.isEditMode ? 'Updated' : 'Saved'} Successfully`, { classname: 'bg-success text-white', delay: 5000 });
        this.resetForm();
        this.router.navigate([this.listRoute]);
        this.isEditMode = false;
        this.loader.hide();
      },
      error: (err) => {
        this.isSaving = false; // NEW
        console.error(err);
        this.loader.hide();

        const message =
          err?.error?.message ||
          err?.error ||
          'Something went wrong.';

        this.toastr.show(message, {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
    }).catch(err => {
      this.isSaving = false;
      this.loader.hide();
      this.photoError = err?.message || 'Photos could not be uploaded.';
      this.toastr.show(this.photoError + ' The job card was not saved.', { classname: 'bg-danger text-white', delay: 6000 });
    });
  }

  // ================= 25.11.2026 Photos tab =================
  onPhotosPicked(event: Event) {
    const input = event.target as HTMLInputElement;
    this.photoError = JobcardPhotoService.addFiles(this.pendingPhotos, input.files, this.savedPhotos.length);
    input.value = '';
  }

  removePendingPhoto(i: number) {
    const [p] = this.pendingPhotos.splice(i, 1);
    if (p) JobcardPhotoService.release([p]);
  }

  loadSavedPhotos(jobCardHeaderId: number) {
    this.photoService.getB2CPhotos(jobCardHeaderId).subscribe({
      next: (rows) => (this.savedPhotos = rows || []),
      error: () => (this.savedPhotos = [])
    });
  }

  deleteSavedPhoto(p: JobCardPhotoRow) {
    Swal.fire({ icon: 'question', title: 'Remove photo?', text: p.fileName, showCancelButton: true, confirmButtonText: 'Remove', width: '320px' })
      .then(r => {
        if (!r.isConfirmed) return;
        this.photoService.deleteB2CPhoto(p.id).subscribe({
          next: () => (this.savedPhotos = this.savedPhotos.filter(x => x.id !== p.id)),
          error: (e) => this.toastr.show(e?.error?.message || 'Photo could not be removed.', { classname: 'bg-danger text-white', delay: 5000 })
        });
      });
  }

  /** uploads the picked photos for the saved job card (stored by the API like JobCardScanner) */
  private linkUploadedPhotos(jobCardHeaderId: any, photos: PendingPhoto[]) {
    if (!photos?.length) return;
    const id = Number(jobCardHeaderId);
    if (!id) {
      this.toastr.show('Job card saved, but the photos could not be attached (the API did not return the job card id - rebuild the API).', { classname: 'bg-warning text-dark', delay: 8000 });
      return;
    }
    this.photoService.uploadB2CPhotos(id, photos).subscribe({
      next: () => JobcardPhotoService.release(photos),
      error: (e) => this.toastr.show('Job card saved, but the photos could not be uploaded: ' + (e?.error?.message || 'server error') + ' - edit the job card and add them again.', { classname: 'bg-warning text-dark', delay: 8000 })
    });
  }

  // edit jobcard
  patchEditData(data: any) {

    // ================= HEADER =================
    this.repairBillStatus = data.repairBillStatus;
    this.selectedJobtype = data.jobCardHeader.jobtype;
    this.selectedServiceHead = data.jobCardHeader.servicehead;
    this.selectedServiceType = data.jobCardHeader.servicetype;
    this.selectedPriority = this.priorityNameOf(data.jobCardHeader.priority);   // 02.01.2027 B2B: name (old rows may hold the Id)
    this.selectedJobSources = data.jobCardHeader.jobSource;


    this.selectedChassis = data.jobCardHeader.chassisno;
    this.vehicleKms = data.jobCardHeader.vehiclekms;
    if (data.jobCardHeader?.id) this.loadSavedPhotos(data.jobCardHeader.id);   // 25.11.2026 Photos tab
    this.selectedLocation = data.jobCardHeader.serviceloc;

    this.couponNo = data.jobCardHeader.couponno;
    this.inwardType = this.isB2B ? 'B2B' : (data.jobCardHeader.inwardType || 'B2C');
    this.jobPrefix = data.jobCardHeader.jobprefix;
    this.jobInDate = data.jobCardHeader.jobinDate;
    this.jobInTime = data.jobCardHeader.jobinTime;
    this.jobNo = data.jobCardHeader.jobNo;
    this.manualJobNo = data.jobCardHeader.manualjobNo;
    this.estNo = data.jobCardHeader.estNo;
    this.estDelDate = data.jobCardHeader.estdelDate;
    this.estDelTime = data.jobCardHeader.estdelTime;

    this.supervisor = data.jobCardHeader.supervisor;
    this.technician = data.jobCardHeader.technician;
    this.jobEstimate = data.jobCardHeader.jobestmate;

    this.airPressureRear = data.jobCardHeader.airpressureRearTyre;
    this.airPressureFront = data.jobCardHeader.airpressurefrontTyre;

    this.observation = data.jobCardHeader.observation;
    this.supervisorComment = data.jobCardHeader.supervisorComment;

    // ================= CUSTOMER =================
    this.customerObj = {
      customerLedgerId: data.jobCardCustomer?.customerLedgerId || 0,
      customerName: data.jobCardCustomer?.customerName || '',
      customerMobile: data.jobCardCustomer?.customerMobile || '',
      customerAltMobile: data.jobCardCustomer?.customerAltMobile || '',
      customerEmail: data.jobCardCustomer?.customerEmail
        || data.jobCardCustomer?.email
        || data.jobCardCustomer?.Email
        || data.customerEmail
        || data.CustomerEmail
        || '',
        address1: data.jobCardCustomer?.address1 || '',
        address2: data.jobCardCustomer?.address2 || '',
        city: data.jobCardCustomer?.city || '',
        state: data.jobCardCustomer?.state || '',
        pin: data.jobCardCustomer?.pin || '',
      modelName: data.jobCardCustomer?.modelName || '',
      chassisNo: data.jobCardCustomer?.chassisNo || '',
      registerNo: data.jobCardCustomer?.registerNo || '',
      motorNo: data.jobCardCustomer?.motorNo || '',
      batteryNo: data.jobCardCustomer?.batteryNo || '',
      // saleDate: data.jobCardCustomer?.saleDate || '',
      // insuranceExpDate: data.jobCardCustomer?.insuranceExpDate || '',
      // nextServiceDueDate: data.jobCardCustomer?.nextserviceDueDate || '',
      saleDate: this.toDisplayDateDDMMYYYY(data.jobCardCustomer?.saleDate),
      insuranceExpDate: this.toDisplayDateDDMMYYYY(data.jobCardCustomer?.insuranceExpDate),
      nextServiceDueDate: this.toDisplayDateDDMMYYYY(data.jobCardCustomer?.nextserviceDueDate),
      // rsaRenewalDate: data.jobCardCustomer?.rsarenewalDate || '',
      rsaRenewalDate: this.toDisplayDateDDMMYYYY(data.jobCardCustomer?.rsarenewalDate),
      remarks: data.jobCardCustomer?.remarks || ''
    };

    this.modelName  = data.jobCardCustomer?.modelName || '';
    this.oemModelId = Number(data.jobCardCustomer?.oemModelId) || 0;
    this.registerNo = data.jobCardCustomer?.registerNo || '';
    this.motorNo    = data.jobCardCustomer?.motorNo || '';

      // type="date" input la yyyy-MM-dd lagto
      this.customerObj.nextServiceDueDate = this.toDateInputValue(data.jobCardCustomer?.nextserviceDueDate);
      this.customerObj.rsaRenewalDate     = this.toDateInputValue(data.jobCardCustomer?.rsarenewalDate);
      this.customerObj.insuranceExpDate = this.toDateInputValue(data.jobCardCustomer?.insuranceExpDate);
    if (this.selectedChassis) this.loadServiceHistory(this.selectedChassis);
    // ================= BATTERY =================
    this.batteryMake = data.jobCardBattery?.batteryMake;
    this.batteryNumber = data.jobCardBattery?.batterySerialNo;
    this.batteryOCV = data.jobCardBattery?.batteryOcv;
    this.batteryCCV = data.jobCardBattery?.batteryCcv;
    this.batteryDischarge = data.jobCardBattery?.batteryDischarge;
    this.capacityAH = data.jobCardBattery?.batteryCapacityAh;
    this.batteryVoltage = data.jobCardBattery?.batteryVoltage;

    this.chargerMake = data.jobCardBattery?.chargerMake;
    this.chargerNumber = data.jobCardBattery?.chargerNo;
    this.converterNo = data.jobCardBattery?.converterNo;
    this.controllerNo = data.jobCardBattery?.controllerNo;

    this.batteryChemestry = data.jobCardBattery?.batteryChemical;
    this.batteryCapacity = data.jobCardBattery?.batteryCapacity;

    // ================= COMPLAINT =================
    this.complaintList = data.jobCardComplaint || [];

    // ================= PDI =================
    if (data.pdiChecklistChassiWise && data.pdiChecklistChassiWise !== null) {
      this.pdiCheckList = data.pdiChecklistChassiWise.map((x: any) => ({
        id: x.pdichecklistMasterId,
        isStatus: x.isStatus,
        remarks: x.remarks
      }));
    }


    this.isPdiSaved = true; // important
    this.isEditMode = true;
    this.editId = data.jobCardHeader.id;
    this.fillEditModeDetails();

    // setTimeout(() => {
    //   this.onChassisChange();
    // }, 300);
  }

validateWarranty(): boolean {

    if (this.vehicleKms !== null && this.vehicleKms !== undefined && String(this.vehicleKms).trim() !== '' &&
      Number(this.vehiclePrevkms) > 0 && Number(this.vehicleKms) < Number(this.vehiclePrevkms)) {

      this.kmsError = `Odometer cannot be less than the last job card km (${this.vehiclePrevkms} km).`;
    } else {
      this.kmsError = '';
    }

    if (!this.selectedJobtype || !this.vehicleKms || !this.odoReading) {
      return true; // skip validation (no error)
    }

    const isInWarranty = this.selectedJobtype == 3;

    if (isInWarranty && Number(this.vehicleKms) > Number(this.odoReading)) {

      Swal.fire({
        icon: 'warning',
        title: 'Invalid Selection',
        text: 'Vehicle KMS exceeds warranty limit. Please select Post Warranty jobType.',
        width: '350px'
      });

      this.selectedJobtype = '';

      return false;
    }

    return true;
  }
  resetForm() {
    // HEADER
    this.selectedJobtype = null;
    this.selectedJobSources = null;
    this.selectedServiceHead = null;
    this.selectedServiceType = null;
    this.selectedPriority = '';
    this.selectedLocation = '';
    this.selectedChassis = '';

    this.invoiceNo = '';
    this.couponNo = '';
    this.inwardType = this.jobCategory;
    this.vehicleKms = 0;
    this.jobPrefix = '';
    this.jobInDate = '';
    this.jobInTime = '';
    this.jobNo = 0;
    this.manualJobNo = 0;
    this.estNo = '';
    this.estDelDate = '';
    this.estDelTime = '';
    this.supervisor = '';
    this.technician = '';
    this.jobEstimate = 0;
    this.airPressureRear = 0;
    this.airPressureFront = 0;
    this.observation = '';
    this.supervisorComment = '';

    // BATTERY
    this.batteryNumber = '';
    this.batteryCapacity = '';
    this.batteryChemestry = '';
    this.batteryMake = '';
    this.chargerNumber = '';
    this.controllerNo = '';
    this.converterNo = '';
    this.motorNo = '';
    this.chargerMake = '';
    this.batteryVoltage = '';
    this.capacityAH = '';
    this.batteryDischarge = '';
    this.batteryCCV = '';
    this.batteryOCV = '';

    // CUSTOMER
    this.customerPick = null;   // 29.12.2026
    this.customerObj = {
      customerLedgerId: 0,
      customerName: '',
      customerMobile: '',
      customerAltMobile: '',
      customerEmail: '',
      address1: '',
      address2: '',
      city: '',
      state: '',
      pin: '',
      modelName: '',
      chassisNo: '',
      registerNo: '',
      motorNo: '',
      batteryNo: '',
      saleDate: "",
      insuranceExpDate: "",
      nextServiceDueDate: "",
      rsaRenewalDate: "",
      remarks: ''
    };

    // EBW
    this.hasEbw = false;
    this.ebwSchemeName = '';
    this.ebwExpiryDate = '';
    this.ebwInvoiceId = null;
    this.ebwBillNo = null;

    // COMPLAINT
    this.complaintList = [];
    this.selectedComplaintGroupId = null;
    this.filteredComplaints = [];
    this.showComplaintDropdown = false;
    this.complaintObj = {
      customerVoice: '',
      complaintCode: '',
      complaint: '',
      complaintId: 0
    };

    // PDI
    this.isPdiSaved = false;

    // IMPORTANT: reload PDI checklist (not empty)
    this.loadPdiData(0);
  }
  goToFFIR() {

    if (!this.isEditMode || !this.editId) {
      Swal.fire({
        icon: 'warning',
        text: 'Please save job card first before opening FFIR',
        width: '300px'
      });
      return;
    }

    this.router.navigate(['/ffir', this.editId]);
  }

  getCurrentTime(): string {
    const now = new Date();

    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');

    return `${hours}:${minutes}`;
  }

  // 29.12.2026 Job Prefix = Prefix Master code (e.g. JC/288/26-27) + separator + Job No.
  private prefixBase = '';
  private prefixSep = '/';

  private setPrefixBase(code: string): void {
    const s = String(code ?? '').trim();
    // last sign that is not a letter / digit separates the running number: "JC/288/26-27/1" -> "JC/288/26-27" + "/"
    // (format PREFIX/DEALER/YEAR/NUMBER: the number is dropped only when all 4 parts are there, so "26-27" stays whole)
    const m = s.match(/([^A-Za-z0-9])[A-Za-z0-9#]*$/);
    const sep = m ? m[1] : '/';
    const parts = s.split(sep);
    if (parts.length >= 4 && /^[0-9#]*$/.test(parts[parts.length - 1])) {
      this.prefixBase = parts.slice(0, -1).join(sep);
      this.prefixSep = sep;
    } else {
      this.prefixBase = s;
      this.prefixSep = s.includes('/') ? '/' : sep;
    }
    this.applyJobPrefix();
    if (!this.isEditMode && this.jobPrefix) this.getJobNo();   // 02.01.2027 Job No. of THIS prefix
  }

  /**
   * new job card only: an opened (saved) job card keeps its own prefix.
   * 30.12.2026 Job Prefix holds the prefix ONLY, with its separator ("JC/288/26-27/"); Job No. is a field of its own.
   * Every screen shows the job card number as Job Prefix + Job No. ("JC/288/26-27/" + 4 = "JC/288/26-27/4") - saving
   * the number inside the prefix too made it "JC/288/26-27/44" there (Warranty Claim, Repair Bill, reports ...).
   */
  private applyJobPrefix(): void {
    if (this.isEditMode || !this.prefixBase) return;
    this.jobPrefix = `${this.prefixBase}${this.prefixSep}`;
  }
  /** job card number as every other screen shows it */
  get jobCardNumber(): string { return `${this.jobPrefix || ''}${Number(this.jobNo) > 0 ? this.jobNo : ''}`; }

  getJobNo() {
    this.loader.show();
    // 02.01.2027 Job No. runs per Job Prefix (new dealer / new prefix starts at 1)
    const askedPrefix = this.isEditMode ? null : (this.jobPrefix || null);
    this.jobCardService.getJobNo(this.dealerCode, askedPrefix).subscribe({
      next: (res) => {
        this.loader.hide();
        // an answer for an older / no prefix must not overwrite the number of the current prefix
        if (!this.isEditMode && (this.jobPrefix || null) !== askedPrefix) return;
        this.jobNo = res;
        this.applyJobPrefix();   // 29.12.2026
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show("Something went wrong", { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  // Estimate already resolved model/battery/motor for this chassis via
  // /VehicleInfo when the user searched it there. If the chassis isn't part
  // of this dealer's inspected-lot list (so onChassisChange() has nothing to
  // match against), repeat that same lookup here rather than leaving those
  // fields blank.
  private applyEstimateVehicleFallback(): void {
    const est = this.fromEstimateData;
    if (!est?.chassisNo) return;

    this.selectedChassis = est.chassisNo;
    this.couponNo = est.chassisNo.slice(-13);
    this.registerNo = est.registerNo || '';
    this.oemModelId = Number(est.oemModelId) || this.oemModelId;
    this.applyEstimateCustomerDetails(est.chassisNo);

    this.loadServiceHistory(est.chassisNo);

    this.http.get<any>(`${environment.apiUrl}/VehicleInfo`, {
      params: { chassisNo: est.chassisNo, regNo: est.chassisNo }
    }).subscribe({
      next: (res) => {
        const vd = res?.vehicleDetails;
        if (!vd) return;
        const vehicleModelId = Number(vd.oemModelId) || this.oemModelId;
        this.oemModelId = vehicleModelId;

        this.modelName = vd.modelName
          ? vd.modelName + (vd.colorName ? ` (${vd.colorName})` : '')
          : this.modelName;
        this.loadServiceHistory(est.chassisNo);
        this.registerNo = vd.regNo || this.registerNo;

        this.batteryNumber = vd.batteries?.[0]?.batteryNo || this.batteryNumber;
        this.motorNo = vd.motors?.[0]?.componentNo || this.motorNo;
        this.chargerNumber = vd.chargers?.[0]?.componentNo || this.chargerNumber;
      },
      error: () => {
        // Best-effort only — same pattern Estimate's own loadVehicleReferenceData uses.
      }
    });
  }

  private applyEstimateCustomerDetails(chassisNo: string): void {
    const estimate = this.fromEstimateData;
    const normalizeChassis = (value: unknown): string =>
      String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (
      !estimate?.chassisNo ||
      normalizeChassis(chassisNo) !== normalizeChassis(estimate.chassisNo)
    ) {
      return;
    }

    const customerName = String(estimate.customerName ?? '').trim();
    const customerMobile = String(estimate.customerMobile ?? '').trim();
    if (customerName) this.customerObj.customerName = customerName;
    if (customerMobile) this.customerObj.customerMobile = customerMobile;
    // 01.01.2027 the rest of the estimate's customer / insurance details
    const put = (key: string, value: unknown) => {
      const v = String(value ?? '').trim();
      if (v) (this.customerObj as any)[key] = v;
    };
    put('customerEmail', estimate.customerEmail);
    if (String(estimate.customerAddress ?? '').trim()) {
      this.customerObj.address1 = String(estimate.customerAddress).trim();
      this.customerObj.address2 = '';
    }
    put('city', estimate.customerCity);
    put('state', estimate.customerState);
    put('pin', estimate.customerPin);
    if (estimate.insuranceExpDate && !this.customerObj.insuranceExpDate) {
      this.customerObj.insuranceExpDate = this.toDisplayDateDDMMYYYY(estimate.insuranceExpDate);
    }
  }

  private applyEstimateVehicleDetails(): void {
    const estimate = this.fromEstimateData;
    if (!estimate) return;

    this.selectedChassis = estimate.chassisNo || this.selectedChassis;
    this.registerNo = estimate.registerNo || this.registerNo;
    this.modelName = estimate.modelName
      ? estimate.modelName + (estimate.colorName ? ` (${estimate.colorName})` : '')
      : this.modelName;
    this.batteryNumber = estimate.batteryNo || this.batteryNumber;
    this.motorNo = estimate.motorNo || this.motorNo;
    this.chargerNumber = estimate.chargerNo || this.chargerNumber;
    this.controllerNo = estimate.controllerNo || this.controllerNo;   // 01.01.2027
    this.converterNo = estimate.converterNo || this.converterNo;
    this.applyEstimateCustomerDetails(estimate.chassisNo);
    this.loadServiceHistory(this.selectedChassis);
  }

  // =====================================================================================
  // Job card: find the vehicle by Chassis No / Reg No (18.11.2026, live scan + dealer scope 21.11.2026)
  // Sources: the dealer's own chassis list, DMS sales of all dealers (api/chassis/global) and the imported service
  // history (JobCardServiceHistory) - "My dealer" (default) or "All dealers".
  // Scan: the webcam reads by itself (no capture button); only the part of the picture inside the guide box is read
  // (other numbers in view are ignored) and a number is accepted when it is the best reading in 2 of the last 3 frames.
  // A confident number is looked up AT ONCE and the job card filled; otherwise the list is shown to pick from.
  // Fill order: DMS data first (onChassisChange / applyGlobalChassisResult - unchanged), then service history fills
  // only the fields that are still empty.
  // =====================================================================================
  openServiceHistorySearch(content: any, scan = false) {
    this.shResetSearch();
    this.shScanMode = scan;
    this.shFound = '';
    this.shAllDealers = !!this.isSuperAdmin;   // "My dealer" by default; SuperAdmin has no dealer
    this.shSearchTerm = scan ? '' : (this.selectedChassis || '');
    this.shModalRef = this.modalService.open(content, { size: 'xl', centered: true, backdrop: 'static', scrollable: true });
    const cleanup = () => { this.stopCamera(); this.shModalRef = null; };
    this.shModalRef.result.then(cleanup, cleanup);
    if (this.shSearchTerm.replace(/[^A-Za-z0-9]/g, '').length >= 3) this.onShInput();
    // 24.11.2026 OCR disabled: the scan mode no longer starts the camera / OCR engine.
    // if (scan) {
    //   this.vehicleOcr.warmUp();
    //   // the modal is in the DOM on the next tick
    //   setTimeout(() => {
    //     const video = document.getElementById('sh-video') as HTMLVideoElement | null;
    //     if (video) this.startCamera(video);
    //   }, 50);
    // }
  }

  closeServiceHistorySearch() {
    this.stopCamera();
    this.shModalRef?.dismiss();
    this.shModalRef = null;
  }

  get shScope(): ShScope { return this.shAllDealers ? 'all' : 'dealer'; }

  setShScope(all: boolean) {
    if (this.isSuperAdmin && !all) return;
    this.shAllDealers = all;
    this.shCard = null;
    if ((this.shSearchTerm || '').replace(/[^A-Za-z0-9]/g, '').length >= 3) this.onShInput();
  }

  private shResetSearch() {
    clearTimeout(this.shTimer);
    this.shSuggestions = [];
    this.shCard = null;
    this.shNotFound = false;
    this.shError = '';
    this.shOcrError = '';
    this.shOcrText = '';
    this.shOcrCandidates = [];
    if (this.shPreviewUrl) { URL.revokeObjectURL(this.shPreviewUrl); this.shPreviewUrl = null; }
  }

  onShInput() {
    this.shCard = null;
    this.shNotFound = false;
    this.shError = '';
    clearTimeout(this.shTimer);
    const term = (this.shSearchTerm || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (term.length < 3) { this.shSuggestions = []; return; }
    this.shTimer = setTimeout(() => {
      this.shSuggestLoading = true;
      this.shLookup.suggest(term, this.shScope).subscribe({
        next: (res) => {
          this.shSuggestions = res || [];
          this.shSuggestLoading = false;
          this.shNotFound = this.shSuggestions.length === 0;
        },
        error: (err) => {
          this.shSuggestions = [];
          this.shSuggestLoading = false;
          this.shError = this.shHttpMessage(err);
        }
      });
    }, 300);
  }

  /** Enter in the search box: one suggestion → take it; otherwise look the typed number up directly. */
  onShEnter() {
    if (this.shSuggestions.length === 1) { this.pickShSuggestion(this.shSuggestions[0]); return; }
    const v = (this.shSearchTerm || '').trim();
    if (v.length >= 3) this.lookupScanned(v);
  }

  pickShSuggestion(s: ShSuggestion) {
    this.shSearchTerm = s.value;
    this.shSuggestions = [];
    this.loadShVehicle(s.value);
  }

  /** One vehicle → filled at once; several → shown to choose. */
  private loadShVehicle(value: string) {
    clearTimeout(this.shTimer);
    this.shLoading = true;
    this.shCard = null;
    this.shNotFound = false;
    this.shError = '';
    this.shLookup.vehicle(value, this.shScope).subscribe({
      next: (card) => {
        this.shLoading = false;
        const usable = (card?.vehicles || []).filter(v => !!v.chassisNo);
        if (usable.length === 1) { this.useServiceHistoryVehicle(usable[0]); return; }
        this.shCard = card;
        this.shNotFound = !card?.vehicles?.length;
      },
      error: (err) => {
        this.shLoading = false;
        this.shError = this.shHttpMessage(err);
      }
    });
  }

  /**
   * A scanned (or typed + Enter) number, looked up AT ONCE:
   *   1. the dealer's own chassis list (chassis or reg no.)  → onChassisChange()
   *   2. service history of this dealer (exact match)         → DMS data first, history fills the rest
   *   3. service history of all dealers                       → same
   *   4. DMS sale of any dealer (api/chassis/global)          → applyGlobalChassisResult()
   * Not found exactly → the list (all dealers) is shown with the number, to pick a close match or correct it.
   */
  async lookupScanned(raw: string) {
    const v = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length < 3) return;
    const norm = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    this.shSearchTerm = v;
    this.shLoading = true;
    try {
      const local = this.chassisList.find(x => norm(x.chassisNumber) === v || norm(x.registerNo) === v);
      if (local) {
        this.closeServiceHistorySearch();
        this.selectChassis(local);
        this.shDetailsSource = 'Your dealership – DMS';
        this.shDetailsChassis = this.selectedChassis;
        const hv = await this.exactHistory(v, 'dealer');
        if (hv) this.fillFromServiceHistory(hv);
        return;
      }
      const scopes: ShScope[] = this.isSuperAdmin ? ['all'] : ['dealer', 'all'];
      for (const scope of scopes) {
        const hv = await this.exactHistory(v, scope);
        if (hv) { this.useServiceHistoryVehicle(hv); return; }
      }
      const sale: any = await firstValueFrom(this.chassisSearchService.getGlobalChassisDetails(v)).catch(() => null);
      if (sale) {
        this.closeServiceHistorySearch();
        this.globalSaleData = sale;
        this.globalChassisSearchTerm = v;
        this.applyGlobalChassisResult();
        this.shDetailsSource = 'DMS – all dealers';
        this.shDetailsChassis = this.selectedChassis;
        return;
      }
      // not found exactly: show the list from every dealer with the number
      this.shFound = '';
      this.shAllDealers = true;
      this.onShInput();
      this.shOcrError = `"${v}" was not found exactly - pick the vehicle below or correct the number.`;
    } finally {
      this.shLoading = false;
    }
  }

  /** The one service-history vehicle whose chassis or reg no. is exactly v (null when none or several). */
  private async exactHistory(v: string, scope: ShScope): Promise<ShVehicle | null> {
    const norm = (x: any) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const hits = await firstValueFrom(this.shLookup.suggest(v, scope)).catch(() => [] as ShSuggestion[]);
    const hit = (hits || []).find(h => norm(h.value) === v);
    if (!hit) return null;
    const card = await firstValueFrom(this.shLookup.vehicle(hit.value, scope)).catch(() => null);
    const usable = (card?.vehicles || []).filter(x => !!x.chassisNo);
    return usable.length === 1 ? usable[0] : null;
  }

  /** "Use this vehicle": fill the job card (DMS data first, then service history for empty fields). */
  useServiceHistoryVehicle(v: ShVehicle) {
    const chassis = (v?.chassisNo || '').trim();
    if (!chassis) {
      this.toaster.show('This service history record has no Chassis No, so it cannot be used for a job card.', { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }
    this.closeServiceHistorySearch();
    this.markChassisPicked(chassis);
    this.selectedChassis = chassis;
    this.filteredChassisList = [];

    const local = this.chassisList.find(x => x.chassisNumber == chassis);
    if (local) {
      this.onChassisChange();
      this.shDetailsSource = 'Your dealership – DMS';
      this.fillFromServiceHistory(v);
      return;
    }

    this.loader.show();
    this.chassisSearchService.getGlobalChassisDetails(chassis).subscribe({
      next: (res: any) => {
        this.loader.hide();
        if (res) {
          this.globalSaleData = res;
          this.globalChassisSearchTerm = chassis;
          this.applyGlobalChassisResult();
          this.shDetailsSource = 'DMS – all dealers';
        } else {
          this.applyHistoryOnlyVehicle(chassis);
          this.shDetailsSource = 'Service history only (not sold in DMS)';
        }
        this.fillFromServiceHistory(v);
      },
      error: () => {
        // no DMS sale record for this chassis (e.g. sold before DMS) → service history only
        this.loader.hide();
        this.applyHistoryOnlyVehicle(chassis);
        this.shDetailsSource = 'Service history only (not sold in DMS)';
        this.fillFromServiceHistory(v);
      }
    });
  }

  /** Vehicle not in DMS: clear what a previously selected vehicle left in the form, keep the usual lookups. */
  private applyHistoryOnlyVehicle(chassis: string) {
    this.invoiceNo = '';
    this.couponNo = chassis.slice(-13);
    this.inwardType = this.jobCategory;
    this.vehiclePrevkms = 0;
    this.customerObj.customerLedgerId = 0;
    this.customerObj.customerName = '';
    this.customerObj.customerMobile = '';
    this.customerObj.customerAltMobile = '';
    this.customerObj.saleDate = '';
    this.customerObj.nextServiceDueDate = '';
    this.customerObj.insuranceExpDate = '';
    this.modelName = '';
    this.registerNo = '';
    this.batteryCapacity = '';
    this.batteryMake = '';
    this.batteryChemestry = '';
    this.batteryNumber = '';
    this.motorNo = '';
    this.controllerNo = '';
    this.converterNo = '';
    this.chargerNumber = '';
    this.odoReading = 0;
    this.duration = 0;
    this.durationType = '';
    this.expireWarrentyDate = '';
    this.oemModelId = 0;
    this.loadServiceHistory(chassis);
    this.loadEbwInfo(chassis);
  }
  sortedJobs(v: any): Record<string, any>[] {
    return [...(v?.jobs || [])].sort((a, b) =>
      new Date(b?.['JobDate'] || 0).getTime() - new Date(a?.['JobDate'] || 0).getTime());
  }

  /** Latest job whose PartyName is a real customer (not the dealer's own CompName, e.g. the PDI entry). */
  latestCustomerJob(v: any): Record<string, any> | null {
    const jobs = this.sortedJobs(v);
    const n = (x: any) => String(x || '').trim().toLowerCase();
    return jobs.find(j => n(j['PartyName']) !== '' && n(j['PartyName']) !== n(j['CompName']))
        ?? jobs.find(j => n(j['PartyName']) !== '')
        ?? null;
  }

  // /** Fills only empty fields from the vehicle's service history (latest job with a value). */
  // private fillFromServiceHistory(v: ShVehicle) {
  //   const jobs = v?.jobs || [];
  //   const pick = (key: string): string => {
  //     for (const j of jobs) {
  //       const x = j?.[key];
  //       if (x !== null && x !== undefined && String(x).trim() !== '') return String(x).trim();
  //     }
  //     return '';
  //   };
  //   const filled: string[] = [];
  //   const take = (current: any, value: string, label: string) => {
  //     if (current || !value) return current;
  //     filled.push(label);
  //     return value;
  //   };
  //   this.registerNo = take(this.registerNo, v.regNo || '', 'Reg No');
  //   this.modelName = take(this.modelName, v.model || pick('Model'), 'Model');
  //   this.customerObj.customerName = take(this.customerObj.customerName, pick('PartyName'), 'Customer');
  //   this.customerObj.customerMobile = take(this.customerObj.customerMobile, pick('MobileNumber'), 'Mobile');
  //   this.customerObj.saleDate = take(this.customerObj.saleDate, v.saleDate ? String(v.saleDate).split('T')[0] : '', 'Sale Date');
  //   this.batteryNumber = take(this.batteryNumber, pick('BatterySerialNo1'), 'Battery No');

  //   this.shPastJobs = jobs;
  //   this.shPastJobsChassis = this.selectedChassis;
  //   this.shDetailsChassis = this.selectedChassis;
  //   const kms = jobs.length ? Number(jobs[0]?.['KMS']) : NaN;
  //   this.shLastKms = isNaN(kms) ? null : kms;

  //   const msg = jobs.length
  //     ? `Service history: ${jobs.length} past job(s) found.` + (filled.length ? ` Filled: ${filled.join(', ')}.` : '') + ' Please verify before saving.'
  //     : 'Vehicle selected. No past jobs in service history.';
  //   this.toaster.show(msg, { classname: 'bg-success text-white', delay: 5000 });
  // }

  
  

 
  get showShPastJobs(): boolean {
    return this.shPastJobs.length > 0 && !!this.selectedChassis && this.shPastJobsChassis === this.selectedChassis;
  }

  /** "Vehicle details fetched" card: shown while the vehicle that was scanned / searched is the selected one. */
  get showShDetails(): boolean {
    return !!this.selectedChassis && this.shDetailsChassis === this.selectedChassis;
  }

  // ---------------- live webcam scan ----------------
  // 24.11.2026 OCR disabled (startCamera) - kept commented for reference.
//   async startCamera(video: HTMLVideoElement) {
//     this.shOcrError = '';
//     if (!navigator?.mediaDevices?.getUserMedia) {
//       this.shOcrError = 'Camera is not available in this browser. Use "Upload / take photo" instead.';
//       return;
//     }
//     try {
//       this.stopCamera();
//       this.shStream = await navigator.mediaDevices.getUserMedia({
//         video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
//         audio: false
//       });
//       video.srcObject = this.shStream;
//       await video.play();
//       this.shCameraOn = true;
//       this.shScanMode = true;
//       this.runLiveLoop(video);
//     } catch (e) {
//       console.error(e);
//       this.stopCamera();
//       this.shOcrError = 'Camera permission denied or no camera found (camera needs HTTPS). Use "Upload / take photo" instead.';
//     }
//   }

  stopCamera() {
    this.shLoopId++;
    this.shStream?.getTracks().forEach(t => t.stop());
    this.shStream = null;
    this.shCameraOn = false;
    this.shLiveGuess = '';
  }

  // 24.11.2026 OCR disabled (live camera loop) - kept commented for reference.
//   /** Reads the guide-box part of the video about every 0.7 s until one number is read in 2 of the last 3 frames. */
//   private async runLiveLoop(video: HTMLVideoElement) {
//     const loopId = ++this.shLoopId;
//     const tracker = new VoteTracker(2, 3);
//     const started = Date.now();
//     this.shLiveHint = false;
//     while (loopId === this.shLoopId && this.shCameraOn) {
//       try {
//         const guide = document.getElementById('sh-guide');
//         const vr = video.getBoundingClientRect();
//         const gr = guide?.getBoundingClientRect();
//         const box = gr ? { left: gr.left - vr.left, top: gr.top - vr.top, width: gr.width, height: gr.height }
//                        : { left: 0, top: 0, width: video.clientWidth, height: video.clientHeight };
//         const canvas = this.vehicleOcr.cropVideo(video, box);
//         if (canvas) {
//           this.shOcrBusy = true;
//           const text = await this.vehicleOcr.recognizeCanvas(canvas);
//           if (loopId !== this.shLoopId) return;
//           const found = extractCandidates(text);
//           this.shLiveGuess = found[0]?.value || '';
//           const accepted = tracker.push(found);
//           if (accepted) {
//             this.shOcrBusy = false;
//             this.stopCamera();
//             if (isConfident(accepted)) {
//               // detected and read automatically → look it up and fill the job card
//               this.shFound = accepted.value;
//               await new Promise(r => setTimeout(r, 600));
//               await this.lookupScanned(accepted.value);
//             } else {
//               this.shOcrCandidates = found;
//               this.shSearchTerm = accepted.value;
//               this.shOcrError = 'Please check the number read, then press Search.';
//               this.onShInput();
//             }
//             return;
//           }
//         }
//       } catch (e) {
//         console.error(e);
//         this.shOcrError = 'OCR could not run (engine download blocked or offline). Type the number instead.';
//         this.stopCamera();
//         return;
//       } finally {
//         this.shOcrBusy = false;
//       }
//       if (Date.now() - started > 8000) this.shLiveHint = true;
//       if (Date.now() - started > 40000) {
//         this.stopCamera();
//         this.shOcrError = 'No chassis or registration number could be read. Scan again - closer, in good light - or type it.';
//         return;
//       }
//       await new Promise(r => setTimeout(r, 700));
//     }
//   }

  // 24.11.2026 OCR disabled (photo upload / runOcr / matchOcrCandidates) - kept commented for reference.
//   // ---------------- photo (upload / phone camera app) ----------------
//   onShPhoto(event: Event) {
//     const input = event.target as HTMLInputElement;
//     const file = input.files?.[0];
//     input.value = '';
//     if (!file) return;
//     if (!file.type.startsWith('image/')) {
//       this.shOcrError = 'Please choose an image (photo of the number plate, chassis sticker or RC).';
//       return;
//     }
//     this.runOcr(file);
//   }

//   private async runOcr(image: Blob) {
//     this.stopCamera();
//     this.shResetSearch();
//     this.shOcrBusy = true;
//     this.shPreviewUrl = URL.createObjectURL(image);
//     try {
//       const text = await this.vehicleOcr.recognize(image);
//       this.shOcrText = (text || '').trim();
//       this.shOcrCandidates = extractCandidates(text);
//       if (!this.shOcrCandidates.length) {
//         this.shOcrError = 'No Chassis No / Reg No could be read. Retake the photo closer and straight, in good light, or type the number.';
//         return;
//       }
//       const best = this.shOcrCandidates[0];
//       if (isConfident(best)) { await this.lookupScanned(best.value); return; }
//       await this.matchOcrCandidates();
//     } catch (e) {
//       console.error(e);
//       this.shOcrError = 'OCR could not run (engine download blocked or offline). Type the number instead.';
//     } finally {
//       this.shOcrBusy = false;
//     }
//   }

//   /**
//    * An unsure photo read can have a wrong character, so each read is matched against the service history by prefix
//    * (full read, then first 10 / 7 characters) and ranked by how many characters differ.
//    */
//   private async matchOcrCandidates() {
//     const best = new Map<string, ShSuggestion & { ocrDistance?: number }>();
//     for (const c of this.shOcrCandidates.slice(0, 3)) {
//       const lens = [...new Set([c.value.length, 10, 7])].filter(l => l >= 5 && l <= c.value.length);
//       const allowed = Math.max(1, Math.floor(c.value.length * 0.2));
//       for (const len of lens) {
//         let res: ShSuggestion[] = [];
//         try { res = await firstValueFrom(this.shLookup.suggest(c.value.slice(0, len), 'all')); } catch { res = []; }
//         let hit = false;
//         for (const s of res || []) {
//           const d = editDistance((s.value || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), c.value);
//           if (d > allowed) continue;
//           hit = true;
//           const prev = best.get(s.value);
//           if (!prev || (prev.ocrDistance ?? 99) > d) best.set(s.value, { ...s, ocrDistance: d });
//         }
//         if (hit) break;
//       }
//     }
//     const list = [...best.values()].sort((a, b) => (a.ocrDistance! - b.ocrDistance!) || (b.jobs - a.jobs));
//     this.shSearchTerm = list[0]?.value || this.shOcrCandidates[0].value;
//     this.shSuggestions = list;
//     if (!list.length) {
//       this.shOcrError = `Read "${this.shOcrCandidates.map(x => x.value).join('", "')}" but no such vehicle is in service history. Correct the number below if it was misread.`;
//     }
//   }

  private shHttpMessage(err: any): string {
    if (err?.status === 0) return 'Server not reachable. Check the network.';
    if (err?.status === 401) return 'Session expired. Please log in again.';
    return err?.error?.message || 'Could not read service history. Please try again.';
  }

  ngOnDestroy(): void {
    clearTimeout(this.shTimer);
    this.stopCamera();
    if (this.shPreviewUrl) URL.revokeObjectURL(this.shPreviewUrl);
    JobcardPhotoService.release(this.pendingPhotos);   // 25.11.2026
    // this.vehicleOcr.dispose();   // 24.11.2026 OCR disabled
  }
  onCancelClick() {
    this.router.navigate([this.listRoute]);
  }


  private extractPartyDetailsFromHistory(hv: any): { partyName: string; partyMobile: string } {
    if (!hv) {
      return { partyName: '', partyMobile: '' };
    }

    const jobs: any[] = Array.isArray(hv.jobs) ? hv.jobs : [];
    const norm = (s: any) => String(s || '').trim().toLowerCase();

    const sortedJobs = [...jobs].sort((a, b) => {
      const da = new Date(a?.['JobCardDate'] || a?.['JobDate'] || a?.['CreatedDate'] || 0).getTime();
      const db = new Date(b?.['JobCardDate'] || b?.['JobDate'] || b?.['CreatedDate'] || 0).getTime();
      return db - da;
    });

    const dealerNames = new Set(
      sortedJobs.map(j => norm(j?.['CompName'] || j?.['DealerName']))
    );

    const partyJob =
      sortedJobs.find(j => {
        const p = norm(j?.['PartyName']);
        return p !== '' && !dealerNames.has(p);
      }) ||
      (typeof this.latestCustomerJob === 'function' ? this.latestCustomerJob(hv) : null);

    const rawPartyName = String(
      partyJob?.['PartyName'] || hv?.['PartyName'] || hv?.['CustomerName'] || ''
    ).trim();

    const partyName = dealerNames.has(norm(rawPartyName)) ? '' : rawPartyName;

    const partyMobile = String(
      partyJob?.['PartyMobile'] ||
      partyJob?.['MobileNumber'] ||
      partyJob?.['CustomerMobile'] ||
      partyJob?.['MobileNo'] ||
      hv?.['CustomerMobile'] ||
      ''
    ).trim();

    return { partyName, partyMobile };
  }

  private async resolveAndApplyCustomerName(
    chassisNo: string,
    fallbackName: string = '',
    fallbackMobile: string = ''
  ): Promise<void> {
    const cleanKey = (chassisNo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanKey) {
      this.customerObj.customerName = fallbackName;
      if (fallbackMobile) {
        this.customerObj.customerMobile = fallbackMobile;
      }
      return;
    }

    try {
      const hv: any = await this.exactHistory(cleanKey, 'all');
      const { partyName, partyMobile } = this.extractPartyDetailsFromHistory(hv);

      if (partyName) {
        this.customerObj.customerLedgerId = 0;
        this.customerObj.customerName = partyName;
        if (partyMobile) {
          this.customerObj.customerMobile = partyMobile;
        }
        return;
      }
    } catch (err) {
      console.warn('resolveAndApplyCustomerName failed:', err);
    }

    if (fallbackName) {
      this.customerObj.customerName = fallbackName;
    }
    if (fallbackMobile && !this.customerObj.customerMobile) {
      this.customerObj.customerMobile = fallbackMobile;
    }
  }


  private normalizeName(val: any): string {
  return String(val ?? '').trim().toLowerCase();
}

private isDealerName(name: string, extraNames: Set<string> = new Set()): boolean {
  const n = this.normalizeName(name);
  if (!n) return true;

  const knownDealerNames = new Set<string>([
    ...extraNames,
    this.normalizeName(this.dealerCode),
    this.normalizeName(this.storageService.getDealerCode()),
    this.normalizeName((this.storageService as any).getDealerName?.())
  ]);

  return knownDealerNames.has(n);
}

private setCustomerNameSafely(name: string, mobile?: string, force = false): void {
  const cleanName = String(name ?? '').trim();
  const cleanMobile = String(mobile ?? '').trim();

  if (!force && this.lockedCustomerName && this.customerObj.customerName === this.lockedCustomerName) {
    if (cleanMobile && !this.customerObj.customerMobile) {
      this.customerObj.customerMobile = cleanMobile;
    }
    return;
  }

  if (cleanName && !this.isDealerName(cleanName)) {
    this.customerObj.customerName = cleanName;
    this.lockedCustomerName = cleanName;
  } else if (force) {
    this.customerObj.customerName = cleanName;
    this.lockedCustomerName = cleanName || null;
  }

  if (cleanMobile) {
    this.customerObj.customerMobile = cleanMobile;
  }
}

private toDateInputValue(val: any): string {
    if (!val) return '';
    if (val instanceof Date && !isNaN(val.getTime())) {
      return val.toISOString().split('T')[0];
    }
    const str = String(val).trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return str;
    }
    const dmyMatch = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (dmyMatch) {
      return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    }
    const parsed = new Date(str);
    return !isNaN(parsed.getTime()) ? parsed.toISOString().split('T')[0] : '';
  }

  private toDisplayDateDDMMYYYY(val: any): string {
    if (!val) return '';
    if (val instanceof Date && !isNaN(val.getTime())) {
      const dd = String(val.getDate()).padStart(2, '0');
      const mm = String(val.getMonth() + 1).padStart(2, '0');
      const yyyy = val.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    }
    const str = String(val).trim().split('T')[0];
    const dmy = str.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
    if (dmy) {
      return `${dmy[1]}-${dmy[2]}-${dmy[3]}`;
    }
    const ymd = str.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
    if (ymd) {
      return `${ymd[3]}-${ymd[2]}-${ymd[1]}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    }
    return str;
  }
}
