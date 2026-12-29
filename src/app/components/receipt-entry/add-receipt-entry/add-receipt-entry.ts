// src\app\components\receipt-entry\add-receipt-entry\add-receipt-entry.ts
import { Component, OnDestroy, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ReceiptEntryService } from '../../../core/services/receipt-entry-service';
import { LocationName, ReceiptEntryAddViewModel, ReceiptEntryEditModel } from '../../../ViewModels/ReceiptEntryModel';
import { StorageService } from '../../../core/services/storage';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal, NgbPaginationModule, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { FlatpickrModule } from 'angularx-flatpickr';
import { NgSelectModule } from '@ng-select/ng-select';
import { LedgerMaster } from '../../../ViewModels/LedgerMasterViewModel';
import { ItemMasterService } from '../../../core/services/item-master-service';
import { LmsleadMaster } from '../../../ViewModels/LmsleadMaster';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { CustomerLedger } from '../../customer-ledger/customer-ledger';
import { TRANSACTION_TYPES } from '../../../constant';
import { PrefixService } from '../../../core/services/prefix';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { LMSLeadService } from '../../../core/services/lmslead-service';
import { LedgerMasterService } from '../../../core/services/ledger-master';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { DealerService } from '../../../core/services/dealer-service';
@Component({
  selector: 'app-add-receipt-entry',
  templateUrl: './add-receipt-entry.html',
  styleUrl: './add-receipt-entry.scss',
  imports: [CommonModule,
    FormsModule,
    NgbPaginationModule,
    FlatpickrModule,
    NgSelectModule,
    NgbTooltip
  ],
})
export class AddReceiptEntry implements OnInit, OnDestroy {
  readonly SUBMENU_ID = 19;
  canCreate = false;
  canEdit = false;
  customerTypes = TRANSACTION_TYPES;
  today = new Date().toISOString().split('T')[0];
  disableSave: boolean;
  @ViewChild('ReceiptEntryModal') ReceiptEntryModal!: TemplateRef<any>;
  @ViewChild('LeadEmailOtpModal') LeadEmailOtpModal!: TemplateRef<any>;
  selectedLead: LmsleadMaster | null = null;
  locations: LocationName[] = [];
  nextReceiptNo: string = '';
  financiers: LedgerMaster[] = [];
  parties: LedgerMaster[] = [];
  products: any[] = [];
  selectedProduct: any;
  editingRowIndex: number | null = null;
  isRowEditMode: boolean = false;
  formData: any = {
    location: null,
    receiptNo: null,
    receiptDate: null,
    saleType: 'Receipt',
    bookingId: null,
    partyName: "",
    financier: "",
    productName: "",
    salesExecutive: "",
    receiptType: "",
    mobileNo: null,
    refNo: null,
    narration: null,
    totalAmount: 0.00,
    customerType: 'b2c',
    receiptEntryDetail: ''
  };

  selectedFinancier: string = '';
  searchType: string = 'Mobile No';
  searchText: string = '';
  leadResult: LmsleadMaster | null = null;
  selectedProductCode: string = '';
  apiResponse!: ReceiptEntryEditModel;
  isEditMode: boolean = false;
  id: any;
  receiptDetails: any[] = [];

  receiptRow = {
    receiptType: '',
    amount: 0,
    refNo: '',
    instType: '',
    instNo: '',
    lineDate: this.today,
    bankName: ''
  };
  model: any;
  modalRef: any;
  filteredParties: LedgerMaster[] = [];
  receiptDate: string;
  selectedSaleType: string;
  selectedParty: string;
  isSearchMobileInvalid: boolean;
  showPartyDropdown: boolean;
  leadEmailVerified = false;
  leadAccepted = false;
  leadEmailOtp = '';
  leadOtpDigits = ['', '', '', '', '', ''];
  leadOtpEmail = '';
  sendingLeadEmailOtp = false;
  verifyingLeadEmailOtp = false;
  leadOtpNeedsResend = false;
  otpSecondsRemaining = 0;
  otpResendCooldownRemaining = 0;
  private leadOtpExpiresAt = 0;
  private leadOtpResendAvailableAt = 0;
  private leadOtpTimerId: number | null = null;
  constructor(
    private router: ActivatedRoute,
    private receiptEntryService: ReceiptEntryService,
    private lmsService: LMSLeadService,
    private locationService: LocationMasterService,
    private storageService: StorageService,
    private itemService: ItemMasterService,
    private modalService: NgbModal,
    private navigation: Router,
    private loader: LoaderService,
    public toaster: ToastService,
    public prefixService: PrefixService,
    public ledgerService: LedgerMasterService,
    private menuAccess: MenuAccessService,
    private dealerService: DealerService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
  }

