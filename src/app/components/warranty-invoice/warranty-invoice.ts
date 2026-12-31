// src\app\components\warranty-invoice\warranty-invoice.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Observable, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { LoaderService } from '../../core/services/loader';
import { StorageService } from '../../core/services/storage';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { ToastService } from '../../shared/toaster/toast-service';
import { WarrantyInvoiceService } from '../../core/services/warranty-invoice-service';
import { LocalPartsLocation, LocalPartsService } from '../../core/services/local-parts.service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { getDefaultDateRange } from '../../shared/date-range';
@Component({
  selector: 'app-warranty-invoice',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './warranty-invoice.html',
  styleUrl: './warranty-invoice.scss',
})
export class WarrantyInvoice implements OnInit {
  readonly SUBMENU_ID = 113;
  canCreate = false;
  canEdit = false;
  canDelete = false;

  invoiceId: number = 0; // 0 = create, otherwise the Id being edited

  dateFrom: string = '';
  dateTo: string = '';
  batchNo: string = '';       // auto-generated, read-only on the form
  batchDate: string = '';
  invoicePrefix: string = ''; // new prefix concept, mirrors ClaimPrefix
  invoiceNo: string = '';     // auto-generated, read-only on the form
  invoiceDate: string = '';
  claimType: string = 'Warranty';
  selectedSupplierId: number | null = null;

  selectedLocation: string | null = null;
  locationList: any[] = [];
  jobCardTypeFilter: 'All' | 'B2B' | 'B2C' = 'All';
  isAdminOrSuperAdmin = false;

  repairBillNo: string | null = null;
  repairBillDate: string | null = null;

  supplierList: any[] = [];

  selectedOrders: any[] = [];

  historicalOrders: any[] = [];
  private readonly maxHistoricalInvoices = 10;

  saving = false;
  isEditMode = false;

  wasApprovedOnLoad = false;

  // REMOVED: sendingToErp. The ERP push now happens server-side, inside
  // the SAME Insert/UpdateWarrantyInvoice call `saving` already covers -
  // there's no longer a separate async step for this component to track.

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private loader: LoaderService,
    private storageService: StorageService,
    private ledgerService: LedgerMasterService,
    private toaster: ToastService,
    private warrantyInvoiceService: WarrantyInvoiceService,
    private localPartsService: LocalPartsService,
    private menuAccess: MenuAccessService
  ) { 
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = this.menuAccess.canDelete(this.SUBMENU_ID);
  }

  // ngOnInit(): void {
  //   const today = new Date();
  //   this.invoiceDate = this.formatDate(today);
  //   this.batchDate = this.formatDate(today);

  //   const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  //   this.dateFrom = this.formatDate(firstDayOfMonth);
  //   this.dateTo = this.formatDate(today);

  //   this.loadSuppliers();

  //   const routeId = this.route.snapshot.paramMap.get('id');

  //   const viewInvoiceId = sessionStorage.getItem('viewWarrantyInvoiceId');

  //   const pendingRaw = sessionStorage.getItem('pendingWarrantyInvoiceOrder');
  //   const pending = pendingRaw ? JSON.parse(pendingRaw) : null;

  //   if (viewInvoiceId) {
  //     sessionStorage.removeItem('viewWarrantyInvoiceId');
  //     this.invoiceId = Number(viewInvoiceId);
  //     this.loadExistingInvoice(this.invoiceId);
  //   } else if (routeId) {
  //     this.invoiceId = Number(routeId);
  //     this.loadExistingInvoice(this.invoiceId);
  //   } else if (pending?.orderId) {
  //     this.wasApprovedOnLoad = false;
  //     this.loadNextInvoiceNumbers();
  //     this.preloadOrderFromQueryParam(Number(pending.orderId));
  //   } else {
  //     this.loadLatestSavedInvoice();
  //   }
  // }

 ngOnInit(): void {
  const today = new Date();
  this.invoiceDate = this.formatDate(today);
  this.batchDate = this.formatDate(today);

  const dateRange = getDefaultDateRange();
  this.dateFrom = dateRange.fromDate;
  this.dateTo = dateRange.toDate;

  const role = (this.storageService.getRole() || '').toLowerCase().replace(/[\s_-]/g, '');
  this.isAdminOrSuperAdmin = role === 'admin' || role === 'superadmin';
  this.loadSuppliers();
  this.loadLocations();

  const routeId = this.route.snapshot.paramMap.get('id');
  const viewInvoiceId = sessionStorage.getItem('viewWarrantyInvoiceId');
  const pendingRaw = sessionStorage.getItem('pendingWarrantyInvoiceOrder');
  const pending = pendingRaw ? JSON.parse(pendingRaw) : null;

  if (viewInvoiceId) {
    sessionStorage.removeItem('viewWarrantyInvoiceId');
    this.invoiceId = Number(viewInvoiceId);
    this.loadExistingInvoice(this.invoiceId);
  } else if (routeId) {
    this.invoiceId = Number(routeId);
    this.loadExistingInvoice(this.invoiceId);
  } else if (pending?.orderId) {
    this.wasApprovedOnLoad = false;
    this.loadNextInvoiceNumbers();
    this.preloadOrderFromQueryParam(Number(pending.orderId));
  } else {
    // ---------------------------------------------------------
    // FIX: Ensure pending orders are loaded automatically when opening
    // the invoice page fresh after saving an order.
    // ---------------------------------------------------------
    this.invoiceId = 0;
    this.selectedOrders = [];
    this.historicalOrders = [];
    this.loadNextInvoiceNumbers();
  }
}
  // loadLatestSavedInvoice(): void {
  //   this.warrantyInvoiceService.searchWarrantyInvoices({ pageNumber: 1, pageSize: 1 }).subscribe({
  //     next: (res: any) => {
  //       const items = res?.items || [];
  //       if (items.length > 0) {
  //         this.invoiceId = items[0].id;
  //         this.loadExistingInvoice(this.invoiceId);
  //       } else {
  //         this.loadNextInvoiceNumbers();
  //         this.loadHistoricalInvoiceOrders(0);
  //       }
  //     },
  //     error: (err) => {
  //       console.error('loadLatestSavedInvoice failed:', err);
  //       this.toaster.show('Could not load the last saved invoice.', {
  //         classname: 'bg-danger text-white',
  //         delay: 5000
  //       });
  //       this.loadNextInvoiceNumbers();
  //     }
  //   });
  // }

  loadLatestSavedInvoice(): void {
  this.invoiceId = 0;
  this.selectedOrders = [];
  this.historicalOrders = [];
  this.loadNextInvoiceNumbers();
  this.loadPendingOrders();
}

