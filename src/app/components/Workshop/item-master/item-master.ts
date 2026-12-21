//src\app\components\Workshop\item-master\item-master.ts
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ItemMasterService } from '../../../core/services/item-master-service';
import { NgbHighlight, NgbModal, NgbPaginationModule, NgbTooltip, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { LoaderService } from '../../../core/services/loader';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DurationTypes } from '../../../constant';
import { ToastService } from '../../../shared/toaster/toast-service';
import { StorageService } from '../../../core/services/storage';
import { LedgerMasterService } from '../../../core/services/ledger-master';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchDebouncer } from '../../../shared/search/table-search';

@Component({
  selector: 'app-item-master',
  imports: [CommonModule, NgbHighlight, NgbPaginationModule, NgbTooltipModule, ReactiveFormsModule, FormsModule],
  templateUrl: './item-master.html',
  styleUrl: './item-master.scss',
})
export class ItemMaster implements OnInit {

  @ViewChild('importFileInput') importFileInput!: ElementRef<HTMLInputElement>;

  durationTypes = DurationTypes;

  griddata: any[] = [];
  filteredData: any[] = [];
  pagedData: any[] = [];

  searchTerm: string = '';
  private searchDebounce = new SearchDebouncer(200);   // search runs as you type (one request per pause)
  selectedItem: any;

  readonly SUBMENU_ID = 5;
  canCreate = false;
  canEdit = false;
  canEditSelectedItem = false;
  canDownload = false;
  isDealer = false;
  isSelectedItemOwner = false;
  private currentUserId = '';
  private readonly updatingItemIds = new Set<number>();

  // pagination
  page = 1;
  pageSize = 10;
  collectionSize = 0;

  // sorting
  sortColumn: string = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  groupId = 1; // static group id
  supplierlist: any[]=[];
  isSuperAdmin: boolean;

  constructor(
    private itemService: ItemMasterService,
    private loader: LoaderService,
    private modalService: NgbModal,
    private toaster: ToastService,
    private ledgerservice: LedgerMasterService,
    private storageService: StorageService,
    private menuAccess: MenuAccessService
  ) { }

  ngOnInit() {
    const role = (this.storageService.getRole() || '').trim().toLowerCase().replace(/\s+/g, '');
    this.isSuperAdmin = role === 'superadmin';
    this.isDealer = role === 'dealer';
    this.currentUserId = String(this.storageService.getUserId() ?? '').trim();
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    this.loadItems();
    this.loadsuplier();
  }

  //  API CALL
  loadItems(search?: string) {
    this.loader.show();

    this.itemService.getItems(this.groupId, this.searchTerm).subscribe({
      next: (res: any) => {
        this.griddata = res;
        this.filteredData = [...this.griddata];
        this.collectionSize = this.filteredData.length;

        this.refreshTable();
        this.loader.hide();
      },
      error: (err) => {
        console.error(err);
        this.loader.hide();
      }

    });

  }

  loadsuplier() {

    const dealerCode = this.storageService.getDealerCode();

    this.ledgerservice.getSupplierLedgers(dealerCode).subscribe({
      next: (res: any) => {

        this.supplierlist = res;

      },
      error: (err) => {
        console.error(err);
      }
    })

  }

  //  SEARCH
  searchItems(event: any) {
    this.searchTerm = event.target.value || '';
    this.searchDebounce.run(() => {
      this.page = 1;
      this.loadItems(this.searchTerm);
    });
  }

  // pagination
  pageChange(page: number) {
    this.page = page;
    this.refreshTable();
  }

  // download excel
  downloadItemMasterExcel() {

    this.itemService.downloadItemMasterExcel().subscribe((response: Blob) => {

      const blob = new Blob([response], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'ItemMasterList.xlsx';

      link.click();

      window.URL.revokeObjectURL(url);

    });

  }

  // ===============================
  // Excel Import
  // ===============================

  // Opens the hidden file picker; the actual import happens in onImportFileSelected
  // once the user has chosen a file.
  triggerImportFileInput(): void {
    this.importFileInput.nativeElement.click();
  }

  onImportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.loader.show();

    this.itemService.importItemMasterExcel(file).subscribe({
      next: (res: any) => {
        this.loader.hide();
        input.value = ''; // reset so selecting the same file again still fires a change event

        const summary = res?.data;
        const message = summary
          ? `Import complete: ${summary.insertedCount} added, ${summary.updatedCount} updated, ${summary.failedCount} failed.`
          : 'Item data imported successfully';

        this.toaster.show(message, {
          classname: summary?.failedCount ? 'bg-warning text-dark' : 'bg-success text-light',
          delay: 5000
        });

        this.loadItems();
      },
      error: (err) => {
        this.loader.hide();
        input.value = '';
        console.error(err);

        this.toaster.show('Failed to import item data!', {
          classname: 'bg-danger text-light',
          delay: 5000
        });
      }
    });
  }

