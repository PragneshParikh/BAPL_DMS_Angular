// src\app\components\Reports\model-wise-sale-report\model-wise-sale-report.ts
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';

import { ReportService } from '../../../core/services/report.service';
import { DealerDropdownItem } from '../../../ViewModels/models/UnifiedSaleReportViewModel';
import {
  ModelWiseSaleCountFilter,
  ModelWiseSalePivotRow
} from '../../../ViewModels/models/model-wise-sale-countModel';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { SearchSelect, SearchSelectOption } from '../../../shared/search-select/search-select';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';
@Component({
  selector: 'app-model-wise-sale-report',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, NgbTooltipModule, SearchSelect],
  templateUrl: './model-wise-sale-report.html',
  providers: [ReportService]
})
export class ModelWiseSaleReportComponent implements OnInit {
  private menuAccess = inject(MenuAccessService);
  readonly SUBMENU_ID = 79;
  canDownload = false;

  private reportService = inject(ReportService);
  private fb            = inject(FormBuilder);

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
  rows: ModelWiseSalePivotRow[] = [];
  columnTotals: { [modelName: string]: number } = {};
  grandTotal = 0;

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
    this.loadDealers();
    this.loadReport();
  }

  initDates(): void {
    this.filterForm.patchValue(getDefaultDateRange());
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

  loadDealers(): void {
    this.reportService.getDealerDropdown().subscribe({
      next:  res => { this.dealerList = res || []; },
      error: err => console.error('Dealer dropdown error', err)
    });
  }

  private buildFilter(): ModelWiseSaleCountFilter {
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

    this.reportService.getModelWiseSaleCountReport(this.buildFilter()).subscribe({
      next: res => {
        this.modelNames   = res?.modelNames   || [];
        this.rows         = res?.rows         || [];
        this.columnTotals = res?.columnTotals || {};
        this.grandTotal   = res?.grandTotal   || 0;
        this.isLoading    = false;
      },
      error: err => {
        console.error('Model Wise Sale Report error', err);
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

  onReset(): void {
    this.filterForm.reset({ dealerCode: '', fromDate: '', toDate: '' });
    this.initDates();
    this.loadReport();
  }

  // Returns null for zero/missing values so the template can render a
  // blank/dash instead of a visually noisy "0" in the pivot cell.
  cell(row: ModelWiseSalePivotRow, model: string): number | null {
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
      exportExcelFile(headers, [...rows, totalsRow], `ModelWiseSaleReport_${fromDate}_to_${toDate}.xlsx`, 'Model Wise Sales');
    } catch (error) {
      console.error('Failed to export model-wise sale report.', error);
      window.alert('Unable to export Excel file.');
    } finally {
      this.exporting = false;
    }
  }
}