// loadPendingOrders(): void {
//   const dealerCode = this.storageService.getDealerCode();
//   this.loader.show();
//   this.warrantyInvoiceService.getPendingOrders(dealerCode).subscribe({
//     next: (orders: any[]) => {
//       this.loader.hide();
//       this.selectedOrders = (orders || []).map(o => ({ ...o, isApproved: true }));
//       if (this.selectedOrders.length > 0) {
//         const first = this.selectedOrders[0];
//         this.batchNo = first.batchNo;
//         this.setLocationFromOrder(first.location, first.locationName);
//         if (first.supplierId) this.selectedSupplierId = first.supplierId;
//       }
//     },
//     error: (err) => {
//       this.loader.hide();
//       console.error(err);
//       this.selectedOrders = [];
//     }
//   });
// }

// loadPendingOrders(): void {
//   const dealerCode = this.storageService.getDealerCode();
//   this.loader.show();
//   this.warrantyInvoiceService.getPendingOrders(dealerCode).subscribe({
//     next: (res: any) => {
//       this.loader.hide();
      
//       const orders = Array.isArray(res) ? res : (res?.items || res?.data || []);
      
//      // this.selectedOrders = orders.map((o: any) => ({ ...o, isApproved: true }));
//         this.selectedOrders = orders.map((o: any) => ({
//       ...o,
//       isApproved: true,
//       claims: (o.claims || []).map((c: any) => ({ ...c, isApproved: true }))
//     }));
          
//       if (this.selectedOrders.length > 0) {
//         const first = this.selectedOrders[0];
//         this.batchNo = first.batchNo || '';
//         this.setLocationFromOrder(first.location, first.locationName);
//         if (first.supplierId) this.selectedSupplierId = first.supplierId;
//       }
//     },
//     error: (err) => {
//       this.loader.hide();
//       console.error('Failed to load pending orders:', err);
//       this.selectedOrders = [];
//     }
//   });
// }

// loadPendingOrders(): void {
//   const dealerCode = this.storageService.getDealerCode();
//   this.loader.show();
//   this.warrantyInvoiceService.getPendingOrders(dealerCode).subscribe({
//     next: (res: any) => {
//       this.loader.hide();
//       const orders = Array.isArray(res) ? res : (res?.items || res?.data || []);
      
//       this.selectedOrders = orders.map((o: any) => ({
//         ...o,
//         isApproved: false,
//         claims: (o.claims || []).map((c: any) => ({ ...c, isApproved: false }))
//       }));
          
//       if (this.selectedOrders.length > 0) {
//         const first = this.selectedOrders[0];
//         this.batchNo = first.batchNo || '';
//         this.setLocationFromOrder(first.location, first.locationName);
//         if (first.supplierId) this.selectedSupplierId = first.supplierId;
//       }
//     },
//     error: (err) => {
//       this.loader.hide();
//       console.error('Failed to load pending orders:', err);
//       this.selectedOrders = [];
//     }
//   });
// }
// loadPendingOrders(): void {
//     const dealerCode = this.storageService.getDealerCode();
//     this.loader.show();
//     this.warrantyInvoiceService.getPendingOrders(dealerCode).subscribe({
//       next: (res: any) => {
//         this.loader.hide();
//         const orders = Array.isArray(res) ? res : (res?.items || res?.data || []);
        
//         this.selectedOrders = orders.map((o: any) => ({
//           ...o,
//           isApproved: false,
//           claims: (o.claims || []).map((c: any) => ({ ...c, isApproved: false }))
//         }));
            
//         const locMap = new Map();
//         this.selectedOrders.forEach(o => {
//           if (o.location) {
//             locMap.set(o.location, o.locationName || o.location);
//           }
//         });
//         this.locationList = Array.from(locMap.entries()).map(([loccode, locname]) => ({ loccode, locname }));

//         if (this.selectedOrders.length > 0) {
//           const first = this.selectedOrders[0];
//           this.batchNo = first.batchNo || '';
//           this.selectedLocation = first.location || null;
//           if (first.supplierId) this.selectedSupplierId = first.supplierId;
//         } else {
//           this.selectedLocation = null;
//         }
//       },
//       error: (err) => {
//         this.loader.hide();
//         console.error('Failed to load pending orders:', err);
//         this.selectedOrders = [];
//         this.locationList = [];
//         this.selectedLocation = null;
//       }
//     });
//   }

