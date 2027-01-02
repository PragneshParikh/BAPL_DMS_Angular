import { SearchSelect } from '../../shared/search-select/search-select';
// src\app\components\warranty-job-card-claim\warranty-job-card-claim.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NgbModal, NgbModalModule } from '@ng-bootstrap/ng-bootstrap';
import { LoaderService } from '../../core/services/loader';
import { StorageService } from '../../core/services/storage';
import { PrefixService } from '../../core/services/prefix';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { LocalPartsService, LocalPartsLocation } from '../../core/services/local-parts.service';
import { JobCardService } from '../../core/services/job-card-service';
import { ToastService } from '../../shared/toaster/toast-service';
import { WarrantyJCClaimService } from '../../core/services/warranty-jcclaim-service';
import { WarrantyOrderService } from '../../core/services/warranty-order-service';
import { DealerService } from '../../core/services/dealer-service';
import { locationAreaMaster } from '../../constant';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { getDefaultDateRange } from '../../shared/date-range';

@Component({
  selector: 'app-warranty-job-card-claim',
  standalone: true,
  imports: [FormsModule, CommonModule, SearchSelect],
  templateUrl: './warranty-job-card-claim.html',
  styleUrl: './warranty-job-card-claim.scss',
})
export class WarrantyJobCardClaim implements OnInit {
  readonly SUBMENU_ID = 74;
  canCreate = true;
  canEdit = true;

  jobCardList: any[] = [];
  WjobClaimprefix: string = '';
  supplierList: any[] = [];
  selectedSupplierId: number | null = null;
  selectedLocationId: string | null = null;
  selectedJob: any = {};
  claimType: string = 'Warranty';
  claimAccount: string = 'Warranty Claim';
  partsGridData: any[] = [];
  labourGridData: any[] = [];
  claimLocationName: string | null = null;
  claimLocationCode: string | null = null;
  claimLocationArea: string | null = null;
  dealerList: any[] = [];
  selectedDealerCode: string | null = null;

  totalPartsQty: number = 0;
  totalPartsRate: number = 0;
  totalPartsIgst: number = 0;
  totalPartsAmount: number = 0;

  totalLabourQty: number = 0;
  totalLabourRate: number = 0;
  totalLabourIgst: number = 0;
  totalLabourAmount: number = 0;
  viewClaimId: number | null = null;
  isViewMode: boolean = false;
  isDealerUser: boolean = false;
  isLocationScopedUser: boolean = false;
  failureDate: string = '';

  jobSearch: any = {
    jobNo: null,
    rBillfromDate: '',
    rBilltoDate: '',
    locationId: '',
    jobType: ''
  };
  claimNo: number = 0;
  fromDate: string;
  toDate: string;
  locationList: { locname: string; loccode: string | null; areaName: string | null }[] = [];
  private allLocations: any[] = [];

  dealerObservation: string;
  rootCauseAnalysis: string;

  constructor(
    private loader: LoaderService,
    private modalService: NgbModal,
    private storageService: StorageService,
    private ledgerService: LedgerMasterService,
    private localPartsService: LocalPartsService,
    private jobcardService: JobCardService,
    private prefixService: PrefixService,
    private toaster: ToastService,
    private warrantyJCClaimService: WarrantyJCClaimService,
    private warrantyOrderService: WarrantyOrderService,
    private dealerService: DealerService,
    private router: Router,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }

  ngOnInit(): void {
    this.menuAccess.refreshMenuRights().subscribe({
      next: () => {
        this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
        this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
      },
      error: (err) => {
        console.error('Failed to refresh menu rights, using cached values.', err);
      }
    });

    const today = new Date();
    const dateRange = getDefaultDateRange();
    this.fromDate = dateRange.fromDate;
    this.toDate = dateRange.toDate;

    //const today = new Date();
    this.failureDate = this.formatDate(today); 

    this.jobSearch.rBillfromDate = dateRange.fromDate;
    this.jobSearch.rBilltoDate = dateRange.toDate;
    
    const viewClaimIdRaw = sessionStorage.getItem('viewWarrantyJCClaimId');
    if (viewClaimIdRaw) {
      sessionStorage.removeItem('viewWarrantyJCClaimId');
      this.isViewMode = true;
      this.viewClaimId = Number(viewClaimIdRaw);
      this.loadClaimForView(this.viewClaimId);
    }

    this.loadDealers();
    this.loadSuplier();
  }

