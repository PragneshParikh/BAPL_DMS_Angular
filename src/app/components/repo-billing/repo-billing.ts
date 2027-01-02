// src\app\components\repo-billing\repo-billing.ts
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RepoBillingService } from '../../core/services/repo-billing';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { CustomerLedger } from '../customer-ledger/customer-ledger';
import { ChassisDetailService } from '../../core/services/chassis-detail';
import { StorageService } from '../../core/services/storage';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { ChassisSearchService } from '../../core/services/chassis-search-service';
@Component({
  selector: 'app-repo-billing',
  imports: [FormsModule, CommonModule, ReactiveFormsModule],
  templateUrl: './repo-billing.html',
  styleUrl: './repo-billing.scss',
})
export class RepoBilling {
  readonly SUBMENU_ID = 88;
  canEdit = false;

  formData: any = { chassisNumber: '', searchCriteria: 'chassis' };
  showVehicleDetails = true;
  filteredSoldChassis: any[] = [];
  showSoldChassisDropdown = false;
  soldChassisLoading = false;
  soldChassisLoadFailed = false;
  hasMoreSoldChassisMatches = false;
  private soldChassisSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private soldChassisSearchRequestId = 0;
  private soldChassisPageIndex = 0;
  private soldChassisSearchTerm = '';
  private soldChassisSearchCriteria = 'chassis';

  vehicleDetails: any = this.createEmptyVehicleDetails();
  // dealerDetails: any = {
  //   address: '',
  //   dealerCity: '',
  //   dealerCode: "",
  //   dealerEmail: '',
  //   dealerLocation: '',
  //   dealerName: '',
  //   dealerState: '',
  //   email: '',
  //   mobileNo: ''
  // }
  // partyDetails: any = {
  //   partyName: '',
  //   partyMobile: '',
  //   partyAltMobile: '',
  //   address1: '',
  //   address2: '',
  //   state: '',
  //   city: '',
  //   email: '',
  //   pin: ''
  // }

  dealerDetailsList: any[] = [];
  partyDetailsList: any[] = [];

  constructor(
    private repoBillingService: RepoBillingService,
    private toast: ToastService,
    private loader: LoaderService,
    private modalService: NgbModal,
    private chassisDetailService: ChassisDetailService,
    private chassisSearchService: ChassisSearchService,
    private storageService: StorageService,
    private menuAccess: MenuAccessService
  ) {
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }

  private createEmptyVehicleDetails(): any {
    return {
      chassisNo: '',
      regNo: '',
      engineNo: null,
      saleDate: '',
      itemCode: '',
      modelName: '',
      colorName: '',
      insuranceDate: '',
      pollutionDate: null,
      policyNo: '',
      policyExpiryDate: '',
      insuranceCompany: '',
      insuranceCompanyId: '',
      fuelType: null,
      engineHealthSubscriptionDate: null,
      monthlySubsidyDate: null,
      ownershipType: null,
      battery1: '',
      battery2: '',
      battery3: '',
      battery4: '',
      batteryCapacity: '',
      batteryChemical: '',
      batteryMake: '',
      motor1: '',
      motor2: '',
      charger1: '',
      charger2: '',
      controller1: '',
      controller2: '',
      converter1: '',
      converter2: ''
    };
  }