searchOrders(): void {
    if (!this.selectedLocation) {
      this.toaster.show('Please select a Location.', {
        classname: 'bg-warning text-white',
        delay: 3000
      });
      return;
    }

    if (!this.jobCardTypeFilter) {
      this.toaster.show('Please select a Job Card Type.', {
        classname: 'bg-warning text-white',
        delay: 3000
      });
      return;
    }

    this.selectedOrders = [];
    this.loadPendingOrders();
  }

  private loadLocations(): void {
    const hasDealerContext = this.storageService.getAllDealerCodes().length > 0;
    const dealerCode = hasDealerContext
      ? this.storageService.getDealerCode().trim().toLowerCase()
      : '';
    this.localPartsService.getWorkshopLocations(this.storageService.getDealerCode()).subscribe({
      next: (locations: LocalPartsLocation[]) => {
        this.locationList = (locations || [])
          .filter(location => dealerCode
            ? (location.dealerCode || '').trim().toLowerCase() === dealerCode
            : this.isAdminOrSuperAdmin)
          .map(location => ({
            loccode: location.locationCode,
            locname: location.locationName,
            dealercode: location.dealerCode
          }));
      },
      error: (err) => {
        console.error('Failed to load Warranty Invoice warehouse locations:', err);
        this.locationList = [];
        this.toaster.show('Failed to load workshop locations.', {
          classname: 'bg-danger text-white',
          delay: 3000
        });
      }
    });
  }

  private getClaimRecordType(claim: any): 'B2B' | 'B2C' | '' {
    const recordType = claim?.recordType ?? claim?.RecordType;
    const normalizedRecordType = String(recordType ?? '').trim().toUpperCase();
    if (normalizedRecordType === 'B2B' || normalizedRecordType === 'B2C') {
      return normalizedRecordType;
    }

    // Older API responses omit RecordType; an explicit B2B job-card ID still takes precedence.
    return claim?.b2bJobCardId || claim?.B2BJobCardId ? 'B2B' : 'B2C';
  }

  onInvoiceSearchFilterChange(): void {
    if (this.invoiceId === 0) {
      this.selectedOrders = [];
      this.repairBillNo = '';
      this.repairBillDate = '';
    }
  }

  loadPendingOrders(): void {
    const dealerCode = this.storageService.getDealerCode();
    this.loader.show();
    this.warrantyInvoiceService.getPendingOrders(dealerCode).subscribe({
      next: (res: any) => {
        this.loader.hide();
        const orders = Array.isArray(res) ? res : (res?.items || res?.data || []);
        const selectedLocation = this.selectedLocation.trim().toLowerCase();
        const selectedLocationName = this.locationList.find((location: any) =>
          String(location.loccode).trim().toLowerCase() === selectedLocation
        )?.locname?.trim().toLowerCase();

        this.selectedOrders = orders
          .filter((order: any) => {
            const orderLocation = String(order.location || '').trim().toLowerCase();
            const orderLocationName = String(order.locationName || '').trim().toLowerCase();
            return orderLocation === selectedLocation
              || (!!selectedLocationName && orderLocationName === selectedLocationName);
          })
          .map((order: any) => {
            const claims = (order.claims || []).filter((claim: any) =>
              this.jobCardTypeFilter === 'All' || this.getClaimRecordType(claim) === this.jobCardTypeFilter
            );
            return {
              ...order,
              isApproved: false,
              claims: claims.map((claim: any) => ({ ...claim, isApproved: false }))
            };
          })
          .filter((order: any) => order.claims.length > 0);

        if (this.selectedOrders.length > 0) {
          const first = this.selectedOrders[0];
          this.batchNo = first.batchNo || '';
          if (first.supplierId) this.selectedSupplierId = first.supplierId;

          const firstClaim = (first.claims || [])[0];
          const firstDetail = firstClaim?.details?.[0];


          this.repairBillNo = firstClaim?.invoiceNo || firstDetail?.invoiceNo || first.orderNo || '';
          
          const rawDate = firstClaim?.invoiceDate || firstDetail?.invoiceDate || first.orderDate;
          this.repairBillDate = rawDate ? rawDate.substring(0, 10) : this.formatDate(new Date());

          console.log('Loaded Invoice No:', this.repairBillNo);
          console.log('Loaded Invoice Date:', this.repairBillDate);
        } else {
          this.repairBillNo = '';
          this.repairBillDate = '';
        }
      },
      error: (err) => {
        this.loader.hide();
        console.error('Failed to load pending orders:', err);
        this.selectedOrders = [];
      }
    });
  }

  formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  loadSuppliers(): void {
    this.ledgerService.getCompanyLedgers().subscribe({
      next: (res: any) => {
        this.supplierList = res;
        if (this.supplierList.length === 1) {
          this.selectedSupplierId = this.supplierList[0].id;
        }
      },
      error: (err) => console.error(err)
    });
  }

  private setLocationFromOrder(loccode: string | null | undefined, _locname: string | null | undefined): void {
    this.selectedLocation = loccode || null;
  }

  loadNextInvoiceNumbers(): void {
    const dealerCode = this.storageService.getDealerCode();
    this.warrantyInvoiceService.getNextInvoiceNumbers(dealerCode).subscribe({
      next: (res: any) => {
        this.invoicePrefix = res.invoicePrefix;
        this.invoiceNo = res.invoiceNo;
      },
      error: (err) => {
        console.error(err);
        this.toaster.show('Could not auto-generate Invoice No. Please refresh and try again.', {
          classname: 'bg-warning text-white',
          delay: 3000
        });
      }
    });
  }

  // loadExistingInvoice(id: number): void {
  //   this.loader.show();
  //   this.warrantyInvoiceService.getWarrantyInvoiceById(id).subscribe({
  //     next: (res: any) => {
  //       this.loader.hide();
  //       this.dateFrom = res.dateFrom?.substring(0, 10);
  //       this.dateTo = res.dateTo?.substring(0, 10);
  //       this.batchNo = res.batchNo;
  //       this.batchDate = res.batchDate?.substring(0, 10);
  //       this.invoicePrefix = res.invoicePrefix || '';
  //       this.invoiceNo = res.invoiceNo;
  //       this.invoiceDate = res.invoiceDate?.substring(0, 10);
  //       this.claimType = res.claimType;
  //       this.selectedSupplierId = res.supplierId;

  //       this.selectedOrders = res.orders || [];
  //       this.setLocationFromOrder(this.selectedOrders[0]?.location, this.selectedOrders[0]?.locationName);
  //       const firstClaim = this.selectedOrders[0]?.claims?.[0];
  //       this.repairBillNo = firstClaim?.invoiceNo || null;
  //       this.repairBillDate = firstClaim?.invoiceDate?.substring(0, 10) || null;
  //       this.isEditMode = false;
  //       this.wasApprovedOnLoad = !!res.isApproved;

  //       this.loadHistoricalInvoiceOrders(id);
  //     },
  //     error: (err) => {
  //       this.loader.hide();
  //       console.error(err);
  //       this.toaster.show('Failed to load Warranty Invoice.', { classname: 'bg-danger text-white', delay: 3000 });
  //     }
  //   });
  // }

// loadExistingInvoice(id: number): void {
//     this.loader.show();
//     this.warrantyInvoiceService.getWarrantyInvoiceById(id).subscribe({
//       next: (res: any) => {
//         this.loader.hide();
//         this.dateFrom = res.dateFrom?.substring(0, 10);
//         this.dateTo = res.dateTo?.substring(0, 10);
//         this.batchNo = res.batchNo;
//         this.batchDate = res.batchDate?.substring(0, 10);
//         this.invoicePrefix = res.invoicePrefix || '';
//         this.invoiceNo = res.invoiceNo;
//         this.invoiceDate = res.invoiceDate?.substring(0, 10);
//         this.claimType = res.claimType;
//         this.selectedSupplierId = res.supplierId;

//         this.selectedOrders = res.orders || [];

//         // Existing invoice sathi pan unique locations collect karne
//         const locMap = new Map();
//         this.selectedOrders.forEach((o: any) => {
//           if (o.location) {
//             locMap.set(o.location, o.locationName || o.location);
//           }
//         });
//         this.locationList = Array.from(locMap.entries()).map(([loccode, locname]) => ({ loccode, locname }));
//         this.selectedLocation = this.selectedOrders[0]?.location || null;

//         const firstClaim = this.selectedOrders[0]?.claims?.[0];
//         this.repairBillNo = firstClaim?.invoiceNo || null;
//         this.repairBillDate = firstClaim?.invoiceDate?.substring(0, 10) || null;
//         this.isEditMode = false;
//         this.wasApprovedOnLoad = !!res.isApproved;

//         this.loadHistoricalInvoiceOrders(id);
//       },
//       error: (err) => {
//         this.loader.hide();
//         console.error(err);
//         this.toaster.show('Failed to load Warranty Invoice.', { classname: 'bg-danger text-white', delay: 3000 });
//       }
//     });
//   }

