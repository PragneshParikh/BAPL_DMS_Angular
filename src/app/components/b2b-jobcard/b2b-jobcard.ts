import { SearchSelect } from '../../shared/search-select/search-select';
//src\app\components\b2b-jobcard\b2b-jobcard.ts
// B2B Job Card list (/b2bjobcards, MenuMaster 160) - 24.11.2026. Same layout as the B2C /job-card list; data from the
// JobCardScanner database through api/b2b-jobcard (B2BJobcardService). B2C job cards are not shown here.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { StorageService } from '../../core/services/storage';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { ToastService } from '../../shared/toaster/toast-service';
import { B2BJobcardService } from './services/b2b-jobcard.service';
import { JobCardService } from '../../core/services/job-card-service';
import { readDashboardDrill, drillStatusLabel, drillDay } from '../../shared/dashboard-drill';
import { getDefaultDateRange } from '../../shared/date-range';
import { B2B_STATUSES, B2BDealer, B2BJobCardFilter, B2BJobCardListRow, B2BWorkshop } from './models/b2b-jobcard.model';
import { LocationMasterService } from '../../core/services/location-master-service';

@Component({
  selector: 'app-b2b-jobcard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbPaginationModule, NgbTooltipModule, SearchSelect],
  templateUrl: './b2b-jobcard.html',
  styleUrl: './b2b-jobcard.scss',
})
export class B2BJobcard implements OnInit {
  readonly SUBMENU_ID = 160;
  readonly statuses = B2B_STATUSES;

  canCreate = false;
  canEdit = false;
  isAdmin = false;

  dealers: B2BDealer[] = [];
  workshops: B2BWorkshop[] = [];
  dealerMessage = '';

  /** defaults: All Dealers / All Locations / All Status */
  filter: B2BJobCardFilter = { pageIndex: 1, pageSize: 10, dealerCode: null, serviceLocationCode: '', status: null };
  rows: B2BJobCardListRow[] = [];
  totalRecords = 0;
  loading = false;
  error = '';
  private searchTimer: any;

  // 29.12.2026 B2B job cards are now made in DMS (dbo.JobCardHeader, InwardType B2B) - default view.
  // "Old (JobCardScanner)" shows the earlier B2B job cards, read-only.
  source: 'dms' | 'scanner' = 'dms';
  dmsAll: any[] = [];
  get dmsRows(): any[] {
    const start = (this.filter.pageIndex - 1) * this.filter.pageSize;
    return this.dmsAll.slice(start, start + this.filter.pageSize);
  }

  // 19.12.2026 opened from a dashboard count: its dates and, for Open / Closed / MT pending, that group
  readonly drill = readDashboardDrill();
  get drillLabel(): string {
    const s = drillStatusLabel((this.filter.statusGroup as any) ?? null);
    const h = this.filter.serviceHead ? `Service Head: ${this.filter.serviceHead}` : '';
    return [s, h].filter(Boolean).join(' · ');
  }
  get drillRange(): string { return `${drillDay(this.filter.fromDate ?? null)} – ${drillDay(this.filter.toDate ?? null)}`; }

  clearDrill(): void {
    this.filter.statusGroup = null;
    this.filter.serviceHead = null;
    this.search();
  }

  constructor(
    private api: B2BJobcardService,
    private storage: StorageService,
    private menuAccess: MenuAccessService,
    private toaster: ToastService,
    private router: Router,
    private jobCardApi: JobCardService,
    private locationService: LocationMasterService
  ) {}

  ngOnInit(): void {
    const role = (this.storage.getRole() || '').toLowerCase();
    this.isAdmin = role === 'superadmin' || role === 'admin';
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = this.menuAccess.canEdit(this.SUBMENU_ID);

    const dateRange = getDefaultDateRange();
    this.filter.fromDate = this.drill.from ?? dateRange.fromDate;
    this.filter.toDate = this.drill.to ?? dateRange.toDate;
    this.filter.statusGroup = this.drill.status;
    this.filter.serviceHead = this.drill.param('serviceHead');   // 24.12.2026
    // the B2B dashboard counts come from JobCardScanner: its drill opens the old list
    // 31.12.2026 only the DMS list now (all job cards are created in this DMS) - the old list is no longer opened
    // if (this.drill.status || this.filter.serviceHead || this.drill.from) this.source = 'scanner';

    if (this.isAdmin) {
      this.api.getDealers().subscribe({
        next: (d) => (this.dealers = d || []),
        error: (e) => (this.dealerMessage = B2BJobcardService.errorText(e, 'Could not load JobCardScanner dealers.'))
      });
    }
    this.initializeDealerAndLoad();
  }

  private initializeDealerAndLoad(): void {
    if (this.isAdmin) {
      this.loadWorkshops();
      this.load();
      return;
    }

    this.loading = true;
    this.api.ensureDealerMapped(this.filter.dealerCode).subscribe({
      next: () => {
        this.loadWorkshops();
        this.load();
      },
      error: () => {
        this.loadWorkshops();
        this.load();
      }
    });
  }

