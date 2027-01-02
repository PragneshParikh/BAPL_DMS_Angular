// src\app\components\vehicle-info-update\vehicle-info-update.ts
import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { FlatpickrDefaults, FlatpickrModule } from 'angularx-flatpickr';
import { VehicleInfoService } from '../../core/services/vehicle-info-service';
import { RepoBillingService } from '../../core/services/repo-billing';
import { ChassisSearchService } from '../../core/services/chassis-search-service';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { LedgerMaster } from '../../ViewModels/LedgerMasterViewModel';
import { StorageService } from '../../core/services/storage';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { JobCardService } from '../../core/services/job-card-service';
import { Subscription } from 'rxjs';
@Component({
  selector: 'app-vehicle-info-update',
  imports: [CommonModule, FormsModule, NgbPaginationModule, FlatpickrModule, NgbTooltipModule
  ],
  templateUrl: './vehicle-info-update.html',
  styleUrl: './vehicle-info-update.scss',
  providers: [FlatpickrDefaults, FlatpickrModule],
})
export class VehicleInfoUpdate implements OnInit, OnDestroy {
  readonly SUBMENU_ID = 73;
  canEdit = false;
  searchCriteria = 'chassis';
  searchValue = '';
  showVehicleDetails = false;
  showResults = false;
  vehicle: any = {};
  editedVehicle: any = {};
  vehicleList: any[] = [];
  selectedVehicle: any = null;
  dealerDetailsList: any[] = [];
  partyDetailsList: any[] = [];
  filteredSoldChassis: { chassisNo: string; sub?: string }[] = [];
  showSoldChassisDropdown = false;
  soldChassisLoading = false;
  soldChassisLoadFailed = false;
  hasMoreSoldChassisMatches = false;
  private soldChassisSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private soldChassisSearchRequestId = 0;
  private soldChassisPageIndex = 0;
  private soldChassisSearchTerm = '';
  private soldChassisSearchCriteria = 'chassis';
  private vehicleSearchSubscription?: Subscription;
  insurance: any;
  filteredInsurance: any[];
  insuranceNotFound: boolean;
  showInsuranceDropdown: boolean;
  isSuperAdmin: boolean;
  constructor(private vehicleInfoService: VehicleInfoService, private repoBillingService: RepoBillingService,
    private chassisService: ChassisSearchService,
    private ledgerService: LedgerMasterService, private storageService: StorageService,
    private loader: LoaderService, private toaster: ToastService,private menuAccess: MenuAccessService,
    private jobCardService: JobCardService
  ) { 
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }
  updateData: any = {
    battery1: '',
    battery2: '',
    battery3: '',
    battery4: '',

    motor1: '',
    motor2: '',

    charger1: '',
    charger2: '',

    controller1: '',
    controller2: '',

    converter1: '',
    converter2: '',

    batteryCapacity: '',
    batteryChemical: '',
    batteryMake: ''
  };

  ngOnInit(): void {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';
    this.getInsuranceCompanies();
  }

  get isSearchValid(): boolean {
    const value = this.searchValue.trim();
    return this.searchCriteria === 'chassis' ? value.length === 17 : value.length > 0;
  }

  ngOnDestroy(): void {
    if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
    if (this.vehicleSearchSubscription && !this.vehicleSearchSubscription.closed) {
      this.vehicleSearchSubscription.unsubscribe();
      this.loader.hide();
    }
  }

  onSearchCriteriaChange(): void {
    if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
    this.soldChassisSearchRequestId++;
    this.filteredSoldChassis = [];
    this.showSoldChassisDropdown = false;
    this.hasMoreSoldChassisMatches = false;
    this.soldChassisLoading = false;
    this.filterSoldChassis();
  }