loadExistingInvoice(id: number): void {
    this.loader.show();
    this.warrantyInvoiceService.getWarrantyInvoiceById(id).subscribe({
      next: (res: any) => {
        this.loader.hide();
        this.dateFrom = res.dateFrom?.substring(0, 10);
        this.dateTo = res.dateTo?.substring(0, 10);
        this.batchNo = res.batchNo;
        this.batchDate = res.batchDate?.substring(0, 10);
        this.invoicePrefix = res.invoicePrefix || '';
        this.invoiceNo = res.invoiceNo;
        this.invoiceDate = res.invoiceDate?.substring(0, 10);
        this.claimType = res.claimType;
        this.selectedSupplierId = res.supplierId;

        this.selectedOrders = res.orders || [];

        this.selectedLocation = this.selectedOrders[0]?.location || null;

        const firstClaim = this.selectedOrders[0]?.claims?.[0];
        this.repairBillNo = firstClaim?.invoiceNo || null;
        this.repairBillDate = firstClaim?.invoiceDate?.substring(0, 10) || null;
        this.isEditMode = false;
        this.wasApprovedOnLoad = !!res.isApproved;

        this.loadHistoricalInvoiceOrders(id);
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Failed to load Warranty Invoice.', { classname: 'bg-danger text-white', delay: 3000 });
      }
    });
  }

  
  loadHistoricalInvoiceOrders(currentInvoiceId: number): void {
    this.warrantyInvoiceService.searchWarrantyInvoices({
      pageNumber: 1,
      pageSize: this.maxHistoricalInvoices + 1,
      includeInactive: true
    }).subscribe({
      next: (res: any) => {
        const otherInvoices: any[] = (res?.items || [])
          .filter((i: any) => i.id !== currentInvoiceId)
          .slice(0, this.maxHistoricalInvoices);

        if (otherInvoices.length === 0) {
          this.historicalOrders = [];
          return;
        }

        const orderedInvoices = [...otherInvoices].reverse(); // oldest first

        const requests = orderedInvoices.map(i => this.warrantyInvoiceService.getWarrantyInvoiceById(i.id));
        forkJoin(requests).subscribe({
          next: (invoices: any[]) => {
            const dedupedByOrderId = new Map<number, any>();
            invoices.forEach(invoice => {
              (invoice?.orders || []).forEach((order: any) => {
                dedupedByOrderId.set(order.id, {
                  ...order,
                  _invoiceId: invoice.id,
                  _invoicePrefix: invoice.invoicePrefix,
                  _invoiceNo: invoice.invoiceNo,
                  _batchNo: invoice.batchNo,
                  _isInvoiceDeleted: invoice.isActive === false
                });
              });
            });
            this.historicalOrders = Array.from(dedupedByOrderId.values());
          },
          error: (err) => console.error('Failed to load historical invoice orders:', err)
        });
      },
      error: (err) => console.error('Failed to load invoice list for history:', err)
    });
  }

  // preloadOrderFromQueryParam(orderId: number): void {
  //   this.loader.show();
  //   this.loadHistoricalInvoiceOrders(0);
  //   this.warrantyInvoiceService.getWarrantyOrderById(orderId).subscribe({
  //     next: (res: any) => {
  //       this.loader.hide();
  //       this.selectedOrders.push({
  //         id: res.id,
  //         orderNo: res.orderNo,
  //         orderDate: res.orderDate,
  //         batchNo: res.batchNo,
  //         batchDate: res.batchDate,
  //         location: res.location,
  //         locationName: res.locationName,
  //         claimType: res.claimType,
  //         supplierId: res.supplierId,
  //         totalClaims: (res.claims || []).length,
  //         totalAmount: (res.claims || []).flatMap((c: any) => c.details || [])
  //           .reduce((sum: number, d: any) => sum + (d.totalAmount || 0), 0),
  //         isApproved: false,
  //         claims: res.claims || []
  //       });

  //       this.batchNo = res.batchNo;

  //       this.setLocationFromOrder(res.location, res.locationName);
  //       const firstClaim = (res.claims || [])[0];
  //       this.repairBillNo = firstClaim?.invoiceNo || null;
  //       this.repairBillDate = firstClaim?.invoiceDate?.substring(0, 10) || null;

  //       if (res.supplierId) this.selectedSupplierId = res.supplierId;
  //     },
  //     error: (err) => {
  //       this.loader.hide();
  //       console.error(err);
  //       this.toaster.show('Could not load the order just approved.', {
  //         classname: 'bg-warning text-white',
  //         delay: 3000
  //       });
  //     }
  //   });
  // }
  preloadOrderFromQueryParam(orderId: number): void {
    this.loader.show();
    this.loadHistoricalInvoiceOrders(0);
    this.warrantyInvoiceService.getWarrantyOrderById(orderId).subscribe({
      next: (res: any) => {
        this.loader.hide();
        
        const firstClaim = (res.claims || [])[0];
        const firstDetail = firstClaim?.details?.[0];

        this.repairBillNo = firstClaim?.invoiceNo || firstDetail?.invoiceNo || res.orderNo || null;
        this.repairBillDate = firstClaim?.invoiceDate || firstDetail?.invoiceDate || res.orderDate || null;
        
        if (!this.invoiceDate) {
          this.invoiceDate = this.formatDate(new Date());
        }

        this.selectedOrders.push({
          id: res.id,
          orderNo: res.orderNo,
          orderDate: res.orderDate,
          batchNo: res.batchNo,
          batchDate: res.batchDate,
          location: res.location,
          locationName: res.locationName,
          claimType: res.claimType,
          supplierId: res.supplierId,
          totalClaims: (res.claims || []).length,
          totalAmount: (res.claims || []).flatMap((c: any) => c.details || [])
            .reduce((sum: number, d: any) => sum + (d.totalAmount || 0), 0),
          isApproved: false,
          claims: (res.claims || []).map((c: any) => ({ ...c, isApproved: false }))
        });

        this.batchNo = res.batchNo;
        this.setLocationFromOrder(res.location, res.locationName);

        if (res.supplierId) this.selectedSupplierId = res.supplierId;
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Could not load the order just approved.', {
          classname: 'bg-warning text-white',
          delay: 3000
        });
      }
    });
  }

  removeOrder(orderId: number): void {
    const remaining = this.selectedOrders.filter(o => o.id !== orderId);

    if (remaining.length === 0) {
      this.toaster.show(
        'Cannot remove the only order on this invoice - use Delete Invoice instead if you want to remove it entirely.',
        { classname: 'bg-warning text-white', delay: 4000 }
      );
      return;
    }

    this.selectedOrders = remaining;

    if (this.invoiceId > 0) {
      this.saveWarrantyInvoice();
    }
  }

  // get isApproved(): boolean {
  //   return this.selectedOrders.some(o => !!o.isApproved);
  // }

  // get hasAnyCheckedOrder(): boolean {
  //   return this.isApproved || this.historicalOrders.some(o => !!o.isApproved);
  // }

  //   get allOrdersApproved(): boolean {
  //  const allOrders = [...this.historicalOrders, ...this.selectedOrders];
  //   return allOrders.length > 0 && allOrders.every(o => !!o.isApproved);
  // }
        // get allOrdersApproved(): boolean {
        //   const claims = [...this.historicalOrders, ...this.selectedOrders]
        //     .flatMap(o => o.claims || []);
        //   return claims.length > 0 && claims.every((c: any) => !!c.isApproved);
        // }

        // get isApproved(): boolean {
        //   return this.selectedOrders.some(o => (o.claims || []).some((c: any) => !!c.isApproved));
        // }

        // get hasAnyCheckedOrder(): boolean {
        //   return this.isApproved ||
        //     this.historicalOrders.some(o => (o.claims || []).some((c: any) => !!c.isApproved));
        // }


  //   toggleSelectAllApproved(checked: boolean): void {
  //    this.selectedOrders.forEach(o => o.isApproved = checked);
  //    this.historicalOrders.forEach(o => o.isApproved = checked);
  //  }

  //  toggleOrderApproval(orderId: number, checked: boolean, historicalInvoiceId?: number): void {
  //    if (historicalInvoiceId) {
  //      const order = this.historicalOrders.find(o => o.id === orderId);
  //      if (order) {
  //        order.isApproved = checked;
  //      }
  //      return;
  //    }

  //    const currentOrder = this.selectedOrders.find(o => o.id === orderId);
  //    if (currentOrder) {
  //      currentOrder.isApproved = checked;
  //    }
  //  }

      //   toggleSelectAllApproved(checked: boolean): void {
      //   [...this.selectedOrders, ...this.historicalOrders].forEach(o => {
      //     (o.claims || []).forEach((c: any) => c.isApproved = checked);
      //     o.isApproved = checked;
      //   });
      // }

      get allOrdersApproved(): boolean {
    const rows = this.invoiceLineRows;
    return rows.length > 0 && rows.every(r => !!r.isApproved);
  }

  get isApproved(): boolean {
    return this.invoiceLineRows.some(r => !r.isHistorical && !!r.isApproved);
  }

  get hasAnyCheckedOrder(): boolean {
    return this.invoiceLineRows.some(r => !!r.isApproved);
  }

  toggleSelectAllApproved(checked: boolean): void {
    [...this.selectedOrders, ...this.historicalOrders].forEach(o => {
      o.isApproved = checked;
      (o.claims || []).forEach((c: any) => {
        c.isApproved = checked;
        const lines = c.details || o.details || [];
        lines.forEach((d: any) => d.isApproved = checked);
      });
    });
  }

  toggleLineApproval(row: any, checked: boolean): void {
    row.isApproved = checked;

    const list = row.isHistorical ? this.historicalOrders : this.selectedOrders;
    const order = list.find(o => o.id === row.orderId);
    if (!order) return;

    const claims = (order.claims && order.claims.length > 0) ? order.claims : [order];
    const claim = claims.find((c: any) => (c.id || order.id) === row.claimId);
    const lines = claim?.details || order.details || [];

    const matchedLine = lines.find((d: any, idx: number) => {
      const dId = d?.id ?? d?.detailId ?? d?.warrantyJcclaimDetailId ?? null;
      if (row.lineId != null && dId != null) return dId === row.lineId;
      const key = `${claim?.id || order.id}_${d?.partCode || ''}_${d?.labourCode || ''}_${d?.quantity ?? 0}_${d?.totalAmount ?? 0}`;
      return key === row.lineKey;
    });

    if (matchedLine) {
      matchedLine.isApproved = checked;
    }

    if (claim) {
      claim.isApproved = lines.length > 0
        ? lines.some((d: any) => !!d.isApproved)
        : checked;
    }

    order.isApproved = claims.some((c: any) => !!c.isApproved);
  }
        toggleOrderApproval(orderId: number, checked: boolean, historicalInvoiceId?: number, claimId?: number): void {
        const list = historicalInvoiceId ? this.historicalOrders : this.selectedOrders;
        const order = list.find(o => o.id === orderId);
        if (!order) return;

    if (claimId != null && order.claims && order.claims.length > 0) {
      const claim = order.claims.find((c: any) => c.id === claimId);
      if (claim) claim.isApproved = checked;
    
      order.isApproved = order.claims.some((c: any) => !!c.isApproved);
      return;
    }

      order.isApproved = checked;
    }

