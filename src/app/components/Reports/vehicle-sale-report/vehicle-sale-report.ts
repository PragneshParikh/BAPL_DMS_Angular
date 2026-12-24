// src\app\components\Reports\vehicle-sale-report\vehicle-sale-report.ts
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { of, Subject, Subscription } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { OnDestroy } from '@angular/core';
import { StorageService } from '../../../core/services/storage';
import { SearchSelect, SearchSelectOption } from '../../../shared/search-select/search-select';

import { ReportService } from '../../../core/services/report.service';
import { LedgerMasterService } from '../../../core/services/ledger-master';
import { LedgerMaster } from '../../../ViewModels/LedgerMasterViewModel';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { ActivatedRoute } from '@angular/router';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';
import {
  DealerDropdownItem,
  UnifiedSaleReportViewModel,
  UnifiedSaleReportTotals,
  UnifiedSaleReportFilter
} from '../../../ViewModels/models/UnifiedSaleReportViewModel';

@Component({
  selector: 'app-vehicle-sale-report',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTooltipModule, SearchSelect],
  templateUrl: './vehicle-sale-report.html',
  providers: [ReportService]
})
export class VehicleSaleReportComponent implements OnInit, OnDestroy {
  private menuAccess = inject(MenuAccessService);
  readonly SUBMENU_ID = 43;
  canDownload = false;

  private reportService       = inject(ReportService);
  private ledgerMasterService = inject(LedgerMasterService);
  private fb                  = inject(FormBuilder);
  private storage             = inject(StorageService);
  private route               = inject(ActivatedRoute);
  private autoSub?: Subscription;
  /** a newer load was started - drop the older response (auto search fires often) */
  private loadSeq = 0;

  filterForm!: FormGroup;
  dealerList: DealerDropdownItem[] = [];
  /** 26.11.2026 searchable dealer filter (code / name) */
  dealerOptions: SearchSelectOption[] = [];
  financierList: LedgerMaster[] = [];

  // NEW — SuperAdmins can browse this report across every dealer, so they
  // keep the "Dealer" picker. Everyone else is always restricted server-side
  // to their own dealer's data now (see ReportController.GetVehicleSaleBillReport),
  // so the picker can't actually change what comes back — hide it and skip
  // the dealer-dropdown API call entirely rather than show a control that
  // does nothing.
  isSuperAdmin = false;

  reportData: UnifiedSaleReportViewModel[] = [];
  totals:     UnifiedSaleReportTotals | null = null;
  isLoading = false;
  exporting = false;

  // Vehicle Sale Bill is now the single source of truth — it already
  // returns every field the table/CSV need, so we just pull everything
  // that matches the filter in one shot (no UI pagination controls exist).
  pageIndex    = 1;
  pageSize     = 100000;
  totalRecords = 0;

  saleTypeList     = ['Cash', 'Credit'];
  customerTypeList = ['B2C', 'B2B'];
  billTypeList     = [
    { id: 1, name: 'Tax Invoice' },
    { id: 2, name: 'Counter Sale' }
  ];
  statusList = ['PerformaCreated', 'Invoiced', 'Pending', 'Invalid'];

  ngOnInit(): void {
    this.filterForm = this.fb.group({
      dealerCode:   [''],
      fromDate:     [''],
      toDate:       [''],
      saleType:     [''],
      customerType: [''],
      billType:     [''],
      status:       [''],
      chassisNo:    [''],
      saleBillNo:   [''],
      financier:    [''],
      search:       ['']
    });

    this.isSuperAdmin = this.checkIsSuperAdmin();
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);

    this.initDates();
    this.applyQueryParams();

    if (this.isSuperAdmin) {
      this.loadDealers();
    }

    this.loadReport();