  /** 02.01.2027 typed text highlighted in the suggestions (like Job Card / Estimate); spaces and dashes are ignored */
  hlParts(value: string | null | undefined): { t: string; hit: boolean }[] {
    const text = String(value ?? '');
    const q = String(this.formData?.chassisNumber ?? '').replace(/[\s-]/g, '');
    if (!q || !text) return [{ t: text, hit: false }];
    const pattern = q.split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s-]*');
    const m = new RegExp(pattern, 'i').exec(text);
    if (!m) return [{ t: text, hit: false }];
    return [
      { t: text.slice(0, m.index), hit: false },
      { t: m[0], hit: true },
      { t: text.slice(m.index + m[0].length), hit: false }
    ].filter(p => p.t);
  }

  filterSoldChassis(): void {
    const term = String(this.formData.chassisNumber || '').trim();
    if (term.length < 2) {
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
    this.soldChassisSearchCriteria = this.formData.searchCriteria;
    this.soldChassisPageIndex = 0;
    this.filteredSoldChassis = [];
    this.hasMoreSoldChassisMatches = false;
    this.showSoldChassisDropdown = true;
    this.soldChassisLoading = true;
    this.soldChassisLoadFailed = false;

    this.soldChassisSearchTimer = setTimeout(
      () => this.loadSoldChassisPage(term, 0, requestId, false),
      250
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

  private loadSoldChassisPage(term: string, pageIndex: number, requestId: number, append: boolean): void {
    this.chassisSearchService.searchVehicleSalesChassis(term, pageIndex, this.soldChassisSearchCriteria).subscribe({
      next: result => {
        if (requestId !== this.soldChassisSearchRequestId || term !== this.soldChassisSearchTerm) return;
        const values = this.soldChassisSearchCriteria === 'regNo' ? result?.regNo : result?.chassisNo;
        const page = (values || []).map(value => ({ chassisNo: value }));
        this.filteredSoldChassis = append ? [...this.filteredSoldChassis, ...page] : page;
        this.soldChassisPageIndex = pageIndex;
        this.hasMoreSoldChassisMatches = result?.hasMore ?? false;
        this.soldChassisLoading = false;
      },
      error: err => {
        if (requestId !== this.soldChassisSearchRequestId) return;
        this.soldChassisLoading = false;
        this.soldChassisLoadFailed = true;
        console.error('Error searching historical vehicle-sale chassis', err);
      }
    });
  }

  selectSoldChassis(item: any): void {
    this.soldChassisSearchRequestId++;
    if (this.soldChassisSearchTimer) clearTimeout(this.soldChassisSearchTimer);
    this.formData.chassisNumber = item.chassisNo;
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

  onSubmit(form: any) {
    if (form.invalid)
      return;
    this.showSoldChassisDropdown = false;

    const regNo = this.formData.searchCriteria === 'regNo' ? this.formData.chassisNumber : null;
    const chassisNo = this.formData.searchCriteria === 'chassis' ? this.formData.chassisNumber : null;

    this.vehicleDetails = this.createEmptyVehicleDetails();
    this.dealerDetailsList = [];
    this.partyDetailsList = [];
    this.loader.show();
    this.repoBillingService.getRepoBillingData(chassisNo, regNo).subscribe({
      next: (res: any) => {
        this.loader.hide();
        const vehicle = res?.vehicleDetails;
        if (!vehicle) {
          this.toast.show('No vehicle information was found for this chassis or registration number.', {
            classname: 'bg-warning text-white',
            delay: 5000
          });
          return;
        }

        this.dealerDetailsList = res?.dealerDetails || [];
        this.partyDetailsList = res?.partyDetails || [];

        const batteries = vehicle.batteries || [];
        const motors = vehicle.motors || [];
        const chargers = vehicle.chargers || [];
        const controllers = vehicle.controllers || [];
        const converters = vehicle.converters || [];

        // this.dealerDetails = {
        //   address: dealer.address,
        //   dealerCity: dealer.dealerCity,
        //   dealerCode: dealer.dealerCode,
        //   dealerEmail: dealer.dealerEmail,
        //   dealerLocation: dealer.dealerLocation,
        //   dealerName: dealer.dealerName,
        //   dealerState: dealer.dealerState,
        //   email: dealer.email,
        //   mobileNo: dealer.mobileNo
        // };

        // this.partyDetails = {
        //   partyName: party.partyName || '',
        //   partyMobile: party.partyMobile || '',
        //   partyAltMobile: party.partyAltMobile || '',
        //   address1: party.address1 || '',
        //   address2: party.address2 || '',
        //   state: party.state || '',
        //   city: party.city || '',
        //   email: party.email || '',
        //   pin: party.pin || ''
        // };

        this.vehicleDetails = {
          chassisNo: vehicle.chassisNo || '',
          regNo: vehicle.regNo || '',
          engineNo: vehicle.engineNo || null,
          saleDate: vehicle.saleDate || '',
          itemCode: vehicle.itemCode || '',
          modelName: vehicle.modelName || '',
          colorName: vehicle.colorName || '',
          insuranceDate: vehicle.insuranceDate || '',
          pollutionDate: vehicle.pollutionDate || null,
          policyNo: vehicle.policyNo || '',
          policyExpiryDate: vehicle.policyExpiryDate || '',
          insuranceCompany: vehicle.insuranceCompany || '',
          insuranceCompanyId: vehicle.insuranceCompanyId || 98,
          fuelType: vehicle.fuelType || null,
          engineHealthSubscriptionDate: vehicle.engineHealthSubscriptionDate || null,
          monthlySubsidyDate: vehicle.monthlySubsidyDate || null,
          ownershipType: vehicle.ownershipType || null,


          battery1: batteries.find((x: any) => x.serialNo === 1)?.batteryNo || '',
          battery2: batteries.find((x: any) => x.serialNo === 2)?.batteryNo || '',
          battery3: batteries.find((x: any) => x.serialNo === 3)?.batteryNo || '',
          battery4: batteries.find((x: any) => x.serialNo === 4)?.batteryNo || '',

          batteryCapacity: batteries.find((x: any) => x.serialNo === 1)?.capacity || '',
          batteryChemical: batteries.find((x: any) => x.serialNo === 1)?.chemicalType || '',
          batteryMake: batteries.find((x: any) => x.serialNo === 1)?.batteryMake || '',

          motor1: motors.find((x: any) => x.serialNo === 1)?.componentNo || '',
          motor2: motors.find((x: any) => x.serialNo === 2)?.componentNo || '',

          charger1: chargers.find((x: any) => x.serialNo === 1)?.componentNo || '',
          charger2: chargers.find((x: any) => x.serialNo === 2)?.componentNo || '',

          controller1: controllers.find((x: any) => x.serialNo === 1)?.componentNo || '',
          controller2: controllers.find((x: any) => x.serialNo === 2)?.componentNo || '',

          converter1: converters.find((x: any) => x.serialNo === 1)?.componentNo || '',
          converter2: converters.find((x: any) => x.serialNo === 2)?.componentNo || ''
        }
      },
      error: (err: any) => {
        this.loader.hide();
        console.error(err);
        this.toast.show('Error fetching repo billing data', { classname: 'bg-danger text-light', delay: 5000 });
      }
    });
  }

  resetForms() {
    this.formData = { chassisNumber: '', searchCriteria: 'chassis' };
    this.filteredSoldChassis = [];
    this.showSoldChassisDropdown = false;
    this.hasMoreSoldChassisMatches = false;
    this.vehicleDetails = this.createEmptyVehicleDetails();
    this.dealerDetailsList = [];
    this.partyDetailsList = [];
  }

  addNewLedger() {
    if (!this.vehicleDetails.chassisNo || this.vehicleDetails.chassisNo === '') {
      this.toast.show("Please select any chassis", { classname: 'bg-warning text-white', delay: 5000 });
      return
    }

    if (!this.vehicleDetails.saleDate) {
      this.toast.show("You cannot update the details, it is not sold yet.", { classname: 'bg-warning text-white', delay: 5000 });
      return;
    }

    const modalRef = this.modalService.open(CustomerLedger, {
      size: 'xl',
      backdrop: 'static',
      keyboard: false
    });

    modalRef.componentInstance.defaultLedgerType = 'Party';
    modalRef.componentInstance.fromReceiptEntry = true;
    modalRef.componentInstance.fromRepoBill = true;

    modalRef.result.then(
      (result) => {
        if (result) {
          this.updateCustomerDetailsForChassis(result);
        }
      },
      (reason) => {
      }
    );
  }

  updateCustomerDetailsForChassis(ledgerId: Number) {
    const dealerCode = this.storageService.getDealerCode();
    this.chassisDetailService.updateChassisNewLedger(ledgerId, dealerCode, this.vehicleDetails.chassisNo).subscribe({
      next: (res) => {
        if (res !== true) {
          this.toast.show('Customer details were saved, but could not be linked to this chassis.', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
          return;
        }

        this.toast.show('Customer updated successfully for this chassis.', {
          classname: 'bg-success text-white',
          delay: 5000
        });

        this.repoBillingService.getRepoBillingData(this.vehicleDetails.chassisNo, null).subscribe({
          next: (billingData: any) => {
            this.dealerDetailsList = billingData?.dealerDetails || [];
            this.partyDetailsList = billingData?.partyDetails || [];
          },
          error: (err) => {
            console.error('Customer was linked, but Repo Billing could not refresh its details.', err);
            this.toast.show('Customer was updated, but the displayed history could not be refreshed.', {
              classname: 'bg-warning text-white',
              delay: 5000
            });
          }
        });
      },
      error: (err) => {
        console.error('Failed to link the saved customer to the chassis.', err);
        this.toast.show('Customer details were saved, but could not be linked to this chassis.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    })
  }

}