//   toggleSelectAllApproved(checked: boolean): void {
//     const allRows = [...this.historicalOrders, ...this.selectedOrders];
    
//     this.selectedOrders.forEach(o => o.isApproved = checked);
//     this.historicalOrders.forEach(o => o.isApproved = checked);
//   }

//   toggleOrderApproval(orderId: number, checked: boolean, historicalInvoiceId?: number): void {
//     if (historicalInvoiceId) {
//       const order = this.historicalOrders.find(o => o.id === orderId);
//       if (order) {
//         order.isApproved = checked;
//       }
//       return;
//     }

//     const currentOrder = this.selectedOrders.find(o => o.id === orderId);
//     if (currentOrder) {
//       currentOrder.isApproved = checked;
//     }
//   }

//   get allOrdersApproved(): boolean {
//   const allOrders = [...this.historicalOrders, ...this.selectedOrders];
//   return allOrders.length > 0 && allOrders.every(o => !!o.isApproved);
// }

  get totalOrders(): number {
    return this.selectedOrders.length;
  }


private buildInvoiceRowsFromOrders(orders: any[], startSrNo: number, isHistorical: boolean): any[] {
  const rows: any[] = [];
  const processedKeys = new Set<string>(); // Duplicate rows global level var rokhnyasathi
  let srNo = startSrNo;

  (orders || []).forEach(order => {
    const claims = (order.claims && order.claims.length > 0) ? order.claims : [order];

    claims.forEach((claim: any) => {
      const details = claim.details || order.details || [];
      const claimNo = claim.claimNo ? `${claim.claimPrefix || ''}${claim.claimNo}` : (order.orderNo || '');
      const jobCardNo = claim.jobCardNo || order.jobCardNo || '';

      if (details.length === 0) {
        const uniqueKey = `${claimNo}_${jobCardNo}`;
        if (!processedKeys.has(uniqueKey)) {
          processedKeys.add(uniqueKey);
          rows.push(this.mapToRowObject(srNo++, order, claim, {}, true, isHistorical));
        }
      } else {
        details.forEach((line: any, i: number) => {
          const partCode = line?.partCode || line?.labourCode || i;
          //const uniqueKey = `${claimNo}_${jobCardNo}_${partCode}`;
          const uniqueKey = line?.id != null? `line_${line.id}`: `${claimNo}_${jobCardNo}_${partCode}`;

          if (!processedKeys.has(uniqueKey)) {
            processedKeys.add(uniqueKey);
            rows.push(this.mapToRowObject(srNo++, order, claim, line, i === 0, isHistorical));
          }
        });
      }
    });
  });

  return rows;
}


