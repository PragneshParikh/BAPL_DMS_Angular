// src\app\components\dashboard\stock-analytics\stock-analytics.ts
// Stock Analytics - unsold vehicle stock from GET Report/model-wise-stock-count (dealer x model pivot),
// for vehicles inwarded (invoice date) in the selected range.
// 04.12.2026: default = this month (Financial Year "Select"); KPI cards open the report with these dates;
// Model Share removed; Stock by Model has its own Financial Year dropdown ("Select" = the page dates).
import { AfterViewInit, Component, ElementRef, NgZone, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ReportService } from '../../../core/services/report.service';
import { ModelWiseStockPivotResponse, ModelWiseStockPivotRow } from '../../../ViewModels/models/Model wise stock count.model';
import { DashboardBase, barChart, hBarChart, COLORS, pct, fyOptions, FyOption, defaultRange, fmtRange } from '../dashboard-kit';
import { DashboardFilter } from '../dashboard-filter';

@Component({
  selector: 'app-stock-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, DashboardFilter],
  templateUrl: './stock-analytics.html',
  styleUrl: './stock-analytics.scss'   // ADDED
})
export class StockAnalytics extends DashboardBase implements OnInit, AfterViewInit {
  @ViewChild('byModel') modelEl?: ElementRef<HTMLDivElement>;
  @ViewChild('byDealer') dealerEl?: ElementRef<HTMLDivElement>;

  loading = false;
  failed = false;
  data: ModelWiseStockPivotResponse | null = null;
  search = '';
  hasData = false;
  hasModelData = false;
  lastUpdated: Date | null = null;
  private viewReady = false;

  // ---- Stock by Model: own Financial Year ('select' = same dates as the page)
  readonly fys: FyOption[] = fyOptions();
  modelFy = 'select';
  modelData: ModelWiseStockPivotResponse | null = null;
  modelLoading = false;

  constructor(private report: ReportService, zone: NgZone, router: Router) {
    super(zone, router);
  }

  ngOnInit(): void { this.load(); }
  ngAfterViewInit(): void { this.viewReady = true; this.render(); }

  load(): void {
    this.loading = true;
    this.failed = false;
    this.report.getModelWiseStockCountReport({ fromDate: this.from, toDate: this.to } as any).subscribe({
      next: d => { this.data = d; this.loading = false; this.lastUpdated = new Date(); if (this.modelFy === 'select') this.modelData = null; setTimeout(() => this.render()); },
      error: () => { this.data = null; this.failed = true; this.loading = false; setTimeout(() => this.render()); }
    });
  }

  /** range the Stock by Model chart uses */
  get modelRange(): { from: string; to: string } {
    if (this.modelFy === 'all') return defaultRange();
    const f = this.fys.find(x => x.key === this.modelFy);
    return f ? { from: f.from, to: f.to } : { from: this.from, to: this.to };
  }
  get modelRangeLabel(): string { const r = this.modelRange; return fmtRange(r.from, r.to); }

  pickModelFy(key: string): void {
    this.modelFy = key;
    if (key === 'select') { this.modelData = null; setTimeout(() => this.render()); return; }
    const r = this.modelRange;
    this.modelLoading = true;
    this.report.getModelWiseStockCountReport({ fromDate: r.from, toDate: r.to } as any).subscribe({
      next: d => { this.modelData = d; this.modelLoading = false; setTimeout(() => this.render()); },
      error: () => { this.modelData = null; this.modelLoading = false; setTimeout(() => this.render()); }
    });
  }

  openModelStock(): void {
    const r = this.modelRange;
    this.go(this.links.modelStock, { fromDate: r.from, toDate: r.to });
  }

  // ---------------------------------------------------------------- KPIs
  get totalStock(): number { return this.data?.grandTotal ?? 0; }
  get modelCount(): number { return Object.values(this.data?.columnTotals ?? {}).filter(v => Number(v) > 0).length; }
  private get stockedDealers(): ModelWiseStockPivotRow[] { return (this.data?.rows ?? []).filter(r => (r.total ?? 0) > 0); }
  get dealerCount(): number { return this.stockedDealers.length; }
  get avgPerDealer(): number | null { return this.dealerCount ? Math.round(this.totalStock / this.dealerCount) : null; }
  get topModel(): { label: string; value: number } | null {
    const e = Object.entries(this.data?.columnTotals ?? {}).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
    return e ? { label: e[0], value: Number(e[1]) } : null;
  }
  get topModelPct(): number { return pct(this.topModel?.value ?? 0, this.totalStock); }

  // ---------------------------------------------------------------- table
  get dealerRows(): ModelWiseStockPivotRow[] {
    const q = this.search.trim().toLowerCase();
    return this.stockedDealers
      .filter(r => !q || `${r.dealerName} ${r.dealerCode}`.toLowerCase().includes(q))
      .sort((a, b) => (b.total ?? 0) - (a.total ?? 0))
      .slice(0, 12);
  }
  topModelsOf(r: ModelWiseStockPivotRow): string {
    return Object.entries(r.modelCounts ?? {})
      .filter(([, v]) => Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .slice(0, 3)
      .map(([m, v]) => `${m} (${v})`)
      .join(', ') || '—';
  }
  sharePct(r: ModelWiseStockPivotRow): number { return pct(r.total ?? 0, this.totalStock); }
  open(): void { this.go(this.links.modelStock, this.rangeParams); }

  // ---------------------------------------------------------------- charts
  private render(): void {
    if (!this.viewReady) return;
    this.resetCharts();
    const toModels = (d: ModelWiseStockPivotResponse | null) => Object.entries(d?.columnTotals ?? {})
      .map(([label, v]) => ({ label, value: Number(v) || 0 }))
      .filter(m => m.value > 0)
      .sort((a, b) => b.value - a.value);
    const models = toModels(this.data);
    const chartModels = this.modelFy === 'select' ? models : toModels(this.modelData);
    this.hasData = models.length > 0;
    this.hasModelData = chartModels.length > 0;

    if (this.hasModelData) {
      const top = chartModels.slice(0, 12);
      this.draw(this.modelEl?.nativeElement, barChart(top.map(m => m.label), [{ name: 'In Stock', data: top.map(m => m.value) }],
        { distributed: true, unit: 'units', height: 330, onClick: () => this.openModelStock() }));
    }
    if (!this.hasData) return;

    const dealers = this.stockedDealers.sort((a, b) => (b.total ?? 0) - (a.total ?? 0)).slice(0, 8);
    this.draw(this.dealerEl?.nativeElement, hBarChart(dealers.map(d => d.dealerName || d.dealerCode), dealers.map(d => d.total ?? 0),
      { name: 'In Stock', unit: 'units', height: 320, color: COLORS.indigo, onClick: () => this.open() }));

  }
}