import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { PrefixService } from './prefix';
import { StorageService } from './storage';

interface PrefixRouteMapping {
  moduleName: string;
  pageName: string;
  billingType?: number;
}

@Injectable({ providedIn: 'root' })
export class PrefixPageService implements OnDestroy {
  private navigationSubscription?: Subscription;
  private actionObserver?: MutationObserver;
  private missingPageName: string | null = null;
  private readonly managedActionButtons = new WeakSet<HTMLButtonElement>();
  private readonly originalActionTitles = new WeakMap<HTMLButtonElement, string>();
  private activeCheck: string | null = null;
  private lastCheckedUrl: string | null = null;

  private readonly routeMappings: Record<string, PrefixRouteMapping> = {
    'counter-bill': { moduleName: 'counter_bill', pageName: 'Counter Bill' },
    'add-counter-bill': { moduleName: 'counter_bill', pageName: 'Counter Bill' },
    'print-counter-bill': { moduleName: 'counter_bill', pageName: 'Counter Bill' },
    'purchase-order': { moduleName: 'purchase_order', pageName: 'Purchase Order' },
    'vehicle-po': { moduleName: 'purchase_order', pageName: 'Parts Purchase Order' },
    'parts-po': { moduleName: 'purchase_order', pageName: 'Parts Purchase Order' },
    'parts-po-list': { moduleName: 'purchase_order', pageName: 'Parts Purchase Order' },
    'vehicle-po-list': { moduleName: 'purchase_order', pageName: 'Vehicle Purchase Order' },
    'repair-bill': { moduleName: 'Repair_bill', pageName: 'Repair Bill' },
    'repair-bill-list': { moduleName: 'Repair_bill', pageName: 'Repair Bill' },
    'hsrp-order': { moduleName: 'hsrp_order', pageName: 'HSRP Order' },
    'vehicle-sale-bill': { moduleName: 'sale_bill', pageName: 'Vehicle Sale Bill' },
    'add-vehicle-sale-bill': { moduleName: 'sale_bill', pageName: 'Vehicle Sale Bill' },
    'receipt-entry': { moduleName: 'receipt_entry', pageName: 'Receipt Entry' },
    'vehicle-stock-transfer': { moduleName: 'vehicle_transfer', pageName: 'Vehicle Stock Transfer' },
    'vehicle-stock-transfer-list': { moduleName: 'vehicle_transfer', pageName: 'Vehicle Stock Transfer' },
    'job-card': { moduleName: 'job_card', pageName: 'Job Card' },
    'job-card-addform': { moduleName: 'job_card', pageName: 'Job Card' },
    'material-transfer': { moduleName: 'material_transfer', pageName: 'Material Transfer' },
    'material-transfer-detail': { moduleName: 'material_transfer', pageName: 'Material Transfer' },
    'part-inward': { moduleName: 'part_inward', pageName: 'Parts Inward' },
    'stock-adjustment': { moduleName: 'stock_adjustment', pageName: 'Stock Adjustment' },
    'dealer-master': { moduleName: 'dealer_master', pageName: 'Dealer Master' }
  };

  constructor(
    private router: Router,
    private prefixService: PrefixService,
    private storage: StorageService,
    private zone: NgZone
  ) {}