  loadDealers(): void {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[\s_-]/g, '');
    const isAdminRole = role === 'admin' || role === 'superadmin';
    this.isDealerUser = !isAdminRole;
    const currentDealerCode = (this.storageService.getDealerCode() || '').trim();
    this.isLocationScopedUser = this.isDealerUser
      && !!this.storageService.getLoginLocationCode().trim();

    if (this.isDealerUser && !currentDealerCode) {
      this.dealerList = [];
      this.selectedDealerCode = null;
      this.toaster.show('No dealer is assigned to this login.', { classname: 'bg-danger text-white', delay: 3000 });
      return;
    }

    this.loader.show();
    this.dealerService.getDealerDropdown(this.isDealerUser ? currentDealerCode : null).subscribe({
      next: (res: any) => {
        this.loader.hide();
        const dealers = res?.data || [];
        this.dealerList = this.isDealerUser
          ? dealers.filter((dealer: any) =>
              String(dealer.dealerCode ?? dealer.dealercode ?? '').trim().toLowerCase() === currentDealerCode.toLowerCase())
          : dealers;

        if (this.isDealerUser) {
          this.selectedDealerCode = currentDealerCode;
        }

        if (this.isViewMode) {
          return;
        }

        this.applyDefaultDealerSelection();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Failed to load dealer list.', { classname: 'bg-danger text-white', delay: 3000 });
      }
    });
  }

  private applyDefaultDealerSelection(): void {
    this.onDealerChange();
  }

  get loggedInDealerDisplay(): string {
    const match = this.dealerList.find((d: any) => d.dealerCode === this.selectedDealerCode);
    return match ? `${match.dealerName} (${match.dealerCode})` : (this.selectedDealerCode || '');
  }

  onDealerChange(): void {
    if (!this.isViewMode) {
      this.selectedJob = {};
      this.partsGridData = [];
      this.labourGridData = [];
      this.calculatePartsTotal();
      this.calculateLabourTotal();
      this.claimLocationName = null;
      this.claimLocationCode = null;
      this.claimLocationArea = null; 
      this.locationList = [];
    }

    this.loadAllLocations();

    if (!this.selectedDealerCode) {
      return;
    }

    this.loadPrefix();
  }

  loadClaimForView(id: number): void {
    this.loader.show();
    this.warrantyOrderService.getWarrantyJCClaimById(id).subscribe({
      next: (res: any) => {
        this.loader.hide();
        this.isViewMode = true;

        this.selectedDealerCode = res.dealerCode ?? this.selectedDealerCode;
        this.WjobClaimprefix = res.claimPrefix ?? this.WjobClaimprefix;
        this.claimNo = res.claimNo ?? this.claimNo;
        this.toDate = res.claimDate?.substring(0, 10) ?? this.toDate;
        this.selectedSupplierId = res.supplierId ?? this.selectedSupplierId;
        this.selectedLocationId = res.serviceLocation ?? this.selectedLocationId;

        this.claimLocationName = res.locationName ?? this.claimLocationName;
        this.claimLocationCode = res.locationCode ?? this.claimLocationCode;

        this.selectedJob = {
          serviceHead: res.serviceHead,
          serviceType: undefined,
          jobNo: res.jobCardNo,
          chassisNo: res.chassisNo,
          motorNo: res.motorNo,
          repairBillNo: res.invoiceNo,
          repairBillDate: res.invoiceDate,
          vehiclekms: res.kms,
          customerName: undefined,
          registrationNo: undefined,
          saleDate: res.saleDate ?? res.SaleDate ?? null,
          failureDate: undefined,

          repairBillDetails: (res.details || []).map((d: any) => ({
            detailId: d.id,
            itemType: d.itemType,
            partitemName: d.partName,
            partitemDesc: d.partDescription,
            partItemQty: d.quantity,
            partItemRate: d.rate ?? 0,
            labourName: d.labourCode,
            labourDesc: d.labourDescription,
            labourQty: d.quantity,
            labourRate: d.rate ?? 0,
            igstAmount: d.igstAmount,
            mrp: d.mrp,
            amount: d.totalAmount,
            totalWithTax: d.totalAmount,
            inwardSerial: '',
            outwardSerial: '',
            dealerObservation: d.dealerObservation ?? '',
            rootCauseAnalysis: d.rootCauseAnalysis ?? '',
            claimType: 'Warranty Claim'
          }))
        };

        const allDetails = this.selectedJob.repairBillDetails;
        this.partsGridData = allDetails.filter((x: any) => x.itemType === 'Part');
        this.calculatePartsTotal();
        this.labourGridData = allDetails.filter((x: any) => x.itemType === 'Labour');
        this.calculateLabourTotal();
        this.loadAllLocations();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Failed to load the claim.', {
          classname: 'bg-danger text-white',
          delay: 3000
        });

        this.isViewMode = false;
        this.viewClaimId = null;
        if (this.dealerList.length > 0) {
          this.applyDefaultDealerSelection();
        }
      }
    });
  }

  formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  loadPrefix(): void {
    if (!this.selectedDealerCode) return;

    this.loader.show();
    const dealerCode = this.selectedDealerCode;
    const module = 'wclaim_prefix';
    this.prefixService.getPrefixByDealerByModule(dealerCode, module).subscribe({
      next: (res: string) => {
        this.loader.hide();
        const parts = res.split('/');
        const lastSegment = parts.pop() ?? '';
        this.WjobClaimprefix = parts.join('/') + '/';
        this.claimNo = Number(lastSegment);
      }, error: (err) => {
        this.loader.hide();
        console.error(err);
      }
    });
  }

  loadSuplier(): void {
    this.loader.show();
    this.ledgerService.getCompanyLedgers().subscribe({
      next: (res: any) => {
        this.loader.hide();
        this.supplierList = res;
        if (!this.isViewMode && this.supplierList.length === 1) {
          this.selectedSupplierId = this.supplierList[0].id;
        }
      }, error: (err) => {
        this.loader.hide();
        console.error(err);
      }
    });
  }

  private getAreaName(locareaidno: number): string {
    const areaId = Number(locareaidno);
    const match = locationAreaMaster.find((a: any) => a.id === areaId);
    return match?.name || '';
  }

  private loadAllLocations(): void {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[\s_-]/g, '');
    const isAdminRole = role === 'admin' || role === 'superadmin';
    const tokenDealerCode = (this.storageService.getDealerCode() || '').trim();
    const dealerCode = isAdminRole ? this.selectedDealerCode : tokenDealerCode;

    if (!dealerCode) {
      this.allLocations = [];
      this.locationList = [];
      this.selectedLocationId = null;
      return;
    }

    this.locationList = [];
    this.localPartsService.getWorkshopLocations(dealerCode).subscribe({
      next: (locations: LocalPartsLocation[]) => {
        this.allLocations = (locations || []).map((loc: LocalPartsLocation) => ({
          loccode: loc.locationCode,
          locname: loc.locationName,
          dealercode: loc.dealerCode,
          locareaidno: 2
        }));
        const loginLocationCode = this.isLocationScopedUser
          ? this.storageService.getLoginLocationCode().trim().toLowerCase()
          : '';
        const scopedLocation = loginLocationCode
          ? this.allLocations.find((location: any) =>
              String(location.loccode ?? '').trim().toLowerCase() === loginLocationCode)
          : null;
        this.updateLocationList();
        if (loginLocationCode) {
          this.selectedLocationId = scopedLocation
            && this.locationList.some(location => location.loccode === scopedLocation.loccode)
            ? scopedLocation.loccode
            : null;
        }
        if (this.selectedJob?.jobLocation) {
          this.resolveWorkshopLocation(this.selectedJob.jobLocation);
        }
      },
      error: (err) => {
        console.error('Failed to load location catalog:', err);
        this.allLocations = [];
        this.locationList = [];
        this.toaster.show('Failed to load dealer locations.', {
          classname: 'bg-danger text-white',
          delay: 3000
        });
      }
    });
  }

  private updateLocationList(): void {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[\s_-]/g, '');
    const isAdminRole = role === 'admin' || role === 'superadmin';
    const dealerCode = (isAdminRole
      ? this.selectedDealerCode
      : this.storageService.getDealerCode())?.trim().toLowerCase();
    const loginLocationCode = this.isLocationScopedUser
      ? this.storageService.getLoginLocationCode().trim().toLowerCase()
      : '';

    this.locationList = this.allLocations
      .filter((location: any) => {
        const locationCode = String(location.loccode ?? '').trim();
        return Number(location.locareaidno) === 2
          && (!dealerCode || String(location.dealercode ?? '').trim().toLowerCase() === dealerCode)
          && (!loginLocationCode || locationCode.toLowerCase() === loginLocationCode);
      })
      .map((location: any) => ({
        locname: location.locname,
        loccode: location.loccode,
        areaName: this.getAreaName(location.locareaidno)
      }))
      .sort((a, b) => a.locname.localeCompare(b.locname));

    if (this.selectedLocationId
      && !this.locationList.some(location => location.loccode === this.selectedLocationId)) {
      this.selectedLocationId = null;
    }
  }

  private resolveLocationByCode(loccode: string | null | undefined): { locname: string | null; loccode: string | null; areaName: string | null; dealerCode: string | null } {
    if (!loccode) return { locname: null, loccode: null, areaName: null, dealerCode: null };
    const key = loccode.toString().trim().toLowerCase();
    const match = this.allLocations.find((loc: any) =>
      (loc.loccode || '').toString().trim().toLowerCase() === key
      || (loc.locname || '').toString().trim().toLowerCase() === key
    );
    if (!match) {
      return { locname: null, loccode: null, areaName: null, dealerCode: null };
    }
    return {
      locname: match.locname,
      loccode: match.loccode,
      areaName: this.getAreaName(match.locareaidno),
      dealerCode: match.dealercode
    };
  }
    
  private resolveWorkshopLocation(jobLocationName: string | null | undefined): void {
    const name = (jobLocationName || '').toString().trim();
    this.claimLocationName = name || null;
    if (!name) {
      this.claimLocationCode = null;
      this.claimLocationArea = null;
      return;
    }
    const resolved = this.resolveLocationByCode(name);
    this.claimLocationArea = resolved.areaName;
  }

  getJobCardLocationLabel(item: any): string {
    const locationCode = item?.jobLocationCode || item?.JobLocationCode;
    const locationName = item?.jobLocation || item?.JobLocation;
    const resolved = this.resolveLocationByCode(locationCode || locationName);
    const name = resolved.locname || locationName || locationCode || '';
    const code = resolved.loccode || locationCode;
    if (!code || code.toString().trim().toLowerCase() === name.toString().trim().toLowerCase()) return name;
    let label = `${name} (${code})`;
    if (resolved.areaName) label += ` [${resolved.areaName}]`;
    return label;
  }

  getJobCardNumberLabel(item: any): string {
    const b2bNumber = item?.jobCardNumber || item?.JobCardNumber;
    if (b2bNumber) return b2bNumber;

    const prefix = item?.jobprefix || item?.jobPrefix || item?.Jobprefix || '';
    const jobNo = item?.jobNo ?? item?.JobNo;
    return `${prefix}${jobNo ?? ''}`.trim();
  }

  getJobCardDealerLabel(item: any): string {
    const code = item.dealerCode || item.DealerCode
      || this.resolveLocationByCode(item.jobLocationCode || item.JobLocationCode || item.jobLocation || item.JobLocation).dealerCode;
    if (!code) return '';
    const name = this.dealerList.find((d: any) => d.dealerCode === code)?.dealerName;
    return name ? `${name} (${code})` : code;
  }