private mapToRowObject(srNo: number, order: any, claim: any, line: any, isFirstLine: boolean, isHistorical: boolean): any {
  // return {
  //   srNo: srNo,
  //   orderId: order.id,
  //   isHistorical: isHistorical,

  //   claimId: claim.id || order.id,
  //   isFirstLineOfClaim: isFirstLine,
  //  // isApproved: !!order.isApproved,
  //  isApproved: claim.isApproved !== undefined ? !!claim.isApproved : !!order.isApproved,
  const lineId = line?.id ?? line?.detailId ?? line?.warrantyJcclaimDetailId ?? null;
    const lineKey = lineId != null
      ? `id:${lineId}`
      : `${claim.id || order.id}_${line?.partCode || ''}_${line?.labourCode || ''}_${line?.quantity ?? 0}_${line?.totalAmount ?? 0}`;

    return {
      srNo: srNo,
      orderId: order.id,
      isHistorical: isHistorical,
      lineKey: lineKey,
      lineId: lineId,

      claimId: claim.id || order.id,
      isFirstLineOfClaim: isFirstLine,
      isApproved: line?.isApproved !== undefined
        ? !!line.isApproved
        : (claim.isApproved !== undefined ? !!claim.isApproved : !!order.isApproved),

    claimNo: claim.claimNo ? `${claim.claimPrefix || ''}${claim.claimNo}` : (order.orderNo || ''),
    claimDate: claim.claimDate || order.orderDate,

    jobCardNo: claim.jobCardNo || order.jobCardNo || '',
    jobCardDate: claim.jobCardDate || order.jobCardDate,

    invoiceNo: claim.invoiceNo || order.invoiceNo || line?.invoiceNo || '',
    invoiceDate: claim.invoiceDate || order.invoiceDate || line?.invoiceDate,
    warrantyInvoicePrefix: isHistorical ? order._invoicePrefix : order.invoicePrefix,
    warrantyInvoiceNo: isHistorical ? order._invoiceNo : order.invoiceNo,
    warrantyInvoiceBatchNo: isHistorical ? order._batchNo : order.invoiceBatchNo,

    serviceHead: claim.serviceHead || order.serviceHead || '',
    kms: claim.kms || order.kms || 0,

    locationName: claim.locationName || order.locationName || '',

    chassisNo: claim.chassisNo || order.chassisNo || '',
    motorNo: claim.motorNo || order.motorNo || '',
    partyName: claim.partyName || order.partyName || '',

    partName: line?.partName || '',
    partDescription: line?.partDescription || '',
    partCode: line?.partCode || '',
    labourCode: line?.labourCode || '',
    labourDescription: line?.labourDescription || '',
    quantity: line?.quantity ?? 0,
    cgstPercent: line?.cgstPercent ?? 0,
    cgstAmount: line?.cgstAmount ?? 0,
    sgstPercent: line?.sgstPercent ?? 0,
    sgstAmount: line?.sgstAmount ?? 0,
    igstPercent: line?.igstPercent ?? 0,
    igstAmount: line?.igstAmount ?? 0,
    totalAmount: line?.totalAmount ?? order.totalAmount ?? 0,
    mrp: line?.mrp ?? 0
  };
}
  get invoiceLineRows(): any[] {
    const historicalRows = this.buildInvoiceRowsFromOrders(this.historicalOrders, 1, true);
    const currentRows = this.buildInvoiceRowsFromOrders(this.selectedOrders, historicalRows.length + 1, false);
    return [...historicalRows, ...currentRows];
  }

  private getSelectedGridDetailIds(): number[] {
  return this.invoiceLineRows
    .filter(r => !r.isHistorical && !!r.isApproved && r.lineId != null)
    .map(r => Number(r.lineId));
}

  saveWarrantyInvoice(navigateAfter: boolean = true): void {
    if (this.saving) return;

    const updatesByInvoiceId = new Map<number, { orderId: number; isApproved: boolean }[]>();
    const deletedInvoiceOrdersToRebatch: any[] = [];

    this.historicalOrders.forEach(o => {
      const histInvoiceId = o._invoiceId;
      if (!histInvoiceId) return;

      if (o._isInvoiceDeleted) {
        if (o.isApproved) {
          deletedInvoiceOrdersToRebatch.push(o);
        }
        return;
      }

      if (!updatesByInvoiceId.has(histInvoiceId)) updatesByInvoiceId.set(histInvoiceId, []);
      updatesByInvoiceId.get(histInvoiceId)!.push({ orderId: o.id, isApproved: !!o.isApproved });
    });

    const hasHistoricalWork = updatesByInvoiceId.size > 0 || deletedInvoiceOrdersToRebatch.length > 0;
    const savingMainInvoice = this.selectedOrders.length > 0;

    if (!savingMainInvoice && !hasHistoricalWork) {
      this.toaster.show('No Warranty Order is linked to this invoice.', { classname: 'bg-warning text-white', delay: 3000 });
      return;
    }

    if (savingMainInvoice) {
      if (!this.dateFrom || !this.dateTo) {
        this.toaster.show('Please select Date From and Date To.', { classname: 'bg-warning text-white', delay: 3000 });
        return;
      }
      if (!this.batchNo || !this.batchDate) {
        this.toaster.show('Batch No / Batch Date missing - please refresh the page.', { classname: 'bg-warning text-white', delay: 3000 });
        return;
      }
      if (!this.invoiceNo || !this.invoiceDate) {
        this.toaster.show('Invoice No / Invoice Date missing - please refresh the page.', { classname: 'bg-warning text-white', delay: 3000 });
        return;
      }
      if (!this.claimType) {
        this.toaster.show('Please select a Claim Type.', { classname: 'bg-warning text-white', delay: 3000 });
        return;
      }
      if (!this.selectedSupplierId) {
        this.toaster.show('Please select a Supplier.', { classname: 'bg-warning text-white', delay: 3000 });
        return;
      }
    }

    const dealerCode = this.storageService.getDealerCode();

    this.saving = true;
    this.loader.show();

    const request$: Observable<any> = savingMainInvoice
      ? (this.invoiceId > 0
          ? this.warrantyInvoiceService.updateWarrantyInvoice({
              id: this.invoiceId,
              dealerCode,
              dateFrom: this.dateFrom,
              dateTo: this.dateTo,
              batchNo: this.batchNo,
              batchDate: this.batchDate,
              invoicePrefix: this.invoicePrefix,
              invoiceNo: this.invoiceNo,
              invoiceDate: this.invoiceDate,
              claimType: this.claimType,
              supplierId: this.selectedSupplierId,
              isApproved: this.isApproved,
              // warrantyOrderIds: this.selectedOrders.map(o => o.id),
              // orderApprovals: this.selectedOrders.map(o => ({ orderId: o.id, isApproved: !!o.isApproved }))
              // warrantyOrderIds: this.selectedOrders.filter(o => !!o.isApproved).map(o => o.id),
              // orderApprovals: this.selectedOrders.filter(o => !!o.isApproved).map(o => ({ orderId: o.id, isApproved: true }))
              warrantyOrderIds: this.selectedOrders.filter(o => (o.claims || []).some((c: any) => c.isApproved) || o.isApproved).map(o => o.id),
              orderApprovals: this.selectedOrders.filter(o => (o.claims || []).some((c: any) => c.isApproved) || o.isApproved).map(o => ({ 
                selectedGridDetailIds: this.getSelectedGridDetailIds(),
                orderId: o.id, 
                isApproved: true
                }))
            })
          : this.warrantyInvoiceService.insertWarrantyInvoice({
              id: this.invoiceId,
              dealerCode,
              dateFrom: this.dateFrom,
              dateTo: this.dateTo,
              batchNo: this.batchNo,
              batchDate: this.batchDate,
              invoicePrefix: this.invoicePrefix,
              invoiceNo: this.invoiceNo,
              invoiceDate: this.invoiceDate,
              claimType: this.claimType,
              supplierId: this.selectedSupplierId,
              isApproved: this.isApproved,
              // warrantyOrderIds: this.selectedOrders.map(o => o.id),
              // orderApprovals: this.selectedOrders.map(o => ({ orderId: o.id, isApproved: !!o.isApproved }))
              // warrantyOrderIds: this.selectedOrders.filter(o => !!o.isApproved).map(o => o.id),
              // orderApprovals: this.selectedOrders.filter(o => !!o.isApproved).map(o => ({ orderId: o.id, isApproved: true }))
              warrantyOrderIds: this.selectedOrders.filter(o => (o.claims || []).some((c: any) => c.isApproved) || o.isApproved).map(o => o.id),
              orderApprovals: this.selectedOrders.filter(o => (o.claims || []).some((c: any) => c.isApproved) || o.isApproved).map(o => ({ 
               selectedGridDetailIds: this.getSelectedGridDetailIds(), 
                orderId: o.id, 
                isApproved: true
                }))
            }))
      : of(null);

    const historicalUpdateRequests$ = Array.from(updatesByInvoiceId.entries())
      .map(([histInvoiceId, updates]) => this.saveHistoricalInvoiceApprovals(histInvoiceId, updates));

    const rebatchRequests$ = deletedInvoiceOrdersToRebatch
      .map(order => this.createNewInvoiceForOrder(order));


forkJoin([request$, ...historicalUpdateRequests$, ...rebatchRequests$]).subscribe({
  next: ([res]: any[]) => {

    this.loader.hide();
    this.saving = false;

    // Get Invoice ID BEFORE resetting it
    const savedId = Number(
      res?.invoiceId ?? res?.id ?? this.invoiceId
    );

    console.log('Saved Invoice Response:', res);
    console.log('Saved Invoice ID:', savedId);
    console.log('Invoice Approved:', this.isApproved);

    this.toaster.show(
      savingMainInvoice
        ? (this.invoiceId > 0
            ? 'Warranty Invoice updated successfully.'
            : 'Warranty Invoice saved successfully.')
        : 'Changes saved successfully.',
      {
        classname: 'bg-success text-white',
        delay: 3000
      }
    );

    sessionStorage.removeItem('pendingWarrantyInvoiceOrder');

    // ERP submission only for approved invoice
    if (savingMainInvoice && this.isApproved && savedId > 0) {
      console.log('Calling ERP API for Invoice:', savedId);
      this.sendToErp(savedId);
    } else {
      console.log('ERP API not called. Invoice is not approved.');
    }

    this.selectedOrders = [];
    this.historicalOrders = [];
    this.invoiceId = 0;

    if (navigateAfter) {
      this.router.navigate(['/warranty-invoice-list']);
    } else {
      this.loadNextInvoiceNumbers();
    }
  },

  error: (err) => {

    this.loader.hide();
    this.saving = false;

    console.error('Warranty Invoice save failed:', err);

    const serverMsg =
      typeof err?.error === 'string'
        ? err.error
        : err?.error?.title ||
          err?.error?.message ||
          'Something went wrong while saving Warranty Invoice.';

    this.toaster.show(serverMsg, {
      classname: 'bg-danger text-white',
      delay: 5000
    });
  }
 });
}


