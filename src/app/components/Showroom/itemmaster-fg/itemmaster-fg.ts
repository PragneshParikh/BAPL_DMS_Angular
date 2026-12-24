//src\app\components\Showroom\itemmaster-fg\itemmaster-fg.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ItemMasterService } from '../../../core/services/item-master-service';
import { NgbHighlight, NgbModal, NgbPaginationModule, NgbTooltip, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { Subject } from 'rxjs';
import { LoaderService } from '../../../core/services/loader';
import { BatteryType, BatteryVoltage, DurationTypes } from '../../../constant';
import { ToastService } from '../../../shared/toaster/toast-service';
import { StorageService } from '../../../core/services/storage';
import { FormsModule } from '@angular/forms';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchDebouncer } from '../../../shared/search/table-search';

@Component({
  selector: 'app-itemmaster-fg',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbPaginationModule, NgbTooltipModule],
  templateUrl: './itemmaster-fg.html',
  styleUrl: './itemmaster-fg.scss',
})
export class ItemmasterFG implements OnInit {
  durationTypes = DurationTypes;
  isSuperAdmin: boolean;
  canEditAdminFields = false;

  readonly SUBMENU_ID = 6;
  canEdit = false;
  canDownload = false;
  private readonly updatingStatusIds = new Set<number>();
  griddata: any[] = [];
  filteredData: any[] = [];    // sorted data
  pagedData: any[] = [];
  selectedItem: any;      // data for current page
  searchTerm: string = '';
  private searchDebounce = new SearchDebouncer(200);   // search runs as you type (one request per pause)

  // pagination
  page = 1;
  pageSize = 10;
  collectionSize = 0;
  groupId = 6; // static group id
  // sorting
  sortColumn: string = '';
  sortDirection: 'asc' | 'desc' = 'asc';
  // RxJS subject for auto-search
  private searchSubject: Subject<string> = new Subject();
  constructor(private itemService: ItemMasterService,
    private storageService: StorageService,
    private toaster: ToastService,
    private loader: LoaderService,
    private modalService: NgbModal,
    private menuAccess: MenuAccessService
  ) { }


  ngOnInit() {
    const role = (this.storageService.getRole() || '').trim().toLowerCase().replace(/\s+/g, '');
    this.isSuperAdmin = role === 'superadmin';
    this.canEditAdminFields = role === 'admin' || role === 'superadmin';
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    this.loadItems();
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

  // get battery type 
  getBatteryTypeName(id: number): string {
    const battery = BatteryType.find(x => x.batterytypeidno === id);
    return battery ? battery.value : '';
  }
  getBatteryVoltageName(id: number): string {
    id = 1
    const batteryVoltage = BatteryVoltage.find(x => x.batteryVoltageidno === id);
    return batteryVoltage ? batteryVoltage.value : '';
  }
  //  SEARCH FUNCTION
  searchItems(event: any) {
    this.searchTerm = event.target.value || '';
    this.searchDebounce.run(() => {
      this.page = 1;
      this.loadItems(this.searchTerm);
    });
  }

  resetFilters(): void {
    this.searchDebounce.cancel();
    this.searchTerm = '';
    this.page = 1;
    this.loadItems();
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
  pageChange(page: number) {
    this.page = page;
    this.refreshTable();
  }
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

    this.page = 1;   // reset page after sorting
    this.refreshTable();
  }
  refreshTable() {

    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.pagedData = this.filteredData.slice(start, end);
  }

  get canEditStatus(): boolean {
    return this.isSuperAdmin || this.canEdit;
  }

  isStatusUpdating(item: any): boolean {
    return this.updatingStatusIds.has(Number(item?.id));
  }

  toggleItemStatus(item: any): void {
    if (!this.canEditStatus) {
      this.toaster.show('You do not have permission to change item status.', {
        classname: 'bg-warning text-dark',
        delay: 5000
      });
      return;
    }

    const itemId = Number(item?.id);
    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      this.toaster.show('Cannot update item status because the item ID is missing.', {
        classname: 'bg-danger text-light',
        delay: 5000
      });
      return;
    }
    if (this.updatingStatusIds.has(itemId)) return;

    const previousStatus = Boolean(item.status);
    const updatedItem = {
      ...item,
      id: itemId,
      status: !previousStatus,
      updatedBy: this.storageService.getUserId(),
      updatedDate: new Date()
    };

    this.updatingStatusIds.add(itemId);
    this.syncUpdatedItemInGrid(updatedItem);
    this.itemService.updateItem(updatedItem).subscribe({
      next: response => {
        this.syncUpdatedItemInGrid({ ...updatedItem, ...(response?.data ?? response ?? {}) });
        this.updatingStatusIds.delete(itemId);
        this.toaster.show('Item status updated successfully.', {
          classname: 'bg-success text-light',
          delay: 4000
        });
      },
      error: error => {
        console.error(error);
        this.syncUpdatedItemInGrid({ ...updatedItem, status: previousStatus });
        this.updatingStatusIds.delete(itemId);
        this.toaster.show(this.getUpdateErrorMessage(error), {
          classname: 'bg-danger text-light',
          delay: 5000
        });
      }
    });
  }

  openDetails(modal: any, item: any) {
    this.selectedItem = { ...item };
    this.modalService.open(modal, { size: 'xl' });
  }

  updateItem() {
    if (!this.canEditStatus) {
      this.toaster.show('You do not have permission to edit this item.', {
        classname: 'bg-warning text-dark',
        delay: 5000
      });
      return;
    }
    if (!this.selectedItem?.id) {
      this.toaster.show('Cannot update item because the item ID is missing.', {
        classname: 'bg-danger text-light',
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
}