  filterSoldChassis(): void {
    const term = this.searchValue.trim();
    if (term.length < 1) {   // 02.01.2027 from 1 character, like the job card (was 2)
      if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
      this.soldChassisSearchRequestId++;
      this.filteredSoldChassis = [];
      this.showSoldChassisDropdown = false;
      this.hasMoreSoldChassisMatches = false;
      this.soldChassisLoading = false;
      return;
    }

    if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
    this.soldChassisSearchRequestId++;
    const requestId = this.soldChassisSearchRequestId;
    this.soldChassisSearchTerm = term;
    this.soldChassisSearchCriteria = this.searchCriteria;
    this.soldChassisPageIndex = 0;
    this.filteredSoldChassis = [];
    this.hasMoreSoldChassisMatches = false;
    this.showSoldChassisDropdown = true;
    this.soldChassisLoading = true;
    this.soldChassisLoadFailed = false;
    this.soldChassisSearchTimer = setTimeout(
      () => this.loadSoldChassisPage(term, 0, requestId, false),
      150
    );
  }

  loadMoreSoldChassisMatches(): void {
    if (!this.hasMoreSoldChassisMatches || this.soldChassisLoading) return;
    this.soldChassisLoading = true;
    this.loadSoldChassisPage(
      this.soldChassisSearchTerm,
      this.soldChassisPageIndex + 1,
      this.soldChassisSearchRequestId,
      true
    );
  }

  // 01.01.2027 suggestions = the SAME vehicles the job card finds (dealer's sales, DMS job cards, service history
  // ServicehistoryNewDMS, all Reg Nos) - before only vehicle-sale chassis were listed
  private loadSoldChassisPage(term: string, pageIndex: number, requestId: number, append: boolean): void {
    const isReg = this.soldChassisSearchCriteria === 'regNo';
    const dealerCode: any = this.isSuperAdmin ? null : this.storageService.getDealerCode();
    this.jobCardService.getAllInspectedChassis(dealerCode, 0, term, undefined, isReg ? 'reg' : 'chassis').subscribe({
      next: (rows: any[]) => {
        if (requestId !== this.soldChassisSearchRequestId || term !== this.soldChassisSearchTerm) return;
        const seen = new Set<string>();
        const page = (rows || [])
          .map(r => isReg
            ? { chassisNo: (r.registerNo || '').trim(), sub: r.chassisNumber }
            : { chassisNo: (r.chassisNumber || '').trim(), sub: r.registerNo ? `Reg No: ${r.registerNo}` : '' })
          .filter(x => x.chassisNo && !seen.has(x.chassisNo.toUpperCase()) && !!seen.add(x.chassisNo.toUpperCase()))
          .sort((a, b) => a.chassisNo.localeCompare(b.chassisNo));
        this.filteredSoldChassis = append ? [...this.filteredSoldChassis, ...page] : page;
        this.soldChassisPageIndex = pageIndex;
        this.hasMoreSoldChassisMatches = false;
        this.soldChassisLoading = false;
      },
      error: error => {
        if (requestId !== this.soldChassisSearchRequestId) return;
        this.soldChassisLoading = false;
        this.soldChassisLoadFailed = true;
        console.error('Error searching historical vehicle-sale chassis', error);
      }
    });
  }

  /** 02.01.2027 dropdown text split around the typed part, for highlighting (same as the job card) */
  hlParts(text: string | null | undefined): { pre: string; hit: string; post: string } {
    const t = String(text ?? '');
    const q = (this.searchValue || '').trim();
    if (!q) return { pre: t, hit: '', post: '' };
    const i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return { pre: t, hit: '', post: '' };
    return { pre: t.slice(0, i), hit: t.slice(i, i + q.length), post: t.slice(i + q.length) };
  }

  selectSoldChassis(item: { chassisNo: string }): void {
    this.soldChassisSearchRequestId++;
    if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
    this.searchValue = item.chassisNo;
    this.filteredSoldChassis = [];
    this.showSoldChassisDropdown = false;
    this.hasMoreSoldChassisMatches = false;
    this.soldChassisLoading = false;
  }

  hideSoldChassisDropdown(): void {
    setTimeout(() => {
      this.showSoldChassisDropdown = false;
    }, 150);
  }