loadJobCarDetails(): void {
    if (this.isDealerUser && !this.selectedDealerCode) {
      this.toaster.show('Please select a Dealer first.', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

  if (this.isLocationScopedUser && !this.selectedLocationId) {
    this.toaster.show('The assigned dealer location is not available for job search.', {
      classname: 'bg-warning text-dark',
      delay: 3000
    });
    return;
  }

    this.loader.show();
    const dealerCode = this.selectedDealerCode || null;

    const enteredJobNo = String(this.jobSearch.jobNo ?? '').trim();
    const parsedJobNo = Number(enteredJobNo);
    const jobNo = enteredJobNo && Number.isInteger(parsedJobNo) ? parsedJobNo : 0;

    const fromDate = this.jobSearch.rBillfromDate || null;
    const toDate = this.jobSearch.rBilltoDate || null;

    this.jobcardService.getIssueTypebasedJobDetails(
      dealerCode,
      jobNo,
      null,
      fromDate,
      toDate,
      enteredJobNo || null
    ).subscribe({
      next: (jobCardsRes: any) => {
        this.warrantyJCClaimService.searchWarrantyJCClaims({ 
          dealerCode: dealerCode, 
          pageNumber: 1, 
          pageSize: 10000 
        }).subscribe({
          next: (claimsRes: any) => {
            this.loader.hide();
            let rawResults = jobCardsRes || [];
            const existingClaims = claimsRes?.items || claimsRes?.data || claimsRes || [];

            
            const claimedJobNos = new Set(
              existingClaims.map((c: any) => (c.jobCardNo || c.JobCardNo || '').toString().trim().toLowerCase())
                .filter((no: string) => no.length > 0)
            );

          
            rawResults = rawResults.filter((item: any) => {
              const isB2B = (item.recordType || item.RecordType || '').toString().toUpperCase() === 'B2B';
              const fullJobNo = (isB2B
                ? (item.jobCardNumber || item.JobCardNumber || '')
                : `${item.jobprefix || item.Jobprefix || ''}${item.jobNo || item.JobNo || ''}`)
                .toString().trim().toLowerCase();
              return !claimedJobNos.has(fullJobNo);
            });

            let results = rawResults;
            const selectedJobType = String(this.jobSearch.jobType || '').trim();
            if (selectedJobType && selectedJobType !== 'All') {
              results = results.filter((item: any) => {
                const recordType = String(item.recordType || item.RecordType || item.jobCardType || item.JobCardType || '').trim();
                return recordType.toUpperCase() === selectedJobType.toUpperCase();
              });
            }
            if (this.selectedLocationId) {
              const selectedLocation = this.selectedLocationId.toString().trim().toLowerCase();
              results = rawResults.filter((item: any) => {
                const locationCode = item.jobLocationCode || item.JobLocationCode;
                const locationName = item.jobLocation || item.JobLocation;
                const itemLocation = this.resolveLocationByCode(locationCode || locationName);
                return (itemLocation.loccode || locationCode || '').toString().trim().toLowerCase() === selectedLocation
                  || (itemLocation.locname || locationName || '').toString().trim().toLowerCase() === selectedLocation;
              });
            }

            this.jobCardList = results;

            if (this.jobCardList.length === 0) {
              this.toaster.show('No job cards found for the given search.', {
                classname: 'bg-warning text-white',
                delay: 3000
              });
            }
          },
          error: (err) => {
            this.loader.hide();
            console.error('Failed to fetch existing claims:', err);
          }
        });
      }, 
      error: (err) => {
        this.loader.hide();
        console.error(err);
      }
    });
  }

  resetJobSearch(): void {
    const dateRange = getDefaultDateRange();
    this.jobSearch = {
      jobNo: null,
      rBillfromDate: dateRange.fromDate,
      rBilltoDate: dateRange.toDate,
      jobType: '',
      locationId: ''
    };
    this.selectedLocationId = this.isLocationScopedUser
      ? this.storageService.getLoginLocationCode()
      : null;
    this.loadJobCarDetails();
  }

  openJobSearch(content: any) {
    if (this.isDealerUser && !this.selectedDealerCode) {
      this.toaster.show('Please select a Dealer first.', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    if (!this.isLocationScopedUser) {
      this.selectedLocationId = null;
    }
    this.jobSearch.jobNo = null;
    const dateRange = getDefaultDateRange();
    this.jobSearch.rBillfromDate = dateRange.fromDate;
    this.jobSearch.rBilltoDate = dateRange.toDate;
    this.loadJobCarDetails();
    this.modalService.open(content, {
      size: 'xl',
      backdrop: 'static',
      centered: true,
      scrollable: true
    });
  }

  goToClaimList(): void {
    this.router.navigate(['/warranty-claim-list']);
  }

  calculatePartsTotal() {
    this.totalPartsQty = this.partsGridData.reduce((sum, item) => sum + (item.partItemQty || 0), 0);
    this.totalPartsRate = this.partsGridData.reduce((sum, item) => sum + (item.partItemRate || 0), 0);
    this.totalPartsIgst = this.partsGridData.reduce((sum, item) => sum + (item.igstAmount || 0), 0);
    this.totalPartsAmount = this.partsGridData.reduce((sum, item) => {
      const base = (item.partItemQty || 0) * (item.partItemRate || 0);
      const gst = item.igstAmount || 0;
      return sum + (item.totalWithTax ?? (base + gst));
    }, 0);
  }

  calculateLabourTotal() {
    this.totalLabourQty = this.labourGridData.reduce((sum, item) => sum + (item.labourQty || 0), 0);
    this.totalLabourRate = this.labourGridData.reduce((sum, item) => sum + (item.labourRate || 0), 0);
    this.totalLabourIgst = this.labourGridData.reduce((sum, item) => sum + (item.igstAmount || 0), 0);
    this.totalLabourAmount = this.labourGridData.reduce((sum, item) => {
      const base = (item.labourQty || 0) * (item.labourRate || 0);
      const gst = item.igstAmount || 0;
      return sum + (item.totalWithTax ?? (base + gst));
    }, 0);
  }

  selectJob(item: any, modal: any) {
    this.selectedJob = {
      ...item,
      saleDate: item.saleDate ?? item.SaleDate ?? null
    };
    this.selectedJob.failureDate = this.formatDate(new Date());

    this.selectedJob.repairBillDetails?.forEach((x: any) => {
      x.dealerObservation = '';
      x.rootCauseAnalysis = '';
      if (x.itemType === 'Labour' && !x.mrp) {
        x.mrp = x.labourRate ?? 0;
      }
      if (x.itemType === 'Part' && !x.mrp) {
        x.mrp = x.partMRP || x.partItemRate || 0;
      }
    });

    const allDetails = this.selectedJob.repairBillDetails || [];
    this.partsGridData = allDetails.filter((x: any) => x.itemType === 'Part');
    this.calculatePartsTotal();
    this.labourGridData = allDetails.filter((x: any) => x.itemType === 'Labour');
    this.calculateLabourTotal();

    const resolved = this.resolveLocationByCode(item.jobLocationCode || item.jobLocation);
    this.claimLocationName = resolved.locname || item.jobLocation || null;
    this.claimLocationCode = resolved.loccode || item.jobLocationCode || null;
    this.claimLocationArea = resolved.areaName;

    const jobDealerCode = item.dealerCode || item.DealerCode || resolved.dealerCode;
    if (jobDealerCode && jobDealerCode !== this.selectedDealerCode) {
      this.selectedDealerCode = jobDealerCode;
      this.loadPrefix();
    }

    modal.close();
  }

  get partDetails() {
    return this.selectedJob?.repairBillDetails?.filter(x => x.itemType === 'Part') || [];
  }

  get labourDetails() {
    return this.selectedJob?.repairBillDetails?.filter(x => x.itemType === 'Labour') || [];
  }

  saveWarrantyClaim() {
    if (this.isViewMode) {
      this.updateExistingClaim();
      return;
    }

    if (!this.selectedDealerCode) {
      this.toaster.show('Please Select Dealer !', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    if (!this.selectedSupplierId) {
      this.toaster.show('Please Select Supplier !', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    if (this.selectedJob?.repairBillDetails?.length == 0) {
      this.toaster.show('No Claim details Found !', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const invalidPartDealer = this.partDetails.findIndex(x => !x.dealerObservation || x.dealerObservation.trim() === '');
    if (invalidPartDealer !== -1) {
      this.toaster.show(`Please enter Dealer Observation for Part row ${invalidPartDealer + 1}.`, { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const invalidLabourDealer = this.labourDetails.findIndex(x => !x.dealerObservation || x.dealerObservation.trim() === '');
    if (invalidLabourDealer !== -1) {
      this.toaster.show(`Please enter Dealer Observation for Labour row ${invalidLabourDealer + 1}.`, { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const invalidPartRoot = this.partDetails.findIndex(x => !x.rootCauseAnalysis || x.rootCauseAnalysis.trim() === '');
    if (invalidPartRoot !== -1) {
      this.toaster.show(`Please enter Root Cause Analysis for Part row ${invalidPartRoot + 1}.`, { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const invalidLabourRoot = this.labourDetails.findIndex(x => !x.rootCauseAnalysis || x.rootCauseAnalysis.trim() === '');
    if (invalidLabourRoot !== -1) {
      this.toaster.show(`Please enter Root Cause Analysis for Labour row ${invalidLabourRoot + 1}.`, { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    const model = {
      dealerCode: this.selectedDealerCode,
      claimPrefix: this.WjobClaimprefix,
      claimNo: this.claimNo,
      claimDate: this.toDate,
      chassisNo: this.selectedJob?.chassisNo,
      supplierId: this.selectedSupplierId,
      jobCardHeaderId: this.selectedJob?.recordType === 'B2B'
        ? null
        : this.selectedJob?.jobcardId || this.selectedJob?.jobcardHeaderId,
      customerLedgerId: this.selectedJob?.recordType === 'B2B'
        ? null
        : (Number(this.selectedJob?.customerLedgerId) > 0
          ? Number(this.selectedJob.customerLedgerId)
          : null),
      repairBillHeaderId: this.selectedJob?.repairBillHeaderId,
      ffirId: this.selectedJob?.ffirId,
      claimAccount: this.claimAccount,
      locationName: this.claimLocationName,
      locationCode: this.claimLocationCode,
      failureDate: this.failureDate,
      CreatedBy: '',
      repairBillDetails: this.selectedJob?.repairBillDetails
    };

    this.loader.show();

    this.warrantyJCClaimService.insertWarrantyJCClaim(model).subscribe({
      next: (res: any) => {
        this.loader.hide();

        if (res?.claimId > 0) {
          this.toaster.show('Warranty Claim Saved Successfully.', { classname: 'bg-success text-white', delay: 3000 });
          this.resetForm();
          this.router.navigate(['/warranty-claim-list']);
        } else {
          this.toaster.show('Failed to save Warranty Claim.', { classname: 'bg-danger text-white', delay: 3000 });
        }
      },
      error: (err) => {
        this.loader.hide();
        console.error('Validation errors:', err?.error);
        const serverMsg = (typeof err?.error === 'string' ? err.error : err?.error?.title)
          || 'Something went wrong. Check console for details.';
        this.toaster.show(serverMsg, { classname: 'bg-danger text-white', delay: 3000 });
      }
    });
  }

  updateExistingClaim(): void {
    const lines = (this.selectedJob?.repairBillDetails || [])
      .filter((d: any) => d.detailId)
      .map((d: any) => ({
        detailId: d.detailId,
        dealerObservation: d.dealerObservation || '',
        rootCauseAnalysis: d.rootCauseAnalysis || ''
      }));

    if (lines.length === 0) {
      this.toaster.show('Nothing to update.', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    this.loader.show();
    this.warrantyJCClaimService.updateWarrantyJCClaim({
      claimId: this.viewClaimId!,
      lines
    }).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('Warranty Claim updated successfully.', {
          classname: 'bg-success text-white',
          delay: 3000
        });
        this.router.navigate(['/warranty-claim-list']);
      },
      error: (err) => {
        this.loader.hide();
        console.error('Validation errors:', err?.error);
        const serverMsg = err?.error?.title || err?.error || 'Something went wrong. Check console for details.';
        this.toaster.show(serverMsg, { classname: 'bg-danger text-white', delay: 3000 });
      }
    });
  }

  resetForm() {
    this.selectedSupplierId = null;
    this.claimType = '';
    this.selectedJob = {};
    this.claimLocationName = null;
    this.claimLocationCode = null;
    this.claimLocationArea = null;  
  }

  cancel(): void {
    if (this.isViewMode) {
      this.router.navigate(['/warranty-claim-list']);
      return;
    }
    this.resetForm();
    this.isViewMode = false;
    this.viewClaimId = null;
    this.partsGridData = [];
    this.labourGridData = [];
  }
}