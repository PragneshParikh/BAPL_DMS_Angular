import { SearchSelect } from '../../shared/search-select/search-select';
//BAPL_DMS_Angular\src\app\components\ebw-reports\ebw-reports.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { NgbPagination, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ActivatedRoute, Router } from '@angular/router';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { StorageService } from '../../core/services/storage';
import { DealerService } from '../../core/services/dealer-service';
import { EbwInvoiceService } from '../../core/services/ebw-invoice-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { getDefaultDateRange } from '../../shared/date-range';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-ebw-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPagination, NgbTooltip, SearchSelect],
  templateUrl: './ebw-reports.html',
  styleUrl: './ebw-reports.scss',
})
export class EBWReports implements OnInit {
  @ViewChild('ebwFilterForm') ebwFilterForm!: NgForm;

  page = 1;
  pageSize = 10;

  dealerCode: string = '';
  isSuperAdmin: boolean = false;

  dealerList: any[] = [];
  gridData: any[] = [];

  readonly EBW_REPORT_SUBMENU_ID = 111;
  canDownload = false;

  filterFormData: any = {
    selectedDealerCode: '',
    fromDate: '',
    toDate: '',
  };

  focusedInvoiceNo: string | null = null;

  constructor(
    private loader: LoaderService,
    private dealerMasterService: DealerService,
    private ebwInvoiceService: EbwInvoiceService,
    private toast: ToastService,
    private storageService: StorageService,
    private router: Router,
    private route: ActivatedRoute,
    private menuAccess: MenuAccessService   // ADDED
  ) {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
      this.filterFormData.selectedDealerCode = this.dealerCode;
    }

    this.canDownload = this.menuAccess.canDownload(this.EBW_REPORT_SUBMENU_ID);   // ADDED

    this.initDefaultDates();
  }

  /**
   * Navigates to the real EBW Invoice edit page for this row's header.
   * FIXED — row.id was previously undefined because the backend report
   * projection never included the header's Id. Now it does (HeaderId → id).
   */
  openInvoice(row: any) {
    if (!row.id) {
      this.toast.show('Unable to open this invoice — missing reference.', {
        classname: 'bg-warning text-white',
        delay: 5000,
      });
      return;
    }
    this.router.navigate(['/ebw-invoice', row.id]);
  }

  ngOnInit(): void {
    this.getDealerList();

    this.route.queryParams.subscribe((params) => {
      this.focusedInvoiceNo = params['invoiceNo'] || null;
    });
  }

  initDefaultDates() {
    Object.assign(this.filterFormData, getDefaultDateRange());
  }

  getDealerList() {
    this.loader.show();
    this.dealerMasterService.getDealerDropdown(this.dealerCode).pipe(timeout(15000)).subscribe({
      next: (res) => {
        this.loader.hide();
        this.dealerList = res.data;

        if (!this.dealerCode) {
          this.dealerList.unshift({ dealerCode: 'ALL', dealerName: 'All' });
          this.filterFormData.selectedDealerCode = 'ALL';
        }

        this.getEbwReportDetails();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show('Something went wrong.', { classname: 'bg-danger text-white', delay: 5000 });
      },
    });
  }

  /**
   * Reads directly from EbwInvoiceHeader/Detail via the backend report
   * endpoint. FIXED — now includes `id` (from the backend's HeaderId) so
   * openInvoice() can navigate to the correct invoice.
   */
  getEbwReportDetails() {
    this.loader.show();

    const dealerCode = this.filterFormData.selectedDealerCode === 'ALL' ? undefined : this.filterFormData.selectedDealerCode;

    this.ebwInvoiceService.getReportData(
      dealerCode,
      this.filterFormData.fromDate,
      this.filterFormData.toDate
    ).pipe(timeout(15000)).subscribe({
      next: (res: any) => {
        const rows: any[] = res.data || [];

        const filtered = this.focusedInvoiceNo
          ? rows.filter((r) => String(r.invoiceNo) === this.focusedInvoiceNo)
          : rows;

        this.gridData = filtered.map((r) => ({
          id: r.headerId,   // FIXED — now populated from backend's HeaderId
          dealerCode: r.dealerCode,
          locationCode: r.locationCode,
          locationName: r.locationName || '—',
          invoiceNo: r.invoiceNo,
          invoiceDate: r.invoiceDate,
          receivedDate: r.receivedDate,
          modelName: r.modelName || '—',
          chassisNo: r.chassisNo || '—',
          partNo: r.partNo,
          itemdesc: r.itemDesc,
          serialNo: r.serialNo || '—',
          rBillNo: r.rBillNo || '—',
          rBillDate: r.rBillDate,
          partyName: r.partyName || '—',
          partyState: r.partyState || '—',
        }));

        this.loader.hide();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show('Something went wrong.', { classname: 'bg-danger text-white', delay: 5000 });
      },
    });
  }

  onPageChange(page: number) {
    this.page = page;
  }

  onFilterRecords() {
    if (this.ebwFilterForm.invalid) {
      this.ebwFilterForm.control.markAllAsTouched();
      return;
    }

    this.getEbwReportDetails();
  }

  resetForm() {
    this.focusedInvoiceNo = null;
    this.filterFormData = {
      selectedDealerCode: this.isSuperAdmin ? 'ALL' : this.dealerCode,
      fromDate: '',
      toDate: '',
    };
    this.initDefaultDates();
    this.ebwFilterForm.control.markAsUntouched();
    this.getEbwReportDetails();
  }

  clearFocusedInvoice() {
    this.focusedInvoiceNo = null;
    this.getEbwReportDetails();
  }

  onPageSizeChange() {
    this.page = 1;
  }

  downloadExcel() {
    this.toast.show('Excel export not yet available for EBW report.', {
      classname: 'bg-warning text-white',
      delay: 5000,
    });
  }
}