import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgSelectModule } from '@ng-select/ng-select';
import { EMPTY, of, Subject, Subscription } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, map, switchMap } from 'rxjs/operators';
import { ItemMasterService } from '../../core/services/item-master-service';
import { InventoryService } from '../../core/services/inventory-service';
import { LoaderService } from '../../core/services/loader';
import { LocationMasterService } from '../../core/services/location-master-service';
import { StorageService } from '../../core/services/storage';
import { DealerService } from '../../core/services/dealer-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { ToastService } from '../../shared/toaster/toast-service';
import {
  ItemLedgerEntry,
  ItemLedgerItemOption,
  ItemLedgerLocationOption
} from '../../ViewModels/models/item-ledger.model';
import * as XLSX from 'xlsx';

@Component({
  selector: 'app-item-ledger',
  standalone: true,
  imports: [CommonModule, FormsModule, NgSelectModule],
  templateUrl: './item-ledger.html',
  styleUrl: './item-ledger.scss'
})
export class ItemLedger implements OnInit, OnDestroy {
  readonly itemSearch$ = new Subject<string>();
  readonly transactionTypes = ['All', 'Job card', 'Counter', 'Stock adjustment', 'Part D2D', 'Part transfer'];
  itemOptions: ItemLedgerItemOption[] = [];
  locationOptions: ItemLedgerLocationOption[] = [];
  dealerOptions: { dealerCode: string; dealerName: string }[] = [];
  ledgerRows: ItemLedgerEntry[] = [];
  selectedItem: ItemLedgerItemOption | null = null;
  selectedLocation: ItemLedgerLocationOption | null = null;
  selectedDealerCode = '';
  selectedTransactionType = 'All';
  fromDate = '';
  toDate = '';
  isLoadingItems = false;
  isLoadingLocations = false;
  isLoadingDealers = false;
  isSearching = false;
  isExporting = false;
  canDownload = false;

  private readonly subscriptions = new Subscription();
  private readonly dealerCode: string | null;
  readonly isAdmin: boolean;
  private readonly dateRangeChanges$ = new Subject<void>();
  private readonly ledgerSearch$ = new Subject<void>();

  constructor(
    private readonly itemMasterService: ItemMasterService,
    private readonly inventoryService: InventoryService,
    private readonly locationMasterService: LocationMasterService,
    private readonly storageService: StorageService,
    private readonly dealerService: DealerService,
    private readonly menuAccess: MenuAccessService,
    private readonly loader: LoaderService,
    private readonly toaster: ToastService
  ) {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.dealerCode = this.isAdmin ? null : this.storageService.getDealerCode();
    this.canDownload = this.menuAccess.canDownload(172);
  }

  ngOnInit(): void {
    this.setDefaultDates();
    this.loadLocations();
    if (this.isAdmin) {
      this.loadDealers();
    }
    this.subscriptions.add(this.itemSearch$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(search => {
        this.isLoadingItems = true;
        return this.itemMasterService.getItems(1, search).pipe(
          map(response => this.mapItems(response)),
          catchError(error => {
            console.error('Unable to load ledger items.', error);
            this.toaster.show('Unable to load items.', { classname: 'bg-danger text-white', delay: 5000 });
            return EMPTY;
          }),
          finalize(() => this.isLoadingItems = false)
        );
      })
    ).subscribe(items => this.itemOptions = items));
    this.subscriptions.add(this.dateRangeChanges$.pipe(
      debounceTime(300)
    ).subscribe(() => this.search()));
    this.subscriptions.add(this.ledgerSearch$.pipe(
      switchMap(() => {
        this.isSearching = true;
        this.loader.show();
        return this.inventoryService.getItemLedger(
          this.fromDate,
          this.toDate,
          this.selectedItem?.itemCode.trim() || null,
          this.selectedLocation?.loccode ?? null,
          this.selectedLocation?.dealercode ?? null,
          this.isAdmin ? (this.selectedDealerCode || null) : this.dealerCode
        ).pipe(
          catchError(error => {
            console.error('Unable to load item ledger.', error);
            this.toaster.show('Unable to load the item ledger.', { classname: 'bg-danger text-white', delay: 5000 });
            return of([]);
          }),
          finalize(() => {
            this.loader.hide();
            this.isSearching = false;
          })
        );
      })
    ).subscribe(rows => this.ledgerRows = rows ?? []));
    this.search();
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  search(): void {
    if (!this.fromDate || !this.toDate || this.fromDate > this.toDate) {
      this.toaster.show('Enter a valid date range.', { classname: 'bg-warning text-dark', delay: 3500 });
      return;
    }

    this.ledgerSearch$.next();
  }

