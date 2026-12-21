// src\app\components\part-inward\part-inward-list\part-inward-list.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, viewChild } from '@angular/core';
import { FormsModule, NgForm, ReactiveFormsModule } from '@angular/forms';
import { NgbPagination, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { LoaderService } from '../../../core/services/loader';
import { PartsInwardService } from '../../../core/services/partsinwardservice';
import { error } from 'console';
import { ToastService } from '../../../shared/toaster/toast-service';
import { StorageService } from '../../../core/services/storage';
import { DealerService } from '../../../core/services/dealer-service';
import { Router } from '@angular/router';
import { MenuAccessService } from '../../../core/services/menu-access.service';
@Component({
  selector: 'app-part-inward-list',
  imports: [CommonModule, ReactiveFormsModule, FormsModule, NgbPagination, NgbTooltip],
  templateUrl: './part-inward-list.html',
  styleUrl: './part-inward-list.scss',
})
export class PartInwardList implements OnInit {
  @ViewChild('partInwardfilterForm') partInwardfilterForm!: NgForm;

  page = 1;
  pageSize = 10;
  collectionSize = 0;
  readonly SUBMENU_ID = 99;
  canDownload = false;

  isAdminOrSuperAdmin: boolean = false;
  // deleteInvoiceNo: string = '';
  selectedInvoiceNos = new Set<string>();
  deletingSelected: boolean = false;
  // deletingInvoice: boolean = false;

  dealerCode: string = '';
  isSuperAdmin: boolean = false;

  dealerList: any[] = [];
  partsInwardData: any[] = [];

  filterFormData: any = {
    selectedDealerCode: '',
    fromDate: '',
    toDate: '',
  }

  constructor(
    private loader: LoaderService,
    private partsInwardService: PartsInwardService,
    private dealerMasterService: DealerService,
    private toast: ToastService,
    private storageService: StorageService,
    private router: Router,
    private menuAccess: MenuAccessService   // ADDED
  ) {
    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }

    // const user = this.storageService.getUser?.() || JSON.parse(localStorage.getItem('currentUser') || '{}');
    // const roles: string[] = Array.isArray(user?.roles) && user.roles.length
    //   ? user.roles
    //   : (user?.role ? [user.role] : []);

    // this.isAdminOrSuperAdmin =
    //   this.isSuperAdmin ||
    //   !!user?.employeeCode ||
    //   roles.some((r: string) =>
    //     ['superadmin', 'admin', 'administrator'].includes((r || '').toString().trim().toLowerCase())
    //   );

    const user = this.storageService.getUser?.() || JSON.parse(localStorage.getItem('currentUser') || '{}');
    const roles: string[] = Array.isArray(user?.roles) && user.roles.length
      ? user.roles
      : (user?.role ? [user.role] : []);

    this.isAdminOrSuperAdmin =
      this.isSuperAdmin ||
      !!user?.employeeCode ||
      roles.some((r: string) =>
        ['superadmin', 'admin', 'administrator'].includes((r || '').toString().trim().toLowerCase())
      );

    this.initDefaultDates();

    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);   // ADDED
}

  ngOnInit(): void {
    this.getDealerList();
  }

  initDefaultDates() {
    const to = new Date();
    const from = new Date(to.getFullYear(), to.getMonth(), 1);
    this.filterFormData.toDate = to.toISOString().split('T')[0];
    this.filterFormData.fromDate = from.toISOString().split('T')[0];
  }

  getDealerList() {
    this.loader.show();
    this.dealerMasterService.getDealerDropdown(this.dealerCode).subscribe({
      next: (res) => {
        this.loader.hide();
        this.dealerList = res.data;

        if (!this.dealerCode) {
          this.dealerList.unshift({ dealerCode: 'ALL', dealerName: 'All' });
        }

        this.filterFormData.selectedDealerCode = this.dealerCode || 'ALL';
        this.getPartsInwardDetails();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    })
  }

  getPartsInwardDetails() {
    this.loader.show();
    const dealerCode = this.filterFormData.selectedDealerCode === 'ALL' ? null : this.filterFormData.selectedDealerCode;
    const fromDate = new Date(this.filterFormData.fromDate);
    const toDate = new Date(this.filterFormData.toDate);

    this.partsInwardService.getInwardDetailsByDealer(this.page, this.pageSize, fromDate, toDate, dealerCode).subscribe({
      next: (res) => {
        this.loader.hide();
        // ADDED: ensure descending order by invoice date, newest first
        this.partsInwardData = (res || []).sort(
          (a: any, b: any) => new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime()
        );
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show("Something went wrong.", { classname: 'bg-danger text-white', delay: 5000 });
      }
    })
  }

  onPageChange(page: number) {
    this.page = page;
    this.getPartsInwardDetails();
  }

  onPageSizeChange() {
    this.page = 1;
    this.getPartsInwardDetails();
  }

 goToInvoice(item: any): void {

  console.log('========== PART INWARD DOUBLE CLICK ==========');
  console.log('Selected row:', item);
  console.log('Invoice No:', item?.invoiceNo);

  const invoiceNo = item?.invoiceNo?.toString().trim();

  if (!invoiceNo) {
    console.error('Invoice number is missing from selected row:', item);

    this.toast.show(
      'Invoice number not found for this record.',
      {
        classname: 'bg-danger text-white',
        delay: 4000
      }
    );

    return;
  }

  const value = `${Date.now()}|${invoiceNo}`;
  const encClaim = btoa(value);

  console.log('Invoice No:', invoiceNo);
  console.log('Encoded value:', encClaim);
  console.log('Navigating to Part Inward:', [
    '/parts-inward',
    encClaim
  ]);

  this.router.navigate([
    '/parts-inward',
    encClaim
  ]).then(success => {

    console.log('Navigation success:', success);

    if (!success) {
      this.toast.show(
        'Unable to open Part Inward details.',
        {
          classname: 'bg-danger text-white',
          delay: 4000
        }
      );
    }

  }).catch(error => {

    console.error('Navigation error:', error);

    this.toast.show(
      'Error opening Part Inward details.',
      {
        classname: 'bg-danger text-white',
        delay: 4000
      }
    );

  });
}

  resetForm() {
    this.filterFormData = {
      selectedDealerCode: this.dealerCode || 'ALL',
      fromDate: '',
      toDate: '',
    }
    this.initDefaultDates();
    this.partInwardfilterForm.control.markAsUntouched();
    this.page = 1;
    this.getPartsInwardDetails();
  }

  onFilterRecords() {
    if (this.partInwardfilterForm.invalid) {
      this.partInwardfilterForm.control.markAllAsTouched();
      return
    }

    this.page = 1;
    this.getPartsInwardDetails();
  }

  downloadExcel() {
    this.loader.show();

    const dealerCode = this.filterFormData.selectedDealerCode === 'ALL' ? null : this.filterFormData.selectedDealerCode;
    const fromDate = new Date(this.filterFormData.fromDate);
    const toDate = new Date(this.filterFormData.toDate);

    this.partsInwardService.getExcelDownload(fromDate, toDate, dealerCode).subscribe({
      next: (data: Blob) => {
        const blob = new Blob([data], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const downloadURL = window.URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = downloadURL;
        link.download = 'PartsInwardList.xlsx';

        document.body.appendChild(link);
        link.click();

        document.body.removeChild(link);
        window.URL.revokeObjectURL(downloadURL);
      },
      error: (err) => {
        console.error(err);
        this.toast.show('Failed to download file', { classname: 'bg-danger text-white', delay: 5000 });
      },
      complete: () => {
        this.loader.hide();
      }
    });
  }

  // onDeletePartInvoice(): void {
  //   const invoiceNo = (this.deleteInvoiceNo || '').trim();
  //   if (!invoiceNo || this.deletingInvoice) {
  //     return;
  //   }

  //   this.deletingInvoice = true;
  //   this.loader.show();

  //   this.partsInwardService.deleteInvoice(invoiceNo).subscribe({
  //     next: (res: any) => {
  //       this.deletingInvoice = false;
  //       this.loader.hide();

  //       const isValid = res?.valid === true || res?.Valid === true;
  //       const message = res?.description || res?.Description || res?.message;

  //       if (isValid) {
  //         this.deleteInvoiceNo = '';
  //         this.toast.show(message || `Invoice ${invoiceNo} deleted successfully.`, {
  //           classname: 'bg-success text-white',
  //           delay: 4000
  //         });
  //         if (this.partInwardfilterForm?.valid) {
  //           this.getPartsInwardDetails();
  //         }
  //       } else {
  //         this.toast.show(message || 'Part already sold for this invoice. Cannot delete.', {
  //           classname: 'bg-danger text-white',
  //           delay: 5000
  //         });
  //       }
  //     },
  //     error: (err: any) => {
  //       this.deletingInvoice = false;
  //       this.loader.hide();

  //       const message =
  //         err?.error?.description ||
  //         err?.error?.Description ||
  //         err?.error?.message ||
  //         'Failed to delete part invoice.';

  //       this.toast.show(message, {
  //         classname: 'bg-danger text-white',
  //         delay: 5000
  //       });
  //     }
  //   });
  // }

  isRowSold(item: any): boolean {
    return Boolean(item?.isSold || item?.IsSold);
  }

  isSelected(item: any): boolean {
    return !!item?.invoiceNo && this.selectedInvoiceNos.has(item.invoiceNo);
  }

  toggleRowSelection(item: any, event: any): void {
    if (this.isRowSold(item) || !item?.invoiceNo) return;
    if (event?.target?.checked) {
      this.selectedInvoiceNos.add(item.invoiceNo);
    } else {
      this.selectedInvoiceNos.delete(item.invoiceNo);
    }
  }

  toggleSelectAll(event: any): void {
    const checked = !!event?.target?.checked;
    this.selectedInvoiceNos.clear();
    if (checked) {
      for (const item of this.partsInwardData || []) {
        if (!this.isRowSold(item) && item?.invoiceNo) {
          this.selectedInvoiceNos.add(item.invoiceNo);
        }
      }
    }
  }

  get allUnsoldSelected(): boolean {
    const unsold = (this.partsInwardData || []).filter(x => !this.isRowSold(x) && x?.invoiceNo);
    return unsold.length > 0 && unsold.every(x => this.selectedInvoiceNos.has(x.invoiceNo));
  }

  deleteSelectedInvoices(): void {
    const list = Array.from(this.selectedInvoiceNos);
    if (!list.length || this.deletingSelected) return;

    this.deletingSelected = true;
    this.loader.show();

    this.partsInwardService.deleteSelectedInvoices(list, false).subscribe({
      next: (res: any) => {
        this.deletingSelected = false;
        this.loader.hide();

        const ok = res?.valid === true || res?.Valid === true;
        const msg = res?.description || res?.Description || res?.message;

        if (ok) {
          this.partsInwardData = (this.partsInwardData || []).filter(
            x => !list.includes(x.invoiceNo)
          );
          this.selectedInvoiceNos.clear();
          this.toast.show(msg || 'Selected invoice(s) deleted successfully.', {
            classname: 'bg-success text-white',
            delay: 4000
          });
        } else {
          this.toast.show(msg || 'Cannot delete sold invoice(s).', {
            classname: 'bg-danger text-white',
            delay: 5000
          });
        }
      },
      error: (err: any) => {
        this.deletingSelected = false;
        this.loader.hide();
        this.toast.show(
          err?.error?.description || err?.error?.message || 'Error deleting selected invoices.',
          { classname: 'bg-danger text-white', delay: 5000 }
        );
      }
    });
  }
}