  // sorting
  sort(column: string) {

    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.filteredData.sort((a, b) => {

      let valueA = a[column];
      let valueB = b[column];

      if (valueA == null) valueA = '';
      if (valueB == null) valueB = '';

      const result = valueA > valueB ? 1 : valueA < valueB ? -1 : 0;

      return this.sortDirection === 'asc' ? result : -result;

    });

    this.page = 1;
    this.refreshTable();

  }

  refreshTable() {

    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.pagedData = this.filteredData.slice(start, end);

  }

  openDetails(modal: any, item: any) {
    this.isSelectedItemOwner = this.isItemCreatedByCurrentUser(item);
    this.canEditSelectedItem = this.canEditItem(item);

    // this.selectedItem = this.canEditSelectedItem
    //   ? {
    //       ...item,
    //       itemtype: 4,
    //       iselectric: true,
    //       uom: 56,
    //       custprice: 120,
    //       sgst: 2.5,
    //       cgst: 2.5,
    //       igst: 5,
    //       ugst: 2.5
    //     }
    //   : { ...item };
    this.selectedItem = { ...item };
    this.modalService.open(modal, { size: 'xl' });
  }

  private isItemCreatedByCurrentUser(item: any): boolean {
    const createdBy = String(item?.createdBy ?? '').trim();
    return !!this.currentUserId && createdBy.toLowerCase() === this.currentUserId.toLowerCase();
  }

  canEditItem(item: any): boolean {
    return this.isDealer
      ? this.canEdit && this.isItemCreatedByCurrentUser(item)
      : this.canEdit || this.isSuperAdmin;
  }

  isItemUpdating(item: any): boolean {
    return this.updatingItemIds.has(Number(item?.id));
  }

  toggleItemFlag(item: any, field: 'iselectric' | 'status'): void {
    if (!this.canEditItem(item)) {
      this.toaster.show('You do not have permission to edit this item.', {
        classname: 'bg-warning text-dark',
        delay: 5000
      });
      return;
    }

    const itemId = Number(item?.id);
    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      this.toaster.show('Cannot update item because the item ID is missing.', {
        classname: 'bg-danger text-light',
        delay: 5000
      });
      return;
    }
    if (this.updatingItemIds.has(itemId)) return;

    const previousValue = Boolean(item[field]);
    const updatedItem = {
      ...item,
      id: itemId,
      [field]: !previousValue,
      updatedBy: this.storageService.getUserId(),
      updatedDate: new Date()
    };