private sendToErp(invoiceId: number): void {

  console.log('Sending Invoice to ERP:', invoiceId);

  this.warrantyInvoiceService.UATWarrantyData(invoiceId)
    .subscribe({

      next: (res) => {

        console.log('ERP API Success:', res);

        this.toaster.show(
          'Warranty Invoice sent to ERP successfully.',
          {
            classname: 'bg-success text-white',
            delay: 3000
          }
        );
      },

      error: (err) => {

        console.error('ERP API Failed:', err);
        console.error('ERP Error Response:', err?.error);

        this.toaster.show(
          'ERP submission failed. Please check console.',
          {
            classname: 'bg-danger text-white',
            delay: 6000
          }
        );
      }
    });
}



// forkJoin([request$, ...historicalUpdateRequests$, ...rebatchRequests$]).subscribe({
//   next: ([res]: any[]) => {
//     this.loader.hide();
//     this.saving = false;

//     this.toaster.show(
//       savingMainInvoice
//         ? (this.invoiceId > 0
//             ? 'Warranty Invoice updated successfully.'
//             : 'Warranty Invoice saved successfully.')
//         : 'Changes saved successfully.',
//       {
//         classname: 'bg-success text-white',
//         delay: 3000
//       }
//     );

//     sessionStorage.removeItem('pendingWarrantyInvoiceOrder');

//     // Update invoice ID when the API returns it.
//     const savedId = res?.invoiceId ?? res?.id;

//     if (savedId != null && Number(savedId) > 0) {
//       this.invoiceId = Number(savedId);
//     }

//     if (navigateAfter) {
//       this.router.navigate(['/warranty-invoice-list']);
//     } else {
//       this.loadHistoricalInvoiceOrders(this.invoiceId);
//     }
//   },
// forkJoin([request$, ...historicalUpdateRequests$, ...rebatchRequests$]).subscribe({
//   next: ([res]: any[]) => {
//     this.loader.hide();
//     this.saving = false;

