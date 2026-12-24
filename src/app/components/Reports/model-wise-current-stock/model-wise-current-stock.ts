// src\app\components\Reports\model-wise-current-stock\model-wise-current-stock.ts
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { NgbDropdownModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';

import { ReportService } from '../../../core/services/report.service';
import { DealerDropdownItem } from '../../../ViewModels/models/UnifiedSaleReportViewModel';
import { ModelWiseStockPivotRow, ModelWiseStockCountFilter } from '../../../ViewModels/models/Model wise stock count.model';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchSelect, SearchSelectOption } from '../../../shared/search-select/search-select';
import { ActivatedRoute } from '@angular/router';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';
@Component({
  selector: 'app-model-wise-current-stock',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTooltipModule, NgbDropdownModule],
  templateUrl: './model-wise-current-stock.html',
  styleUrl: './model-wise-current-stock.scss',
  providers: [ReportService]
})
export class ModelWiseCurrentStockComponent implements OnInit {
  private menuAccess = inject(MenuAccessService);

  private reportService = inject(ReportService);
  private fb            = inject(FormBuilder);
  private route         = inject(ActivatedRoute);

  filterForm!: FormGroup;
  dealerList: DealerDropdownItem[] = [];

  // 26.11.2026 searchable dealer filter (name + code). The list comes from getDealerDropdown(), which the API
  // now scopes: admins get every dealer, a dealer its own, a BG employee only the dealers mapped to them.
  private _dlSrc: any = null;
  private _dlOpts: SearchSelectOption[] = [];
  get dealerOptions(): SearchSelectOption[] {
    if (this._dlSrc !== this.dealerList) {
      this._dlSrc = this.dealerList;
      this._dlOpts = (this.dealerList || []).map((d: any) => ({ value: d.dealerCode, label: d.dealerName || d.dealerCode, sub: d.dealerCode }));
    }
    return this._dlOpts;
  }

  // Pivoted report state: dealers as rows, one column per model.
  // Backend already excludes unmapped models and zero-total rows/columns
  // entirely — this component just renders what it gets.
  modelNames: string[] = [];
  rows: ModelWiseStockPivotRow[] = [];
  columnTotals: { [modelName: string]: number } = {};
  grandTotal = 0;

  readonly SUBMENU_ID = 80;
  canDownload = false;

  isLoading = false;
  exporting = false;

  isDealerUser = false;

  ngOnInit(): void {
    this.isDealerUser = this.checkIsDealerUser();
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);

    this.filterForm = this.fb.group({
      dealerCode: [''],
      fromDate:   [''],
      toDate:     ['']
    });