    this.updatingItemIds.add(itemId);
    this.syncUpdatedItemInGrid(updatedItem);
    this.itemService.updateItem(updatedItem).subscribe({
      next: response => {
        this.syncUpdatedItemInGrid({ ...updatedItem, ...(response?.data ?? response ?? {}) });
        this.updatingItemIds.delete(itemId);
        const message = field === 'iselectric'
          ? `Is OEM Part set to ${updatedItem.iselectric ? 'Yes' : 'No'}.`
          : `Status set to ${updatedItem.status ? 'Active' : 'Inactive'}.`;
        this.toaster.show(message, { classname: 'bg-success text-light', delay: 4000 });
      },
      error: error => {
        console.error(error);
        this.syncUpdatedItemInGrid({ ...updatedItem, [field]: previousValue });
        this.updatingItemIds.delete(itemId);
        this.toaster.show(this.getUpdateErrorMessage(error), {
          classname: 'bg-danger text-light',
          delay: 5000
        });
      }
    });
  }

  updateItem() {
    if (!this.canEditSelectedItem) {
      this.toaster.show('You do not have permission to edit this item.', {
        classname: 'bg-warning text-dark',
        delay: 5000
      });
      return;
    }

    this.loader.show();
    this.selectedItem.updatedBy = this.storageService.getUserId();
    this.selectedItem.updatedDate = new Date();
    this.itemService.updateItem(this.selectedItem).subscribe({
      next: (res) => {
        const savedItem = { ...this.selectedItem, ...(res?.data ?? res ?? {}) };
        this.syncUpdatedItemInGrid(savedItem);
        this.loader.hide();
        this.loadItems();
        this.modalService.dismissAll();
        this.toaster.show('Item updated successfully', { classname: 'bg-success text-light', delay: 5000 });
      },
      error: (err) => {
        console.error(err);
        this.loader.hide();
        this.toaster.show(this.getUpdateErrorMessage(err), { classname: 'bg-danger text-light', delay: 5000 });
      }
    });
  }

  private syncUpdatedItemInGrid(updatedItem: any): void {
    const mergeUpdatedItem = (items: any[]) => items.map(item =>
      item.id === updatedItem.id ? { ...item, ...updatedItem } : item
    );

    this.griddata = mergeUpdatedItem(this.griddata);
    this.filteredData = mergeUpdatedItem(this.filteredData);
    this.pagedData = mergeUpdatedItem(this.pagedData);
  }

  private getUpdateErrorMessage(error: any): string {
    const message = typeof error?.error === 'string'
      ? error.error
      : error?.error?.message ?? error?.error?.title ?? error?.message;
    return typeof message === 'string' && message.trim()
      ? message
      : 'Failed to update item. Please try again.';
  }

  // ===============================
  // Item Object
  // ===============================

  itemObj: any = this.getEmptyItem();


  // ===============================
  // Dropdown Lists
  // ===============================

  modelList: any[] = [];
  // durationTypes: any[] = [
  //   { id: 1, title: 'Month' },
  //   { id: 2, title: 'Year' }
  // ];

  groupList = [
    { id: 1, title: 'Spares' },
    { id: 2, title: 'FG' }
  ];

  itemTypeList = [
    { id: 1, title: 'Vehicle' },
    { id: 2, title: 'Parts' },
    { id: 3, title: 'Labour' },
    { id: 4, title: 'Accessory' },
    { id: 6, title: 'Outside Work' },
    { id: 7, title: 'Complain' },
    { id: 8, title: 'Tyre' },
    { id: 9, title: 'Oil' },
    { id: 10, title: 'Gift' },
    { id: 12, title: 'Battery/E-Device' }
  ];

  uomList = [
    'PCS',
    'NOS',
    'SET',
    'BOX'
  ];

  getItemTypeName(itemType: number): string {
    return this.itemTypeList.find(type => type.id === Number(itemType))?.title ?? '';
  }

  getUomName(uom: number | string): string {
    const uomNames: Record<number, string> = {
      39: 'Kit',
      40: 'Make',
      42: 'PCS',
      56: 'Unit'
    };
    return uomNames[Number(uom)] ?? '';
  }




  // ===============================
  // Empty Object
  // ===============================

  getEmptyItem() {

    return {

      id: 0,

    itemtype: 2,

      itemname: '',
      itemdesc: '',
      itemcode: '',

      iselectric: false,

      oemPartNo: '',
      oemPartDescription: '',

      grpidno: 1,
      oemModelId: null,

    uom: 56,

      hsncode: '',

      taxPercent: 0,

      cgst: 0,
      sgst: 0,
      igst: 0,
      ugst: 0,

      gstCess: 0,
      tcs: 0,

      itemCategory: 'Parts',

      hrsTat: 0,

      dlrprice: 0,
      itemMrp: 0,
      oemMrp: 0,

      ipurrate: 0,
      custprice: 0,

      margin: 0,
      partLabour: 0,

      reOrderQty: 0,

      minBillQty: 0,
      minOrderQty: 0,

      warrantyPeriod: 0,
      warrantyDurationType: 1,
      warrantyKms: 0,

      isWarrantyApproval: false,

      vorRate: 0,
      isVOR: false,

      remarks: '',

    isExempted: false,
    isToolkitFirstAid: false,
    isStockRequired: false,
    isHelmet: false,
    isInventory: false,
    isInEligibleInput: false,
    dealerCode:'',
    status:true,
    supplierId:0

    };

  }

  // ===============================
  // Reset Form
  // ===============================
  resetForm() {
    this.itemObj = this.getEmptyItem();
  }

  // ===============================
  // Open Add Popup
  // ===============================

  openAddItem(content: any) {

    this.resetForm();

    this.modalService.open(content, {

      size: 'xl',
      backdrop: 'static',
      keyboard: false

    });

  }

  // ===============================
  // Validation
  // ===============================

  validateItem(): boolean {
    if (!this.itemObj.itemcode?.trim()) {
      this.toaster.show('Enter Part Code', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }

    if (!this.itemObj.itemname?.trim()) {
      this.toaster.show('Enter Part NO.', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }

    if (!this.itemObj.itemdesc?.trim()) {
      this.toaster.show('Enter Item Description', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }

    if (!this.itemObj.hsncode?.trim()) {
      this.toaster.show('Enter HSNCode', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }

    if (this.itemObj.custprice <= 0) {
      this.toaster.show('Enter Sale Rate', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }

    if (this.itemObj.ipurrate <= 0) {
      this.toaster.show('Enter Purchase Rate', { classname: 'bg-warning text-light', delay: 5000 });
      return false;
    }
    return true;
  }



  // ===============================
  // Save Item
  // ===============================

  saveItem() {

    if (!this.validateItem())
      return;
    const dealerCode = this.storageService.getDealerCode();
    this.itemObj.dealerCode = dealerCode;

    this.itemService.insertItem(this.itemObj).subscribe({

      next: (res: any) => {

        this.toaster.show('Item Saved Successfully.', { classname: 'bg-success text-light', delay: 5000 });


        this.modalService.dismissAll();

        this.loadItems();

      },

      error: (err) => {

        console.error(err);

        const validationMessages = Object.values(err?.error?.errors ?? {})
          .flatMap(messages => Array.isArray(messages) ? messages : []);
        const message = validationMessages.length
          ? validationMessages.join(' ')
          : err?.error?.title ?? 'Something went wrong.';

        this.toaster.show(message, { classname: 'bg-danger text-light', delay: 5000 });

      }

    });

  }
}