  start(): void {
    if (this.navigationSubscription) return;
    this.navigationSubscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => this.checkForUrl(event.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
    this.actionObserver?.disconnect();
    if (this.applyFrame !== undefined) cancelAnimationFrame(this.applyFrame);
  }

  private checkForUrl(url: string): void {
    if (!url || url === this.lastCheckedUrl) return;
    this.lastCheckedUrl = url;

    const role = (this.storage.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    if (role === 'admin' || role === 'superadmin' ||
      this.storage.isEmployeeLogin()) {
      this.missingPageName = null;
      this.applyMissingPrefixToActions();
      return;
    }

    const dealerCode = (this.storage.getDealerCode() || '').trim();
    if (!dealerCode || this.storage.getAllDealerCodes().length === 0) return;

    const firstSegment = url.split('?')[0].replace(/^\/+/, '').split('/')[0].toLowerCase();
    const mapping = this.routeMappings[firstSegment];
    if (!mapping) {
      this.missingPageName = null;
      this.applyMissingPrefixToActions();
      return;
    }

    const checkKey = `${dealerCode.toLowerCase()}|${mapping.moduleName}|${firstSegment}`;
    if (this.activeCheck === checkKey) return;
    this.activeCheck = checkKey;

    this.prefixService.getByDealerCode(encodeURIComponent(dealerCode)).subscribe({
      next: (response: unknown) => {
        if (!Array.isArray(response)) {
          this.activeCheck = null;
          return;
        }

        const hasPrefix = response.some((prefix: unknown) => {
          if (!prefix || typeof prefix !== 'object') return false;
          const row = prefix as Record<string, unknown>;
          const sequenceName = String(row['sequenceName'] ?? row['SequenceName'] ?? '').trim();
          const isActive = row['isActive'] === true || row['IsActive'] === true;
          if (sequenceName.toLowerCase() !== mapping.moduleName.toLowerCase() || !isActive) return false;

          if (mapping.billingType == null) return true;
          const billingType = Number(row['billingType'] ?? row['BillingType']);
          return billingType === mapping.billingType;
        });
        const saleBillPrefixMissing = mapping.moduleName === 'sale_bill'
          ? ![1, 2].every(billingType => response.some((prefix: unknown) => {
              if (!prefix || typeof prefix !== 'object') return false;
              const row = prefix as Record<string, unknown>;
              const sequenceName = String(row['sequenceName'] ?? row['SequenceName'] ?? '').trim();
              const isActive = row['isActive'] === true || row['IsActive'] === true;
              const rowBillingType = Number(row['billingType'] ?? row['BillingType']);
              return sequenceName.toLowerCase() === 'sale_bill'
                && isActive
                && rowBillingType === billingType;
            }))
          : false;

        this.activeCheck = null;
        if (!hasPrefix || saleBillPrefixMissing) {
          this.missingPageName = mapping.pageName;
          this.applyMissingPrefixToActions();
          this.startActionObserver();
          void this.showMissingPrefix(dealerCode, mapping.pageName);
        } else {
          this.missingPageName = null;
          this.applyMissingPrefixToActions();
        }
      },
      error: () => {
        this.activeCheck = null;
        this.missingPageName = null;
        this.applyMissingPrefixToActions();
      }
    });
  }

  // 29.12.2026 FIX "Page Unresponsive" / "Aw, Snap! RESULT_CODE_HUNG" for dealer logins on a page without a prefix
  // (e.g. /job-card): the observer watched attributes and its own callback set title / aria-disabled on every Add / Save
  // button each time, which queued new attribute mutations -> endless loop. Now it watches only added / removed
  // elements, runs at most once per frame outside Angular, and changes a button only when it is not already right.
  private applyFrame?: number;

  private startActionObserver(): void {
    if (typeof MutationObserver === 'undefined' || this.actionObserver) return;
    this.zone.runOutsideAngular(() => {
      this.actionObserver = new MutationObserver(() => this.scheduleApply());
      this.actionObserver.observe(document.body, { childList: true, subtree: true });
    });
  }

  private scheduleApply(): void {
    if (this.applyFrame !== undefined) return;
    this.applyFrame = requestAnimationFrame(() => {
      this.applyFrame = undefined;
      this.applyMissingPrefixToActions();
    });
  }

  private applyMissingPrefixToActions(): void {
    if (typeof document === 'undefined') return;
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button'));
    buttons.forEach(button => {
      const label = `${button.textContent ?? ''} ${button.title ?? ''} ${button.getAttribute('aria-label') ?? ''}`
        .trim()
        .toLowerCase();
      const isAddOrSaveAction =
        /(^|\s)(add|save|create|new)(\s|$)/.test(label) ||
        /save\s+as\s+proforma/.test(label);

      if (!isAddOrSaveAction) return;

      if (this.missingPageName) {
        const title = `Configure prefix for ${this.missingPageName} before using this action`;
        if (!this.managedActionButtons.has(button)) {
          this.managedActionButtons.add(button);
          if (!this.originalActionTitles.has(button)) {
            this.originalActionTitles.set(button, button.title);
          }
        }
        if (!button.disabled) button.disabled = true;
        if (button.getAttribute('aria-disabled') !== 'true') button.setAttribute('aria-disabled', 'true');
        if (button.title !== title) button.title = title;
      } else if (this.managedActionButtons.has(button)) {
        button.disabled = false;
        button.removeAttribute('aria-disabled');
        const originalTitle = this.originalActionTitles.get(button) ?? '';
        if (originalTitle) button.title = originalTitle;
        else button.removeAttribute('title');
        this.originalActionTitles.delete(button);
        this.managedActionButtons.delete(button);
      }
    });
  }

  private async showMissingPrefix(_dealerCode: string, pageName: string): Promise<void> {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Prefix Not Configured',
      text: `Prefix is not configured for ${pageName}. Please configure it in Prefix Master.`,
      confirmButtonText: 'Configure Prefix',
      showCancelButton: true,
      cancelButtonText: 'Continue for now',
      allowOutsideClick: false
    });

    if (result.isConfirmed) {
      await this.router.navigate(['/prefix']);
    }
  }
}