  onDateRangeChange(): void {
    this.dateRangeChanges$.next();
  }

  onDealerChange(): void {
    this.selectedLocation = null;
    this.loadLocations();
    this.search();
  }

  get filteredRows(): ItemLedgerEntry[] {
    if (this.selectedTransactionType === 'All') {
      return this.ledgerRows;
    }

    return this.ledgerRows.filter(row =>
      row.type?.trim().toLowerCase() === this.selectedTransactionType.toLowerCase()
    );
  }

  exportToExcel(): void {
    if (this.isExporting) {
      return;
    }

    this.isExporting = true;
    this.inventoryService.getItemLedgerExport(this.isAdmin ? null : this.dealerCode)
      .pipe(finalize(() => this.isExporting = false))
      .subscribe({
        next: rows => {
          const exportRows = (rows ?? []).map(row => ({
            Date: row.transactionDate ? new Date(row.transactionDate) : '',
            'Item Code': row.itemCode,
            'Item Description': row.itemDescription,
            Description: row.description,
            Type: row.type,
            'Bill No': row.documentNumber || '',
            Dealer: row.dealerCode || '',
            Location: row.locationName || row.locationCode || '',
            Inwards: row.inwards,
            Outwards: row.outwards,
            Balance: row.balance,
            'Item Rate': row.itemRate,
            MRP: row.mrp
          }));
          const workbook = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(exportRows), 'Item Ledger');
          XLSX.writeFile(workbook, `Item_Ledger_${this.formatDate(new Date())}.xlsx`);
        },
        error: error => {
          console.error('Unable to export item ledger.', error);
          this.toaster.show('Unable to export the item ledger.', { classname: 'bg-danger text-white', delay: 5000 });
        }
      });
  }

  reset(): void {
    this.selectedItem = null;
    this.selectedLocation = null;
    this.selectedTransactionType = 'All';
    this.selectedDealerCode = '';
    this.setDefaultDates();
    this.search();
  }

  trackById(_index: number, row: ItemLedgerEntry): number {
    return row.id;
  }

  private loadLocations(): void {
    this.isLoadingLocations = true;
    const dealerCode = this.isAdmin ? (this.selectedDealerCode || null) : this.dealerCode;
    this.locationMasterService.getLocationDropdownByDealerCode(dealerCode).subscribe({
      next: response => {
        const locations = Array.isArray(response) ? response : (response?.data ?? []);
        this.locationOptions = locations
          .filter((location: any) => Number(location.locareaidno ?? location.Locareaidno) === 2)
          .map((location: any) => ({
            loccode: location.loccode ?? location.Loccode,
            locname: location.locname ?? location.Locname,
            dealercode: location.dealercode ?? location.Dealercode,
            locareaidno: Number(location.locareaidno ?? location.Locareaidno)
          }));
        this.isLoadingLocations = false;
      },
      error: error => {
        console.error('Unable to load workshop locations.', error);
        this.isLoadingLocations = false;
        this.toaster.show('Unable to load workshop locations.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  private loadDealers(): void {
    this.isLoadingDealers = true;
    this.dealerService.getDealerDropdown().subscribe({
      next: response => {
        const dealers = Array.isArray(response)
          ? response
          : (response?.data ?? response?.items ?? response?.result ?? []);
        this.dealerOptions = dealers.map((dealer: any) => ({
          dealerCode: dealer.dealerCode ?? dealer.Dealercode ?? dealer.dealercode ?? '',
          dealerName: dealer.compname ?? dealer.Compname ?? dealer.dealerName ?? dealer.DealerName ?? ''
        })).filter((dealer: { dealerCode: string }) => dealer.dealerCode);
        this.isLoadingDealers = false;
      },
      error: error => {
        console.error('Unable to load dealers.', error);
        this.isLoadingDealers = false;
        this.toaster.show('Unable to load dealers.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  private mapItems(response: any): ItemLedgerItemOption[] {
    const items = Array.isArray(response)
      ? response
      : (response?.data ?? response?.items ?? response?.result ?? []);
    return items.map((item: any) => ({
      itemCode: item.itemcode ?? item.itemCode ?? item.Itemcode ?? item.ItemCode ?? '',
      itemDescription: item.itemdesc ?? item.itemDescription ?? item.Itemdesc ?? item.ItemDescription ?? ''
    })).filter((item: ItemLedgerItemOption) => item.itemCode);
  }

  private setDefaultDates(): void {
    const to = new Date();
    const from = new Date();
    from.setDate(to.getDate() - 30);
    this.toDate = this.formatDate(to);
    this.fromDate = this.formatDate(from);
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