  loadWorkshops(): void {
    this.workshops = [];
    this.dealerMessage = '';
    const dealerCode = this.isAdmin
      ? (this.filter.dealerCode || null)
      : (this.storage.getDealerCode() || null);

    if (!dealerCode && !this.isAdmin) return;

    if (this.source === 'dms') {
      this.locationService.getLocationList(dealerCode as any).subscribe({
        next: (data: any[]) => {
          this.workshops = (data || [])
            .filter(x => Number(x.locareadidNo) === 2)
            .map(x => ({
              locCode: x.locCode,
              locName: x.locname || x.locName || x.locCode
            }));
          if (!this.workshops.length) this.loadScannerWorkshops(dealerCode);
        },
        error: () => this.loadScannerWorkshops(dealerCode)
      });
      return;
    }

    this.loadScannerWorkshops(dealerCode);
  }

  private loadScannerWorkshops(dealerCode: string | null): void {
    this.api.getMasters(this.isAdmin ? dealerCode : null).subscribe({
      next: (m) => {
        this.workshops = m.workshops || [];
        this.dealerMessage = m.dealerMessage || '';
      },
      error: (e) => (this.dealerMessage = B2BJobcardService.errorText(e, 'Could not load workshops.'))
    });
  }

  onDealerChange(): void {
    this.filter.serviceLocationCode = '';
    this.loadWorkshops();
    this.search();
  }

  search(): void {
    this.filter.pageIndex = 1;
    this.load();
  }

  onTextChange(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.search(), 400);
  }

  reset(): void {
    const dealerCode = this.filter.dealerCode;
    const dateRange = getDefaultDateRange();
    this.filter = {
      pageIndex: 1, pageSize: this.filter.pageSize, dealerCode, serviceLocationCode: '', status: null, statusGroup: null, serviceHead: null,
      fromDate: dateRange.fromDate, toDate: dateRange.toDate
    };
    this.load();
  }

  setSource(s: 'dms' | 'scanner'): void {
    if (this.source === s) return;
    this.source = s;
    this.filter.serviceLocationCode = '';
    this.loadWorkshops();
    this.search();
  }

  /** 29.12.2026 B2B job cards saved in DMS: the B2C job card list API, only InwardType = B2B, paged here */
  private loadDms(): void {
    const dealerCode = this.isAdmin ? (this.filter.dealerCode || null) : (this.storage.getDealerCode() || null);
    this.jobCardApi.getJobCardList({
      dealerCode,
      fromDate: this.filter.fromDate || null,
      toDate: this.filter.toDate || null,
      jobNo: this.filter.jobNo && /^\d+$/.test(String(this.filter.jobNo).trim()) ? Number(this.filter.jobNo) : null,
      customerName: this.filter.customerName || null,
      chassisNo: this.filter.chassisNo || null,
      registerNo: this.filter.regNo || null,
      serviceLocation: this.filter.serviceLocationCode || null
    }).subscribe({
      next: (res: any) => {
        const list: any[] = Array.isArray(res) ? res : (res?.data || []);
        const status = (this.filter.status || '').toString().toLowerCase();
        const selectedWorkshop = this.workshops.find(w => w.locCode === this.filter.serviceLocationCode);
        const locationValues = selectedWorkshop
          ? [selectedWorkshop.locCode, selectedWorkshop.locName].filter(Boolean).map(v => String(v).trim().toLowerCase())
          : [];
        this.dmsAll = list.filter(r => {
          const rowLocation = String(r?.location || r?.jobCardHeader?.serviceLocationName || '').trim().toLowerCase();
          return String(r?.jobCardHeader?.inwardType || '').toUpperCase() === 'B2B'
            && (!status || String(r?.jobCardHeader?.jobStatus || '').toLowerCase() === status)
            && (!locationValues.length || locationValues.includes(rowLocation));
        });
        this.totalRecords = this.dmsAll.length;
        this.rows = [];
        this.loading = false;
      },
      error: (e) => {
        this.dmsAll = [];
        this.totalRecords = 0;
        this.loading = false;
        this.error = e?.error?.message || 'Could not load B2B job cards.';
      }
    });
  }

  onOpenDms(row: any): void {
    this.router.navigate(['/job-card-addForm/b2b'], { state: { data: row } });
  }

  load(): void {
    this.loading = true;
    this.error = '';
    if (this.source === 'dms') { this.loadDms(); return; }
    this.api.getList(this.filter).subscribe({
      next: (res) => {
        this.rows = res?.data || [];
        this.totalRecords = res?.totalRecords || 0;
        this.loading = false;
      },
      error: (e) => {
        this.rows = [];
        this.totalRecords = 0;
        this.loading = false;
        this.error = B2BJobcardService.errorText(e, 'Could not load B2B job cards.');
      }
    });
  }

  pageChange(page: number): void {
    this.filter.pageIndex = page;
    if (this.source === 'dms') return;   // paged on the page
    this.load();
  }

  onAdd(): void {
    if (!this.canCreate) {
      this.toaster.show('You do not have create rights for B2B Job Card.', { classname: 'bg-warning text-dark', delay: 4000 });
      return;
    }
    // 29.12.2026 new B2B job card: DMS job card form, InwardType B2B
    this.router.navigate(['/job-card-addForm/b2b']);
  }

  onOpen(row: B2BJobCardListRow): void {
    this.router.navigate(['/b2bjobcards', row.id]);
  }

  statusClass(status: string | null | undefined): string {
    switch (status) {
      case 'Open': return 'bg-primary';
      case 'Closed': return 'bg-success';
      case 'Cancelled': return 'bg-secondary';
      case 'InProgress': return 'bg-info text-dark';
      default: return 'bg-warning text-dark';
    }
  }
}