  searchVehicle(): void {
    const searchValue = this.searchValue.trim();
    const regNo = this.searchCriteria === 'regNo' ? searchValue : null;
    const chassisNo = this.searchCriteria === 'chassis' ? searchValue : null;
    if (!this.isSearchValid) {
      this.toaster.show(this.searchCriteria === 'chassis'
        ? 'Enter a 17-character chassis number or select one from the suggestions.'
        : 'Please enter a valid registration number.', {
        classname: 'bg-danger text-white',
        delay: 5000
      });
      return;
    }

    this.showResults = true;
    this.showVehicleDetails = false;
    this.dealerDetailsList = [];
    this.partyDetailsList = [];
    this.vehicleSearchSubscription?.unsubscribe();
    this.loader.show();

    const request$ = this.repoBillingService.getRepoBillingData(chassisNo, regNo);

    this.vehicleSearchSubscription = request$.subscribe({
      next: response => {
        this.loader.hide();
        const details = response?.vehicleDetails;
        if (!details) {
          this.vehicle = {};
          this.editedVehicle = {};
          this.toaster.show('No vehicle information was found for this chassis or registration number.', {
            classname: 'bg-warning text-white',
            delay: 5000
          });
          return;
        }

        const dealers = Array.isArray(response.dealerDetails) ? response.dealerDetails : [];
        const parties = Array.isArray(response.partyDetails) ? response.partyDetails : [];
        const dealer = dealers.length ? dealers[dealers.length - 1] : response.dealerDetails || {};
        const party = parties.length ? parties[parties.length - 1] : response.partyDetails || {};
        this.dealerDetailsList = dealers;
        this.partyDetailsList = parties;

        const batteries = details.batteries || [];
        const motors = details.motors || [];
        const chargers = details.chargers || [];
        const controllers = details.controllers || [];
        const converters = details.converters || [];

        this.vehicle = {
          ...details,
          ...dealer,
          ...party,
          insuranceName: details.insuranceCompany || '',

          battery1: batteries.find((x: any) => x.serialNo === 1)?.batteryNo || '',
          battery2: batteries.find((x: any) => x.serialNo === 2)?.batteryNo || '',
          battery3: batteries.find((x: any) => x.serialNo === 3)?.batteryNo || '',
          battery4: batteries.find((x: any) => x.serialNo === 4)?.batteryNo || '',

          // 01.01.2027 battery details of the battery changed last (the one the job card shows)
          batteryCapacity: batteries.find((x: any) => x.serialNo === (details.latestBatterySlot || 1))?.capacity
            || batteries.find((x: any) => x.serialNo === 1)?.capacity || '',
          batteryChemical: batteries.find((x: any) => x.serialNo === (details.latestBatterySlot || 1))?.chemicalType
            || batteries.find((x: any) => x.serialNo === 1)?.chemicalType || '',
          batteryMake: batteries.find((x: any) => x.serialNo === (details.latestBatterySlot || 1))?.batteryMake
            || batteries.find((x: any) => x.serialNo === 1)?.batteryMake || '',

          motor1: motors.find((x: any) => x.serialNo === 1)?.componentNo || '',
          motor2: motors.find((x: any) => x.serialNo === 2)?.componentNo || '',

          charger1: chargers.find((x: any) => x.serialNo === 1)?.componentNo || '',
          charger2: chargers.find((x: any) => x.serialNo === 2)?.componentNo || '',

          controller1: controllers.find((x: any) => x.serialNo === 1)?.componentNo || '',
          controller2: controllers.find((x: any) => x.serialNo === 2)?.componentNo || '',

          converter1: converters.find((x: any) => x.serialNo === 1)?.componentNo || '',
          converter2: converters.find((x: any) => x.serialNo === 2)?.componentNo || ''
        };

        this.editedVehicle = structuredClone(this.vehicle);
        this.showVehicleDetails = true;
      },
      error: error => {
        this.loader.hide();
        console.error('Error fetching vehicle information', error);
        this.vehicle = {};
        this.editedVehicle = {};
        this.showVehicleDetails = false;
        const message = error?.status === 403
          ? 'Your account is not authorized to view this vehicle.'
          : error?.status === 404
            ? 'No vehicle information was found for this chassis or registration number.'
            : 'Unable to fetch vehicle information. Please try again.';
        this.toaster.show(message, {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  loadVehicle(vehicle: any) {
    this.selectedVehicle = vehicle;
    this.vehicle = vehicle;
    this.showVehicleDetails = true;
  }


  updateAll() {
    const payload = {
      chassisNo: this.editedVehicle.chassisNo,
      regNo: this.editedVehicle.regNo,
      insuranceNo: this.editedVehicle.policyNo,
      insuranceStartDate: this.editedVehicle.insuranceDate,
      insuranceExpiryDate: this.editedVehicle.policyExpiryDate,
      insuranceCompany: this.editedVehicle.insuranceCompanyId,
      customerAltMobile: this.editedVehicle.partyAltMobile,
      batteries: [
        {
          orderNo: 1,
          batteryNo: this.editedVehicle.battery1,
          batteryCapacity: this.editedVehicle.batteryCapacity,
          batteryChemical: this.editedVehicle.batteryChemical,
          batteryMake: this.editedVehicle.batteryMake
        },
        {
          orderNo: 2,
          batteryNo: this.editedVehicle.battery2,
          batteryCapacity: this.editedVehicle.batteryCapacity,
          batteryChemical: this.editedVehicle.batteryChemical,
          batteryMake: this.editedVehicle.batteryMake
        },
        {
          orderNo: 3,
          batteryNo: this.editedVehicle.battery3,
          batteryCapacity: this.editedVehicle.batteryCapacity,
          batteryChemical: this.editedVehicle.batteryChemical,
          batteryMake: this.editedVehicle.batteryMake
        },
        {
          orderNo: 4,
          batteryNo: this.editedVehicle.battery4,
          batteryCapacity: this.editedVehicle.batteryCapacity,
          batteryChemical: this.editedVehicle.batteryChemical,
          batteryMake: this.editedVehicle.batteryMake
        }
      ].filter(x => x.batteryNo),

      motors: [
        {
          orderNo: 1,
          componentNo: this.editedVehicle.motor1
        },
        {
          orderNo: 2,
          componentNo: this.editedVehicle.motor2
        }
      ].filter(x => x.componentNo),

      chargers: [
        {
          orderNo: 1,
          componentNo: this.editedVehicle.charger1
        },
        {
          orderNo: 2,
          componentNo: this.editedVehicle.charger2
        }
      ].filter(x => x.componentNo),

      controllers: [
        {
          orderNo: 1,
          componentNo: this.editedVehicle.controller1
        },
        {
          orderNo: 2,
          componentNo: this.editedVehicle.controller2
        }
      ].filter(x => x.componentNo),

      converters: [
        {
          orderNo: 1,
          componentNo: this.editedVehicle.converter1
        },
        {
          orderNo: 2,
          componentNo: this.editedVehicle.converter2
        }
      ].filter(x => x.componentNo)
    };

    this.loader.show();
    this.vehicleInfoService.updateVehicleInfo(payload).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('Succesfully updated Vehicle Information',
          {
            classname: 'bg-success text-white',
            delay: 5000
          }
        );
        this.searchVehicle();
      },
      error: error => {
        this.loader.hide();
        console.error('Error updating vehicle information', error);
        this.toaster.show('Unable to update Vehicle Information. Please try again.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  getInsuranceCompanies() {
    this.ledgerService.getLedgerByType('Insurance').subscribe({
      next: (res) => {

        this.insurance = res;
      }
    });
  }
  filterInsurance() {
    const search = (this.editedVehicle.insuranceName || '')
      .toLowerCase()
      .trim();

    if (!search) {
      this.filteredInsurance = [...this.insurance];
      this.insuranceNotFound = false;
      return;
    }

    this.filteredInsurance = this.insurance.filter((x: any) =>
      x.ledgerName?.toLowerCase().includes(search)
    );

    this.insuranceNotFound = this.filteredInsurance.length === 0;
  }

  selectInsurance(party: LedgerMaster) {
    this.editedVehicle.insuranceName = party.ledgerName;
    this.editedVehicle.insuranceCompanyId = party.id;
    this.filteredInsurance = [];
    this.insuranceNotFound = false;
    this.showInsuranceDropdown = false;
  }
  onInsuranceFocus() {
    this.showInsuranceDropdown = true;
    this.filteredInsurance = [...this.insurance];

  }

  onInsuranceBlur() {
    setTimeout(() => {
      this.showInsuranceDropdown = false;
    }, 200);
  }
  sanitizeMobile(event: any) {
    let value = event.target.value || '';
    value = value.replace(/[^0-9]/g, '');
    value = value.slice(0, 10);
    event.target.value = value;
    this.editedVehicle.partyAltMobile = value;
  }

}