    // 26.11.2026 auto search: dropdowns / dates reload at once, typed boxes after a short pause
    this.autoSub = this.filterForm.valueChanges
      .pipe(
        debounceTime(450),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b))
      )
      .subscribe(() => this.onSearch());
  }

  ngOnDestroy(): void {
    this.autoSub?.unsubscribe();
  }

  /**
   * ASSUMPTION — I don't have this project's actual auth/token service, so
   * this reads the role the same flat way the Login API's JSON response
   * shape suggests it might be stored (`role` in localStorage). If this app
   * already keeps auth state in a shared AuthService/TokenService instead,
   * replace the body of this one method with a call into that
   * (e.g. `return this.authService.hasRole('SuperAdmin');`) — nothing else
   * in this component needs to change, since everything else here just
   * depends on `isSuperAdmin` being set correctly.
   *
   * NOTE — this is now duplicated in the D2D report component too. Worth
   * pulling into one shared service/helper once the real auth check is
   * wired in, so it only needs fixing in one place.
   */
  private checkIsSuperAdmin(): boolean {
    // 26.11.2026 - role is stored as 'SuperAdmin' or 'superadmin' depending on the login;
    // the exact-case check hid the Dealer filter for SuperAdmin. Same check as the other pages.
    const role = (this.storage.getRole() || '').toLowerCase();
    return role === 'superadmin' || role === 'admin';   // the API shows all dealers to both
  }

  // 02.12.2026 dashboard drill-down: ?fromDate=yyyy-MM-dd&toDate=yyyy-MM-dd&dealerCode=X override the defaults
  private applyQueryParams(): void {
    const q = this.route.snapshot.queryParamMap;
    const ok = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    const patch: Record<string, string> = {};
    if (ok(q.get('fromDate'))) patch['fromDate'] = q.get('fromDate')!;
    if (ok(q.get('toDate')))   patch['toDate']   = q.get('toDate')!;
    if (q.get('dealerCode'))   patch['dealerCode'] = q.get('dealerCode')!;
    // 03.12.2026 Sales Analytics "Cash Sales" / "Financed Sales" cards open with their Sale Type
    const st = (q.get('saleType') || '').trim();
    const stHit = this.saleTypeList.find(x => x.toLowerCase() === st.toLowerCase());
    if (stHit) patch['saleType'] = stHit;
    // 03.12.2026 Sales Analytics "Financed Sales Report": a financier opens the report for that financier only
    const fin = (q.get('financier') || '').trim();
    if (fin) patch['financier'] = fin;
    if (Object.keys(patch).length) this.filterForm.patchValue(patch, { emitEvent: false });
  }

  /** 03.12.2026 several dealers sent from a dashboard (the dealer box only shows one) */
  get dashboardDealers(): string[] {
    const v = (this.filterForm?.value?.dealerCode || '').toString();
    return v.includes(',') ? v.split(',').map((c: string) => c.trim()).filter(Boolean) : [];
  }

  clearDashboardDealers(): void {
    this.filterForm.patchValue({ dealerCode: '' });
  }

  initDates(): void {
    this.filterForm.patchValue(getDefaultDateRange(), { emitEvent: false });
  }

  loadDealers(): void {
    this.reportService.getDealerDropdown().subscribe({
      next:  res => {
        this.dealerList = res || [];
        this.dealerOptions = this.dealerList.map(d => ({ value: d.dealerCode, label: d.dealerName, sub: d.dealerCode }));
      },
      error: err => console.error('Dealer dropdown error', err)
    });
  }

  private buildFilter(): UnifiedSaleReportFilter {
    const f = this.filterForm.value;
    return {
      dealerCode:   f.dealerCode   || undefined,
      fromDate:     f.fromDate     || undefined,
      toDate:       f.toDate       || undefined,
      saleType:     f.saleType     || undefined,
      customerType: f.customerType || undefined,
      billType:     f.billType ? Number(f.billType) : undefined,
      status:       f.status       || undefined,
      chassisNo:    f.chassisNo    || undefined,
      saleBillNo:   f.saleBillNo   || undefined,
      financier:    f.financier    || undefined,
      search:       f.search       || undefined,
      pageIndex:    this.pageIndex,
      pageSize:     this.pageSize
    };
  }

  // ── Single API call. The backend query already joins in dealer, location,
  // customer, and vehicle data, so there's nothing left to merge here.
  loadReport(): void {
    this.isLoading  = true;
    this.reportData = [];
    this.totals     = null;

    const filter = this.buildFilter();
    const seq = ++this.loadSeq;

    this.reportService.getVehicleSaleBillReport(filter)
      .pipe(catchError(err => {
        console.error('Vehicle Sale Bill API error:', err);
        return of(null);
      }))
      .subscribe({
        next: (res) => {
          if (seq !== this.loadSeq) return;   // an older request finished late
          const rows = (res?.data || []).map(r => this.normalizeAliases({ ...r }));
          rows.forEach((r, i) => r.srNo = i + 1);

          this.reportData   = rows;
          this.totalRecords = res?.totalRecords ?? rows.length;

          this.totals = {
            totalRecords:      res?.totalRecords ?? rows.length,
            totalItemRate:     res?.totalItemRate ?? this.sum(rows, 'itemRate'),
            totalTaxable:      res?.totalTaxable ?? this.sum(rows, 'taxableAmount'),
            totalSgst:         res?.totalSgst ?? this.sum(rows, 'sgstAmount'),
            totalCgst:         res?.totalCgst ?? this.sum(rows, 'cgstAmount'),
            totalIgst:         res?.totalIgst ?? this.sum(rows, 'igstAmount'),
            totalFameII:       res?.totalFameII ?? this.sum(rows, 'fameIIDiscount'),
            totalRegistration: res?.totalRegistration ?? this.sum(rows, 'regAmount'),
            totalInsurance:    res?.totalInsurance ?? this.sum(rows, 'insuranceAmount'),
            grandTotal:        res?.grandTotal ?? this.sum(rows, 'finalAmount'),
            totalAmount:       this.sum(rows, 'totalAmount'),
          };

          this.isLoading = false;
        },
        error: err => {
          console.error('Report load error', err);
          this.isLoading = false;
        }
      });
  }

  private sum(rows: UnifiedSaleReportViewModel[], key: keyof UnifiedSaleReportViewModel): number {
    return rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);
  }

  // Fills known alias pairs so the template/CSV never see a blank field
  // just because the API used a different name for the same value.
  private normalizeAliases(r: UnifiedSaleReportViewModel): UnifiedSaleReportViewModel {
    r.chassisNo        = r.chassisNo        ?? r.chasisNo;
    r.chasisNo         = r.chasisNo         ?? r.chassisNo;
    r.motorNo          = r.motorNo          ?? r.motorNumber;
    r.motorNumber      = r.motorNumber      ?? r.motorNo;
    r.financier        = r.financier        ?? r.financeBy;
    r.financeBy        = r.financeBy        ?? r.financier;
    r.modelDescription = r.modelDescription ?? r.modelName;
    r.modelName        = r.modelName        ?? r.modelDescription;
    r.executiveName    = r.executiveName    ?? r.salesExecutive;
    r.salesExecutive   = r.salesExecutive   ?? r.executiveName;
    r.address1         = r.address1         ?? (r as any).partyAddress;
    r.email            = r.email            ?? r.partyEmail;
    r.subsidyAmount    = r.subsidyAmount     ?? (r as any).subsidyAmnt;
    return r;
  }

  onSearch(): void { this.pageIndex = 1; this.loadReport(); }

  onReset(): void {
    this.filterForm.reset({
      dealerCode: '', fromDate: '', toDate: '', saleType: '',
      customerType: '', billType: '', status: '',
      chassisNo: '', saleBillNo: '', financier: '', search: ''
    }, { emitEvent: false });
    this.initDates();
    this.pageIndex = 1;
    this.loadReport();
  }

  formatDate(v: any): string {
    if (!v) return '-';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '-';
    return `${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`;
  }

  getBillTypeName(id?: number | string): string {
    return this.billTypeList.find(b => b.id === Number(id))?.name
      ?? (id != null ? String(id) : '-');
  }

  exportToCSV(): void {
    if (!this.reportData.length) return;

    const { headers, rows } = this.getExportRows();
    const esc = (v: any) => `"${(v == null ? '' : String(v)).replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `VehicleSaleReport_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async exportToExcel(): Promise<void> {
    if (this.exporting || this.isLoading) return;
    if (!this.reportData.length) {
      window.alert('There are no rows to export for the selected filters.');
      return;
    }

    this.exporting = true;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    try {
      const { headers, rows } = this.getExportRows();
      const { fromDate, toDate } = this.filterForm.getRawValue();
      exportExcelFile(
        headers,
        rows,
        `VehicleSaleReport_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`,
        'Vehicle Sales'
      );
    } catch (error) {
      console.error('Failed to export vehicle sale report.', error);
      window.alert('Unable to export Excel file.');
    } finally {
      this.exporting = false;
    }
  }

  private getExportRows(): { headers: string[]; rows: (string | number | boolean | null | undefined)[][] } {
    const headers = [
      'Sr No','Sale Bill No','Invoice No','Sale Date','Status','Booking ID',
      'Dealer Code','Dealer Name','Dealer City','Dealer State','Location','Loc Code','Location City',
      'Customer Name','Billing Name','Customer Type','Mobile','Customer City','Customer State',
      'Address','Email','PIN','Gender','DOB','Account Type','Party Email','Occupation',
      'Sale Type','Bill Type','Financier','Finance By','Financer Code',
      'Sales Executive','Executive Name','Prospect Name',
      'Chassis No','Motor No','Item Code','Model Code','Model Name','Model Desc',
      'OEM Model','Colour','Color Code','HSN','Vehicle Group','Mfg Year',
      'Reg No','Ins No','Dispatch Date',
      'Battery No','Battery No 2','Battery No 3','Battery No 4','Battery No 5','Battery No 6',
      'Battery Capacity','Battery','Battery Make','Battery Type','Charger No','Controller No','VCU',
      'Item Rate','Pre-GST Disc','Taxable','SGST %','SGST Amt','CGST %','CGST Amt',
      'IGST %','IGST Amt','FAME II','Reg Amt','Insurance','Post-GST Disc',
      'Final Amount','Total Amount','Subsidy Amount','FAME II Req'
    ];

    const rows = this.reportData.map(x => [
      x.srNo, x.saleBillNo, x.invoiceNo,
      this.formatDate(x.saleDate), x.status, x.bookingId,
      x.dealerCode, x.dealerName, x.dealerCity, x.dealerState, x.location, x.locCode, x.locCity,
      x.customerName, x.billingName, x.customerType, x.customerMobile,
      x.customerCity, x.customerState, x.address1, x.email, x.pin,
      x.gender, this.formatDate(x.dob), x.accountType, x.partyEmail, x.occupation,
      x.saleType, this.getBillTypeName(x.billType), x.financier, x.financeBy, x.financerCode,
      x.salesExecutive, x.executiveName, x.prospectName,
      x.chassisNo || x.chasisNo, x.motorNo || x.motorNumber,
      x.itemCode, x.modelCode, x.modelName, x.modelDescription,
      x.oemModelName, x.colour, x.colorCode, x.hsn, x.vehicleGroup, x.mfgYear,
      x.regNo, x.insNo, this.formatDate(x.dispatchDate),
      x.batteryNo, x.batteryNo2, x.batteryNo3, x.batteryNo4, x.batteryNo5, x.batteryNo6,
      x.batteryCapacity, x.battery, x.batteryMake, x.batteryType, x.chargerNo, x.controllerNo, x.vcu,
      x.itemRate ?? '', x.preGstDiscount ?? '', x.taxableAmount ?? '',
      x.sgstPer ?? '', x.sgstAmount ?? '', x.cgstPer ?? '', x.cgstAmount ?? '',
      x.igstPer ?? '', x.igstAmount ?? '', x.fameIIDiscount ?? '',
      x.regAmount ?? '', x.insuranceAmount ?? '', x.postGstDiscount ?? '',
      x.finalAmount ?? '', x.totalAmount ?? '', x.subsidyAmount ?? '',
      x.fameIIRequired != null ? (x.fameIIRequired ? 'YES' : 'NO') : ''
    ]);

    return { headers, rows };
  }
}