  async ngOnInit(): Promise<void> {
    this.loader.show();
    this.id = this.router.snapshot.paramMap.get('id');
    this.isEditMode = !!this.id;
    await this.getParties();
    await this.loadProducts();
    this.fetchLocations();
    this.getFinanciers();
    if (this.isEditMode) {
      await this.loadReceiptById(this.id);
    } else {
      this.formData.receiptDate = this.today;
    }
    this.loader.hide();
  }

  ngOnDestroy(): void {
    this.clearLeadOtpTimer();
  }




  loadReceiptById(id: number): Promise<any> {
    return new Promise((resolve) => {
      this.receiptEntryService.getReceiptById(id).subscribe({
        next: (res: ReceiptEntryEditModel) => {

          this.apiResponse = res;
          this.formData = {
            location: res.location,
            receiptNo: res.receiptNo,
            receiptDate: res.receiptDate ? res.receiptDate.split('T')[0] : '',
            saleType: res.saleType,
            bookingId: res.bookingId,
            partyName: res.partyName,
            financier: res.financier,
            productName: res.productCode,
            salesExecutive: res.salesExecutive,
            mobileNo: res.mobileNo,
            refNo: res.refNo,
            narration: res.narration,
            totalAmount: res.totalAmount,
            customerType: res.businessType
          };

          this.receiptDetails = res.receiptEntryDetail ? [...res.receiptEntryDetail] : [];
          this.mapEditDropdowns();
          this.onCustomerTypeChange();

          resolve(true);
        },
        error: (err) => {
          console.error(err);
          resolve(false);
        }
      });
    });

  }