    this.initDates();
    this.applyQueryParams();
    this.loadDealers();
    this.loadReport();
  }

  initDates(): void {
    this.filterForm.patchValue(getDefaultDateRange());
  }

  // 02.12.2026 local date - toISOString() is UTC, so in IST the 1st of the month became the last day of the previous month
  toISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // 02.12.2026 dashboard drill-down: ?fromDate=yyyy-MM-dd&toDate=yyyy-MM-dd&dealerCode=X override the defaults
  private applyQueryParams(): void {
    const q = this.route.snapshot.queryParamMap;
    const ok = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
    const patch: Record<string, string> = {};
    if (ok(q.get('fromDate'))) patch['fromDate'] = q.get('fromDate')!;
    if (ok(q.get('toDate')))   patch['toDate']   = q.get('toDate')!;
    if (q.get('dealerCode'))   patch['dealerCode'] = q.get('dealerCode')!;
    if (Object.keys(patch).length) this.filterForm.patchValue(patch);
  }

  loadDealers(): void {
    this.reportService.getDealerDropdown().subscribe({
      next:  res => { this.dealerList = res || []; },
      error: err => console.error('Dealer dropdown error', err)
    });
  }

  private checkIsDealerUser(): boolean {
    try {
      const token = localStorage.getItem('token');
      if (!token) return false;

      const payload = JSON.parse(atob(token.split('.')[1]));
      const role =
        payload.role ??
        payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ??
        payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role'];

      return typeof role === 'string' && role.toLowerCase() === 'dealer';
    } catch {
      return false;
    }
  }

  private buildFilter(): ModelWiseStockCountFilter {
    const f = this.filterForm.value;
    return {
      dealerCode: f.dealerCode || undefined,
      fromDate:   f.fromDate   || undefined,
      toDate:     f.toDate     || undefined
    };
  }

  loadReport(): void {
    this.isLoading = true;
    this.resetData();

    this.reportService.getModelWiseStockCountReport(this.buildFilter()).subscribe({
      next: res => {
        this.modelNames   = res?.modelNames   || [];
        this.rows         = res?.rows         || [];
        this.columnTotals = res?.columnTotals || {};
        this.grandTotal   = res?.grandTotal   || 0;
        this.isLoading    = false;
      },
      error: err => {
        console.error('Model-wise Current Stock error', err);
        this.resetData();
        this.isLoading = false;
      }
    });
  }

  private resetData(): void {
    this.modelNames   = [];
    this.rows         = [];
    this.columnTotals = {};
    this.grandTotal   = 0;
  }

  onSearch(): void { this.loadReport(); }

  // ---------- 04.12.2026 dealer dropdown with checkboxes (several dealers; none ticked = all) ----------
  dealerSearch = '';
  get dealerCodes(): string[] {
    return (this.filterForm?.get('dealerCode')?.value || '').toString().split(',').map((c: string) => c.trim()).filter(Boolean);
  }
  private setDealerCodes(codes: string[]): void {
    this.filterForm.get('dealerCode')?.setValue(codes.join(','));
    this.loadReport();
  }
  get dealerShown(): SearchSelectOption[] {
    const q = this.dealerSearch.trim().toLowerCase();
    return q ? this.dealerOptions.filter(d => `${d.value} ${d.label}`.toLowerCase().includes(q)) : this.dealerOptions;
  }
  get dealerLabel(): string {
    const codes = this.dealerCodes;
    if (!codes.length) return 'All Dealers';
    if (codes.length === 1) {
      const d = this.dealerOptions.find(x => x.value === codes[0]);
      return d ? `${d.value} - ${d.label}` : codes[0];
    }
    return `${codes.length} dealers selected`;
  }
  isDealerPicked(code: string): boolean { return this.dealerCodes.includes(code); }
  toggleDealer(code: string): void {
    const codes = this.dealerCodes;
    this.setDealerCodes(codes.includes(code) ? codes.filter(c => c !== code) : [...codes, code]);
  }
  pickAllDealers(): void { if (this.dealerCodes.length) this.setDealerCodes([]); }

  // ---------- 04.12.2026 KPI cards (same figures as the Stock Analytics dashboard) ----------
  get stockedDealerCount(): number { return this.rows.filter(r => (r.total ?? 0) > 0).length; }
  get stockedModels(): { name: string; units: number }[] {
    return this.modelNames
      .map(m => ({ name: m, units: this.columnTotal(m) }))
      .filter(m => m.units > 0)
      .sort((a, b) => b.units - a.units);
  }
  get topModelPct(): number {
    const top = this.stockedModels[0];
    return top && this.grandTotal ? Math.round((top.units / this.grandTotal) * 100) : 0;
  }
  get avgPerDealer(): number { return this.stockedDealerCount ? Math.round(this.grandTotal / this.stockedDealerCount) : 0; }
  get periodText(): string {
    const f = (s: string) => (s || '').split('-').reverse().join('.');
    const v = this.filterForm?.value || {};
    return v.fromDate && v.toDate ? `${f(v.fromDate)} – ${f(v.toDate)}` : 'All dates';
  }
  get dealerText(): string { return this.dealerCodes.length ? this.dealerLabel : 'All dealers'; }

  onReset(): void {
    this.filterForm.reset({ dealerCode: '', fromDate: '', toDate: '' });
    this.initDates();
    this.loadReport();
  }

  // Returns null for zero/missing values so the template can render a
  // blank/dash instead of a visually noisy "0" in the pivot cell.
  cell(row: ModelWiseStockPivotRow, model: string): number | null {
    const val = row.modelCounts?.[model] || 0;
    return val > 0 ? val : null;
  }

  columnTotal(model: string): number {
    return this.columnTotals?.[model] || 0;
  }

  async exportToExcel(): Promise<void> {
    if (this.exporting) return;
    if (!this.rows.length) {
      window.alert('There are no rows to export.');
      return;
    }

    this.exporting = true;
    await new Promise<void>(resolve => setTimeout(resolve, 0));
    try {
      const headers = ['Dealer Code', 'Dealer Name', ...this.modelNames, 'Total'];

      const rows = this.rows.map(r => [
        r.dealerCode,
        r.dealerName,
        ...this.modelNames.map(m => r.modelCounts?.[m] || 0),
        r.total
      ]);

      const totalsRow = [
        '', 'Grand Total',
        ...this.modelNames.map(m => this.columnTotal(m)),
        this.grandTotal
      ];
      const { fromDate, toDate } = this.filterForm.getRawValue();
      exportExcelFile(headers, [...rows, totalsRow], `ModelWiseCurrentStock_${fromDate}_to_${toDate}.xlsx`, 'Current Stock');
    } catch (error) {
      console.error('Failed to export model-wise current stock.', error);
      window.alert('Unable to export Excel file.');
    } finally {
      this.exporting = false;
    }
  }
}