//     this.toaster.show(
//       savingMainInvoice
//         ? (this.invoiceId > 0
//             ? 'Warranty Invoice updated successfully.'
//             : 'Warranty Invoice saved successfully.')
//         : 'Changes saved successfully.',
//       {
//         classnames: 'bg-success text-white',
//         delay: 3000
//       }
//     );
// forkJoin([request$, ...historicalUpdateRequests$, ...rebatchRequests$]).subscribe({
//   next: ([res]: any[]) => {
//     this.loader.hide();
//     this.saving = false;

//     this.toaster.show(
//       savingMainInvoice
//         ? (this.invoiceId > 0
//             ? 'Warranty Invoice updated successfully.'
//             : 'Warranty Invoice saved successfully.')
//         : 'Changes saved successfully.',
//       {
//         classname: 'bg-success text-white',
//         delay: 3000
//       }
//     );

//     sessionStorage.removeItem('pendingWarrantyInvoiceOrder');

//     this.selectedOrders = [];
//     this.historicalOrders = [];
//     this.invoiceId = 0;
//     // -----------------------------------

//     if (navigateAfter) {
//       this.router.navigate(['/warranty-invoice-list']);
//     } else {
      
//       this.loadNextInvoiceNumbers();
//     }
//   },
  

    // sessionStorage.removeItem('pendingWarrantyInvoiceOrder');

    // const savedOrderIds = this.selectedOrders.map(o => o.id);
    // this.selectedOrders = this.selectedOrders.filter(o => !savedOrderIds.includes(o.id));

  //   sessionStorage.removeItem('pendingWarrantyInvoiceOrder');

  //   const savedOrderIds = this.selectedOrders.map(o => o.id);
  //   this.selectedOrders = this.selectedOrders.filter(o => !savedOrderIds.includes(o.id));

  //   this.historicalOrders = this.historicalOrders.filter(o => !savedOrderIds.includes(o.id));

  //   this.invoiceId = 0;
  //   // ----------------------------------------

  //   // Update invoice ID when the API returns it.
  //   const savedId = res?.invoiceId ?? res?.id;

  //   if (savedId != null && Number(savedId) > 0) {
  //     this.invoiceId = Number(savedId);
  //   }

  //   if (navigateAfter) {
  //     this.router.navigate(['/warranty-invoice-list']);
  //   } else {
  //     this.loadHistoricalInvoiceOrders(this.invoiceId);
  //   }
  // },
//   error: (err) => {
//     this.loader.hide();
//     this.saving = false;

//     console.error('Warranty Invoice save failed:', err);

//     const serverMsg =
//       typeof err?.error === 'string'
//         ? err.error
//         : err?.error?.title ||
//           err?.error?.message ||
//           'Something went wrong while saving Warranty Invoice.';

//     this.toaster.show(serverMsg, {
//       classname: 'bg-danger text-white',
//       delay: 5000
//     });
//   }
// });
//   }


  private saveHistoricalInvoiceApprovals(invoiceId: number, updates: { orderId: number; isApproved: boolean }[]): Observable<any> {
    return this.warrantyInvoiceService.getWarrantyInvoiceById(invoiceId).pipe(
      switchMap((invoice: any) => {
        const orders = invoice?.orders || [];
        const updateMap = new Map(updates.map(u => [u.orderId, u.isApproved]));

        const orderApprovals = orders.map((o: any) => ({
          orderId: o.id,
          isApproved: updateMap.has(o.id) ? updateMap.get(o.id) : !!o.isApproved
        }));

        const model = {
          id: invoice.id,
          dealerCode: this.storageService.getDealerCode(),
          dateFrom: invoice.dateFrom,
          dateTo: invoice.dateTo,
          batchNo: invoice.batchNo,
          batchDate: invoice.batchDate,
          invoicePrefix: invoice.invoicePrefix,
          invoiceNo: invoice.invoiceNo,
          invoiceDate: invoice.invoiceDate,
          claimType: invoice.claimType,
          supplierId: invoice.supplierId,
          isApproved: orderApprovals.some((a: any) => a.isApproved),
          warrantyOrderIds: orders.map((o: any) => o.id),
          orderApprovals
        };

        return this.warrantyInvoiceService.updateWarrantyInvoice(model);
      })
    );
  }

  private createNewInvoiceForOrder(order: any): Observable<any> {
    const dealerCode = this.storageService.getDealerCode();
    return this.warrantyInvoiceService.getNextInvoiceNumbers(dealerCode).pipe(
      switchMap((numbers: any) => {
        const model = {
          id: 0,
          dealerCode,
          dateFrom: this.dateFrom,
          dateTo: this.dateTo,
          batchNo: order.batchNo,
          batchDate: this.formatDate(new Date()),
          invoicePrefix: numbers.invoicePrefix,
          invoiceNo: numbers.invoiceNo,
          invoiceDate: this.formatDate(new Date()),
          claimType: this.claimType,
          supplierId: order.supplierId || this.selectedSupplierId,
          isApproved: true,
          warrantyOrderIds: [order.id],
          orderApprovals: [{ orderId: order.id, isApproved: true }]
        };

        return this.warrantyInvoiceService.insertWarrantyInvoice(model);
      })
    );
  }

  cancel(): void {
    this.router.navigate(['/warranty-invoice']);
  }

  goToInvoiceList(): void {
    this.router.navigate(['/warranty-invoice-list']);
  }

  enableEdit(): void {
    if (this.invoiceId > 0) {
      this.isEditMode = true;
    }
  }

  saveEditedInvoice(): void {
    this.saveWarrantyInvoice();
  }

  cancelEdit(): void {
    this.isEditMode = false;
    if (this.invoiceId > 0) {
      this.loadExistingInvoice(this.invoiceId);
    }
  }

  deleteInvoice(): void {
    if (!(this.invoiceId > 0)) {
      this.toaster.show('Nothing to delete - this invoice has not been saved yet.', {
        classname: 'bg-warning text-white',
        delay: 3000
      });
      return;
    }

    if (!confirm('Are you sure you want to delete this Warranty Invoice? This cannot be undone from this screen.')) {
      return;
    }

    this.loader.show();
    this.warrantyInvoiceService.deleteWarrantyInvoice(this.invoiceId).subscribe({
      next: () => {
        this.loader.hide();
        this.toaster.show('Warranty Invoice deleted successfully.', {
          classname: 'bg-success text-white',
          delay: 3000
        });
        this.router.navigate(['/warranty-invoice-list']);
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toaster.show('Failed to delete the Warranty Invoice.', {
          classname: 'bg-danger text-white',
          delay: 3000
        });
      }
    });
  }
}