  isValidLeadEmail(email: string | null | undefined): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email ?? '').trim());
  }

  isLeadOtpValid(): boolean {
    return /^\d{6}$/.test(this.leadEmailOtp);
  }

  onLeadOtpDigitInput(event: Event, index: number): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 6 - index);

    if (!digits) {
      this.leadOtpDigits[index] = '';
    } else {
      [...digits].forEach((digit, offset) => {
        this.leadOtpDigits[index + offset] = digit;
      });
    }

    input.value = this.leadOtpDigits[index];
    this.leadEmailOtp = this.leadOtpDigits.join('');

    if (digits) {
      this.focusLeadOtp(Math.min(index + digits.length, this.leadOtpDigits.length - 1));
    }
  }

  onLeadOtpPaste(event: ClipboardEvent, index: number): void {
    event.preventDefault();
    const digits = event.clipboardData?.getData('text').replace(/\D/g, '').slice(0, 6 - index) ?? '';
    if (!digits) {
      return;
    }

    [...digits].forEach((digit, offset) => {
      this.leadOtpDigits[index + offset] = digit;
    });
    this.leadEmailOtp = this.leadOtpDigits.join('');
    this.focusLeadOtp(Math.min(index + digits.length, this.leadOtpDigits.length - 1));
  }

  onLeadOtpKeydown(event: KeyboardEvent, index: number): void {
    if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      this.leadOtpDigits[index] = event.key;
      this.leadEmailOtp = this.leadOtpDigits.join('');
      this.focusLeadOtp(Math.min(index + 1, this.leadOtpDigits.length - 1));
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      if (this.leadOtpDigits[index]) {
        this.leadOtpDigits[index] = '';
      } else if (index > 0) {
        this.leadOtpDigits[index - 1] = '';
        this.focusLeadOtp(index - 1);
      }
      this.leadEmailOtp = this.leadOtpDigits.join('');
    } else if (event.key === 'Delete') {
      event.preventDefault();
      this.leadOtpDigits[index] = '';
      this.leadEmailOtp = this.leadOtpDigits.join('');
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      this.focusLeadOtp(index - 1);
    } else if (event.key === 'ArrowRight' && index < this.leadOtpDigits.length - 1) {
      event.preventDefault();
      this.focusLeadOtp(index + 1);
    }
  }

  private focusLeadOtp(index: number): void {
    setTimeout(() => document.getElementById(`leadOtpDigit${index}`)?.focus());
  }

  onLeadEmailChange(email: string): void {
    if (email.trim().toLowerCase() !== this.leadOtpEmail.toLowerCase()) {
      this.leadEmailVerified = false;
      this.leadAccepted = false;
    }
  }

  sendLeadEmailOtp(): void {
    this.requestLeadEmailOtp(false);
  }

  resendLeadEmailOtp(): void {
    if (this.otpResendCooldownRemaining > 0) {
      return;
    }

    this.requestLeadEmailOtp(true);
  }

  formatLeadOtpCountdown(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  private requestLeadEmailOtp(isResend: boolean): void {
    const email = this.leadResult?.email?.trim() ?? '';
    if (!this.leadResult || !this.isValidLeadEmail(email)) {
      this.toaster.show('Enter a valid email address first.', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }

    this.sendingLeadEmailOtp = true;
    this.receiptEntryService.sendLeadEmailOtp(this.leadResult.leadid, email).subscribe({
      next: () => {
        this.sendingLeadEmailOtp = false;
        this.leadEmailVerified = false;
        this.leadOtpEmail = email;
        this.leadEmailOtp = '';
        this.leadOtpDigits = ['', '', '', '', '', ''];
        this.leadOtpNeedsResend = false;
        this.startLeadOtpTimer();
        if (!isResend) {
          const modal = this.modalService.open(this.LeadEmailOtpModal, {
            centered: true,
            backdrop: 'static',
            size: 'sm'
          });
          modal.closed.subscribe(() => this.clearLeadOtpTimer());
          modal.dismissed.subscribe(() => this.clearLeadOtpTimer());
        }
        this.focusLeadOtp(0);
      },
      error: (err) => {
        this.sendingLeadEmailOtp = false;
        this.toaster.show(err?.error?.message || 'Unable to send the verification code. Try again.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  private startLeadOtpTimer(): void {
    this.clearLeadOtpTimer();
    const now = Date.now();
    this.leadOtpExpiresAt = now + 10 * 60 * 1000;
    this.leadOtpResendAvailableAt = now + 60 * 1000;
    this.updateLeadOtpTimer();
    this.leadOtpTimerId = window.setInterval(() => this.updateLeadOtpTimer(), 1000);
  }

  private updateLeadOtpTimer(): void {
    this.otpSecondsRemaining = Math.max(0, Math.ceil((this.leadOtpExpiresAt - Date.now()) / 1000));
    this.otpResendCooldownRemaining = Math.max(0, Math.ceil((this.leadOtpResendAvailableAt - Date.now()) / 1000));
    if (this.otpSecondsRemaining === 0 && this.otpResendCooldownRemaining === 0) {
      this.clearLeadOtpTimer();
    }
  }

  private clearLeadOtpTimer(): void {
    if (this.leadOtpTimerId !== null) {
      window.clearInterval(this.leadOtpTimerId);
      this.leadOtpTimerId = null;
    }
  }

  verifyLeadEmailOtp(modal: any): void {
    const otp = this.leadEmailOtp.trim();
    if (!this.isLeadOtpValid() || !this.leadResult) {
      this.toaster.show('Enter the 6-digit code sent to your email.', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }

    this.verifyingLeadEmailOtp = true;
    this.receiptEntryService.verifyLeadEmailOtp(this.leadResult!.leadid, this.leadOtpEmail, otp).subscribe({
      next: () => {
        this.verifyingLeadEmailOtp = false;
        this.leadEmailVerified = this.leadResult?.email?.trim().toLowerCase() === this.leadOtpEmail.toLowerCase();
        this.clearLeadOtpTimer();
        modal.close();
        if (this.leadEmailVerified) {
          this.toaster.show('Email verified successfully.', {
            classname: 'bg-success text-white',
            delay: 5000
          });
        } else {
          this.toaster.show('The email changed. Send a new verification code.', {
            classname: 'bg-warning text-white',
            delay: 5000
          });
        }
      },
      error: (err) => {
        this.verifyingLeadEmailOtp = false;
        const errorMessage = err?.error?.message ?? '';
        const needsNewCode = err?.status === 429 || /expired|request a new one/i.test(errorMessage);
        if (needsNewCode) {
          this.leadOtpNeedsResend = true;
        }
        this.toaster.show(
          needsNewCode
            ? 'This code can no longer be used. Resend a code to continue.'
            : errorMessage || 'The verification code is invalid or expired.',
          {
            classname: 'bg-danger text-white',
            delay: 5000
          }
        );
      }
    });
  }

  mapEditDropdowns() {
    if (!this.apiResponse) return;

    // Party
    if (this.apiResponse.saleType === 'Against Lead') {
      this.formData.partyName = this.apiResponse.partyName || '';
    } else if (this.parties.length) {

      let partyInfo = this.parties.find(p => p.ledgerCode === this.apiResponse.partyName)?.ledgerName || '';

      if (partyInfo === '')
        partyInfo = this.parties.find(p => p.ledgerName === this.apiResponse.partyName)?.ledgerName || '';

      this.formData.partyName = partyInfo;
    }


    // Financier
    if (this.financiers.length) {
      this.selectedFinancier =
        this.financiers.find(f => f.ledgerCode === this.apiResponse.financier)?.ledgerName || '';
    }

    // Product
    if (this.products.length && this.apiResponse.productCode) {
      this.selectedProductCode = this.apiResponse.productName;

      this.selectedProduct =
        this.products.find(p => p.itemcode === this.apiResponse.productCode) || null;
    }
  }


  loadProducts(grpId?: number, search?: string): Promise<any> {
    return new Promise((resolve) => {
      this.itemService.getItems(grpId ?? 6, search ?? '').subscribe(
        (res) => {
          this.products = res;
          resolve(res);
          // this.mapEditDropdowns(); // added
        },
        (err) => {
          resolve(true);
          console.error('Error fetching products', err);
        }
      );
    });
  }

  onProductChange(event: Event) {
    const selectedCode = (event.target as HTMLSelectElement).value;
    this.selectedProduct = this.products.find(p => p.itemcode === this.formData.productName) || null;
  }
  getFinanciers() {

    this.ledgerService.getLedgerByType('Financier').subscribe({
      next: (res) => {
        this.financiers = res;

        this.mapEditDropdowns(); //  added
      }
    });
  }

  getParties(): Promise<any> {
    return new Promise((resolve) => {
      this.ledgerService.getLedgerByType('Receipt').subscribe({
        next: (res) => {

          this.parties = res;
          this.onCustomerTypeChange();

          //  Fix mapping for edit mode
          if (this.apiResponse) {

            if (this.apiResponse.saleType === 'Receipt') {
              const match = this.parties.find(
                p => p.ledgerCode?.trim() === this.apiResponse.partyName?.trim()
              );

              if (match) {
                this.formData.partyName = match.ledgerCode; // IMPORTANT
              }
            } else {
              // Against Lead
              this.formData.partyName = this.apiResponse.partyName;
            }
          }
          resolve(true);
        }
      });
    });
  }

  fetchLocations(): void {
    this.getNextReceiptNo();
    const role = this.storageService.getRole().toLowerCase().trim();
    const isAdmin = role === 'admin' || role === 'superadmin';
    const dealerCode = this.storageService.getDealerCode().trim();
    const loadLocations = (dealerName?: string): void => {
      this.locationService.getLocationDropdownByDealerCode(isAdmin ? null : dealerCode).subscribe({
        next: (data: any[]) => {
          const normalize = (value: any) =>
            String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
          const dealerLocation = isAdmin
            ? data.filter(p => Number(p.locareaidno ?? p.Locareaidno ?? p.locareadidNo) === 1)
            : data.filter(p =>
                Number(p.locareaidno ?? p.Locareaidno ?? p.locareadidNo) === 1 &&
                String(p.dealercode ?? p.Dealercode ?? '').trim().toUpperCase() === dealerCode.toUpperCase() &&
                normalize(p.locname ?? p.Locname) === normalize(dealerName)
              ).slice(0, 1);

          this.locations = dealerLocation.map(p => ({
            locname: p.locname ?? p.Locname,
            locCode: p.loccode ?? p.Loccode,
            locareadidNo: Number(p.locareaidno ?? p.Locareaidno ?? p.locareadidNo)
          }));

          if (!isAdmin && this.locations.length === 0) {
            this.toaster.show(`No primary location matching dealer "${dealerName}" was found.`, {
              classname: 'bg-danger text-white',
              delay: 6000
            });
            return;
          }

          if (!this.isEditMode && this.locations.length > 0) {
            this.formData.location = this.locations[0].locname;
          }
        },
        error: (err) => {
          console.error('Error fetching locations', err);
        }
      });
    };

    if (isAdmin) {
      loadLocations();
      return;
    }

    this.dealerService.getByDealerCode(dealerCode).subscribe({
      next: (response: any) => {
        const dealerName = response?.data?.compname ?? response?.data?.Compname;
        if (!dealerName) {
          this.toaster.show('Unable to identify the logged-in dealer location.', {
            classname: 'bg-danger text-white',
            delay: 6000
          });
          return;
        }
        loadLocations(dealerName);
      },
      error: (err) => {
        console.error('Error fetching logged-in dealer details', err);
        this.toaster.show('Unable to identify the logged-in dealer location.', {
          classname: 'bg-danger text-white',
          delay: 6000
        });
      }
    });
  }
  getNextReceiptNo() {

    const dealerCode = this.storageService.getDealerCode();
    this.prefixService.getPrefixByDealerByModule(dealerCode, 'receipt_entry').subscribe({
      next: (data) => {
        this.nextReceiptNo = data;
      }
    });
  }

  get receiptNo() {
    return this.isEditMode ? this.formData.receiptNo : this.nextReceiptNo;
  }

  set receiptNo(value: string) {
    if (this.isEditMode) {
      this.formData.receiptNo = value;
    } else {
      this.nextReceiptNo = value;
    }
  }

  onSaleTypeChange() {
    if (this.formData.saleType === 'Against Lead') {
      this.leadAccepted = false;
      this.leadEmailVerified = false;
      this.leadResult = null;
      if (!this.isEditMode) {
        this.formData.customerType = 'b2c';
      }
      this.onCustomerTypeChange(); // Filter parties

      this.openLeadSearchModal();
    } else {
      this.formData.customerType = 'b2c';
      this.formData.partyName = '';
      this.formData.bookingId = '';
      this.leadResult = null;
      this.formData.email = '';
      this.leadOtpEmail = '';
      this.leadAccepted = false;
      this.leadEmailVerified = false;
    }
  }


  openLeadSearchModal() {
    this.modalService.open(this.ReceiptEntryModal, { size: 'lg', backdrop: 'static' });
  }


  searchLead() {
    if (this.searchType === 'Mobile No' && this.isSearchMobileInvalid) {
      return;
    }
    let mobileNo: string | null = null;
    let bookingId: string | null = null;

    // Input handling
    if (this.searchType === 'Mobile No') {
      mobileNo = this.searchText.trim();

      if (!mobileNo) {
        this.toaster.show('Please enter mobile number!', {
          classname: 'bg-warning text-white',
          delay: 5000
        });
        return;
      }

    } else if (this.searchType === 'Booking Id') {
      const id = Number(this.searchText);

      if (isNaN(id)) {
        this.toaster.show('Please enter booking id!', {
          classname: 'bg-warning text-white',
          delay: 5000
        });
        return;
      }

      bookingId = id.toString();
    }

    const bookingIdNumber = bookingId ? Number(bookingId) : null;
    this.leadResult = null;
    this.leadEmailVerified = false;
    this.leadAccepted = false;
    const dealerCode = this.storageService.getDealerCode();
    this.loader.show();
    // Check duplicate receipt
    this.receiptEntryService.checkReceiptExist(mobileNo, bookingId, this.formData.saleType, dealerCode).subscribe({
      next: (exists: boolean) => {
        if (exists) {
          this.loader.hide();
          this.leadResult = null;
          this.disableSave = true;
          this.toaster.show('Receipt already exists for this Mobile No / Booking ID!', {
            classname: 'bg-danger text-white',
            delay: 5000
          });

          return;
        }

        //  MAIN API CALL
        this.lmsService.getLeadByMobileOrBooking(mobileNo, bookingIdNumber)
          .subscribe({
            next: (res) => {

              this.loader.hide();

              this.leadResult = res?.lead || null;
              this.leadEmailVerified = false;
              this.leadAccepted = false;
              this.leadEmailOtp = '';

              if (!res?.lead) {
                this.toaster.show('No record found for the given Mobile No / Booking ID!', {
                  classname: 'bg-warning text-white',
                  delay: 5000
                });
                return;
              }

              if (res.isNew) {
                this.formData.partyName = res.lead?.name || '';
                this.formData.mobileNo = res.lead?.mobile || res.lead?.mobileNumber || '';
                this.toaster.show('Please complete Ledger', {
                  classname: 'bg-success text-white',
                  delay: 5000
                });
              }
            },
            error: () => {
              this.loader.hide();

              this.toaster.show('Record not found', {
                classname: 'bg-danger text-white',
                delay: 5000
              });
            }
          });
      },

      error: (err) => {
        this.loader.hide();
        console.error(err);

        this.toaster.show('Something went wrong', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }


  approveLead(modal: any) {
    if (!this.leadResult) {
      this.toaster.show('No lead selected to approve!', {
        classname: 'bg-warning text-white',
        delay: 5000
      }); return;
    }
    if (!this.leadEmailVerified || !this.isValidLeadEmail(this.leadResult.email)) {
      this.toaster.show('Verify a valid email address before accepting this lead.', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }
    this.formData.bookingId = this.leadResult.leadid?.toString() || '';
    this.formData.partyName = this.leadResult.name || '';
    this.formData.mobileNo = this.leadResult.mobile || '';
    this.formData.email = this.leadResult.email || '';
    this.formData.pinCode = this.leadResult.pincode ?? null;
    this.model = this.leadResult.model || '';
    this.leadAccepted = true;
    modal.close();

    // Open Customer Ledger
    const modalRef = this.modalService.open(CustomerLedger, {
      size: 'lg',
      backdrop: 'static'
    });

    modalRef.componentInstance.defaultLedgerType = 'Party';
    modalRef.componentInstance.leadData = this.leadResult;
    modalRef.componentInstance.fromReceiptEntry = true;

    modalRef.result.then((ledgerId) => {
      if (ledgerId) {
        this.getParties();
      }
    }).catch(() => { });

  }



  resetForm() {
    this.formData.selectedLocation = '';
    this.selectedSaleType = 'Receipt';
    this.formData.bookingId = '';
    this.formData.partyName = '';
    this.formData.selectedFinancier = '';
    this.formData.selectedSalesExecutive = '';
    this.formData.selectedProduct = "";
    this.formData.selectedReceiptType = '';
    this.formData.refNo = '';
    this.formData.totalAmount = 0.00;
    this.formData.narration = '';
    this.formData.mobileNo = '';
    this.formData.receiptDate = this.today;
  }

  onCustomerTypeChange() {

    if (this.formData.customerType === 'b2b') {
      this.filteredParties = this.parties.filter(
        p => p.ledgerType === 'Institutional'
      );
    } else {
      this.filteredParties = this.parties.filter(
        p => p.ledgerType !== 'Institutional'
      );
    }

  }



  onSubmit(receiptForm: any) {
    if (this.formData.saleType === 'Against Lead' && !this.leadAccepted) {
      this.toaster.show('Verify the lead email and accept the lead before saving this receipt.', {
        classname: 'bg-warning text-white',
        delay: 5000
      });
      return;
    }
    this.disableSave = true;
    this.loader.show();
    if (!receiptForm.valid) {
      Object.keys(receiptForm.controls).forEach(field => {
        receiptForm.controls[field].markAsTouched({ onlySelf: true });
      });
      this.disableSave = false;
      this.loader.hide();
      return;
    }

    const payload: ReceiptEntryAddViewModel = {
      dealerCode: this.storageService.getDealerCode(),
      location: this.formData.location,
      receiptNo: this.formData.receiptNo || this.nextReceiptNo,
      saleType: this.formData.saleType,
      bookingId: this.formData.bookingId,
      leadId: this.formData.saleType === 'Against Lead' ? this.leadResult?.leadid : undefined,
      leadEmail: this.formData.saleType === 'Against Lead' ? this.formData.email : undefined,
      partyName: this.formData.partyName,
      financier: this.formData.financier,
      productCode: this.formData.productName || '',
      salesExecutive: this.formData.salesExecutive,
      receiptType: this.formData.receiptType,
      mobileNo: this.formData.mobileNo,
      billDate: this.formData.receiptDate,
      billNo: '',
      refNo: this.formData.refNo,
      narration: this.formData.narration,
      businessType: this.formData.customerType,
      totalAmount: this.getReceiptTotal(),

      receiptEntryDetail: this.receiptDetails.map((x, index) => ({
        lineItemNo: index + 1,
        amount: Number(x.amount),
        receiptType: x.receiptType,
        lineDate: x.instDate
      }))
    };
    if (this.isEditMode && this.id) {
      this.disableSave = false;
      this.loader.hide();
      this.receiptEntryService.updateReceipt(this.id, payload).subscribe({
        next: () => {
          this.toaster.show('Receipt updated successfully!', {
            classname: 'bg-success text-white',
            delay: 5000
          });
          this.navigation.navigate(['/receipt-entry']);
        },
        error: (err) => {
          this.loader.hide();
          this.disableSave = false;
          console.error(err);
          this.toaster.show('Failed to update the receipt!', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      });
    } else {
      this.receiptEntryService.addReceiptEntry(payload).subscribe({
        next: (res) => {
          this.loader.hide();
          this.toaster.show('Receipt added successfully!', {
            classname: 'bg-success text-white',
            delay: 5000
          });
          this.resetForm();
          this.navigation.navigate(['/receipt-entry']);
        },
        error: (err) => {
          this.loader.hide();
          this.disableSave = false;
          console.error(err);
          this.toaster.show(err?.error?.message || 'Failed to add receipt!', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      });
    }

  }

  onCancel() {
    this.navigation.navigate(['/receipt-entry']);

  }

  backToList() {
    this.navigation.navigate(['/receipt-entry']);
  }

  openCustomerLedgerAdd(type: string) {

    const modalRef = this.modalService.open(CustomerLedger, {
      size: 'lg',
      backdrop: 'static'
    });

    modalRef.componentInstance.defaultLedgerType = type;
    modalRef.componentInstance.fromReceiptEntry = true;


    modalRef.result.then((newId) => {
      if (newId) {

        this.ledgerService.getLedgerByType(type).subscribe({
          next: (res) => {

            if (type === 'Financier') {
              this.financiers = [...res];
            } else {
              this.parties = [...res];
            }

            // Auto select newly added
            const added = res.find((x: any) => x.id === newId);

            if (added) {
              if (type === 'Financier') {
                this.formData.financier = added.ledgerName;
                this.selectedFinancier = added.ledgerName;
              } else {
                this.formData.partyName = added.ledgerName;
                this.selectedParty = added.ledgerName;
              }
            }
          }
        });
      }
    }).catch(() => { });
  }
  sanitizeMobile(event: any) {
    let value = event.target.value;

    value = value.replace(/[^0-9]/g, '');

    value = value.slice(0, 10);

    event.target.value = value;
    this.formData.mobileNumber = value;
  }
  onSearchInput(event: any) {
    if (this.searchType === 'Mobile No') {
      this.sanitizeMobile(event); // reuse existing function

      // validate AFTER sanitize
      const value = event.target.value;
      this.isSearchMobileInvalid = value.length !== 10;
      this.searchText = value;
    } else {
      this.searchText = event.target.value;
      this.isSearchMobileInvalid = false;
    }
  }

  filterPartyList() {

    const search = (this.formData.partyName || '').toLowerCase();

    this.filteredParties = this.parties.filter((x: any) =>
      x.ledgerName.toLowerCase().includes(search)
    );

    this.showPartyDropdown = true;
  }

  selectParty(party: any) {
    this.formData.partyName = party.ledgerName;
    this.formData.mobileNo = party.mobileNumber;
    this.formData.partyCode = party.ledgerCode;
    this.formData.partyState = party.stateName;
    this.showPartyDropdown = false;
    this.checkNo(this.formData.mobileNo);

  }


  isPartyValid(): boolean {
    return this.parties.some(
      (x: any) => x.ledgerName?.toLowerCase() === this.formData.partyName?.toLowerCase());
  }

  deleteReceiptRow(index: number) {
    this.receiptDetails.splice(index, 1);
  }
  getReceiptTotal(): number {
    return this.receiptDetails.reduce((sum, x) => sum + Number(x.amount || 0), 0);
  }

  addReceiptRow() {

    const row = {
      receiptType: this.receiptRow.receiptType,
      amount: this.receiptRow.amount,
      instType: this.receiptRow.instType,
      instNo: this.receiptRow.instNo,
      lineDate: this.receiptRow.lineDate,
      bankName: this.receiptRow.bankName,
      refNo: this.receiptRow.refNo
    };

    // UPDATE MODE
    if (this.isRowEditMode && this.editingRowIndex !== null) {
      this.receiptDetails[this.editingRowIndex] = row;

      this.isRowEditMode = false;
      this.editingRowIndex = null;
    }
    // ADD MODE
    else {
      this.receiptDetails.push(row);
    }

    this.resetReceiptRow();
  }
  editReceiptRow(index: number) {
    const row = this.receiptDetails[index];

    this.receiptRow = {
      ...row,
      lineDate: row.lineDate
        ? row.lineDate.split('T')[0]
        : this.today
    };

    this.isRowEditMode = true;
    this.editingRowIndex = index;
  }
  resetReceiptRow() {
    this.receiptRow = {
      receiptType: '',
      amount: 0,
      refNo: '',
      instType: '',
      instNo: '',
      lineDate: this.today,
      bankName: ''
    };
  }
  checkNo(mobileNo: string) {
    const dealerCode = this.storageService.getDealerCode();
    this.receiptEntryService.checkReceiptExist(mobileNo, null, this.formData.saleType, dealerCode).subscribe({
      next: (exists: boolean) => {

        if (exists) {
          this.loader.hide();
          this.leadResult = null;

          this.toaster.show(
            'Receipt already exists for this Mobile No / Booking ID!',
            {
              classname: 'bg-danger text-white',
              delay: 5000
            }
          );

          return;
        }

      },
      error: (err) => {
        this.loader.hide();
        console.error(err);

        this.toaster.show('Something went wrong', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

}