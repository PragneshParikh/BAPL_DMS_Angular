import { SearchSelect } from '../../../shared/search-select/search-select';
import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import * as XLSX from 'xlsx';
import {
  ServiceReminderDealer,
  ServiceReminderPage,
  ServiceReminderRow,
  ServiceReminderService
} from '../../../core/services/service-reminder.service';
import { StorageService } from '../../../core/services/storage';
import { getDefaultDateRange } from '../../../shared/date-range';

@Component({
  selector: 'app-service-reminder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchSelect],
  templateUrl: './service-reminder.html',
  styleUrl: './service-reminder.scss'
})
export class ServiceReminder implements OnInit, OnDestroy {
  @ViewChild('workbookInput') private workbookInput?: ElementRef<HTMLInputElement>;
  readonly isOld: boolean;
  readonly isAdmin: boolean;
  readonly dealerScopeLabel: string;
  private defaultDateRange = getDefaultDateRange();
  fromDate = this.defaultDateRange.fromDate;
  toDate = this.defaultDateRange.toDate;
  dealerCode = '';
  status = '';
  readonly statuses = ['Upcoming', 'Lapsed', 'Availed'];
  page = 1;
  pageSize = 50;
  readonly pageSizes = [10, 20, 50, 100];
  data: ServiceReminderPage | null = null;
  dealers: ServiceReminderDealer[] = [];
  selectedFile: File | null = null;
  newChassisNo = '';
  chassisSearchTerm = '';
  selectedChassisNo = '';
  chassisSuggestions: string[] = [];
  showChassisSuggestions = false;
  chassisSuggestionsLoading = false;
  chassisSuggestionsFailed = false;
  loading = false;
  importing = false;
  exporting = false;
  error: string | null = null;
  notice: string | null = null;
  private chassisSearchTimer: ReturnType<typeof setTimeout> | null = null;
  private chassisSearchRequestId = 0;

  constructor(
    route: ActivatedRoute,
    storage: StorageService,
    private readonly api: ServiceReminderService
  ) {
    this.isOld = route.snapshot.routeConfig?.path === 'old-service-reminder';
    const role = (storage.getRole() || '').toLowerCase().trim();
    this.isAdmin = role === 'admin' || role === 'superadmin';
    this.dealerScopeLabel = storage.getDealerCode();
  }

  ngOnInit(): void {
    if (this.isAdmin) {
      this.api.getDealers().subscribe({
        next: dealers => this.dealers = dealers,
        error: error => this.error = this.errorMessage(error)
      });
    }
    void this.load();
  }

  ngOnDestroy(): void {
    if (this.chassisSearchTimer) clearTimeout(this.chassisSearchTimer);
    this.chassisSearchRequestId++;
  }

  async load(): Promise<void> {
    if (!this.fromDate || !this.toDate || this.toDate < this.fromDate) {
      this.error = 'Choose a valid date range.';
      return;
    }
    this.loading = true;
    this.error = null;
    this.notice = null;
    try {
      const dealer = this.isAdmin ? this.dealerCode : '';
      const request = this.isOld
        ? this.api.getOld(
          this.fromDate, this.toDate, dealer, this.page, this.pageSize, this.selectedChassisNo, this.status
        )
        : this.api.getNew(
          this.fromDate, this.toDate, dealer, this.page, this.pageSize, this.newChassisNo.trim(), this.status
        );
      this.data = await firstValueFrom(request);
    } catch (error) {
      this.data = null;
      this.error = this.errorMessage(error);
    } finally {
      this.loading = false;
    }
  }

  search(): void {
    if (this.isOld && this.chassisSearchTerm.trim() && !this.selectedChassisNo) {
      this.error = 'Select a chassis number from the suggestions before searching.';
      this.showChassisSuggestions = true;
      return;
    }
    this.page = 1;
    void this.load();
  }

  resetFilters(): void {
    this.defaultDateRange = getDefaultDateRange();
    this.fromDate = this.defaultDateRange.fromDate;
    this.toDate = this.defaultDateRange.toDate;
    this.dealerCode = '';
    this.status = '';
    this.newChassisNo = '';
    this.chassisSearchTerm = '';
    this.selectedChassisNo = '';
    this.chassisSuggestions = [];
    this.showChassisSuggestions = false;
    this.chassisSuggestionsLoading = false;
    this.chassisSuggestionsFailed = false;
    this.chassisSearchRequestId++;
    if (this.chassisSearchTimer) clearTimeout(this.chassisSearchTimer);
    this.chassisSearchTimer = null;
    this.page = 1;
    void this.load();
  }

  async downloadExcel(): Promise<void> {
    if (this.exporting) return;
    if (!this.fromDate || !this.toDate || this.toDate < this.fromDate) {
      this.error = 'Choose a valid date range.';
      return;
    }
    if (this.isOld && this.chassisSearchTerm.trim() && !this.selectedChassisNo) {
      this.error = 'Select a chassis number from the suggestions before exporting.';
      return;
    }

    const filters = {
      fromDate: this.fromDate,
      toDate: this.toDate,
      dealerCode: this.isAdmin ? this.dealerCode : '',
      chassisNo: this.isOld ? this.selectedChassisNo : this.newChassisNo.trim(),
      status: this.status
    };

    this.exporting = true;
    this.error = null;
    try {
      const rows: ServiceReminderRow[] = [];
      const maxDataRows = 1_048_575;
      let exportPage = 1;
      let hasMore = true;

      while (hasMore) {
        const request = this.isOld
          ? this.api.getOld(
            filters.fromDate, filters.toDate, filters.dealerCode, exportPage, 200,
            filters.chassisNo, filters.status
          )
          : this.api.getNew(
            filters.fromDate, filters.toDate, filters.dealerCode, exportPage, 200, filters.chassisNo, filters.status
          );
        const result = await firstValueFrom(request);
        rows.push(...result.rows);
        if (rows.length > maxDataRows) {
          throw new Error('The result exceeds Excel’s row limit. Narrow the date range or filters and try again.');
        }
        if (result.hasMore && result.rows.length === 0) {
          throw new Error('The report could not return the next page for Excel export.');
        }
        hasMore = result.hasMore;
        exportPage++;
      }

      if (rows.length === 0) {
        this.error = 'No reminders found to export for these filters.';
        return;
      }

      const worksheet = XLSX.utils.json_to_sheet(this.toExcelRows(rows));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Service Reminders');
      const reportName = this.isOld ? 'Old_Service_Reminders' : 'Service_Reminders';
      const statusSuffix = filters.status ? `_${filters.status.replace(/[^a-z0-9]+/gi, '_')}` : '';
      XLSX.writeFile(
        workbook,
        `${reportName}_${filters.fromDate}_to_${filters.toDate}${statusSuffix}.xlsx`
      );
    } catch (error) {
      this.error = this.errorMessage(error);
    } finally {
      this.exporting = false;
    }
  }

  private toExcelRows(rows: ServiceReminderRow[]): Array<Record<string, string | number>> {
    return rows.map(row => {
      const excelRow: Record<string, string | number> = {
        'Dealer code': row.dealerCode || '',
        'Dealer name': row.dealerName || '',
        Zone: row.zone || '',
        State: row.state || '',
        City: row.city || '',
        'Chassis No.': row.chassisNo || '',
        'Invoice date': this.excelDate(row.invoiceDate),
        'Customer name': row.customerName || '',
        Mobile: row.mobileNo || '',
        Email: row.email || '',
        Address: row.address || '',
        'Service head': row.serviceHead || '',
        'Service type': row.serviceType || '',
        Sequence: row.sequence ?? '',
        'Due date': this.excelDate(row.dueDate),
        ...(this.isOld ? { 'Service date': this.excelDate(row.serviceDate) } : {}),
        Status: row.status || '',
        'Service provider': row.servicingDealer || '',
        'Odo reading': row.odoReading ?? ''
      };
      if (!this.isOld) {
        excelRow['Last DMS service'] = row.status?.toLowerCase() === 'availed'
          ? this.excelDate(row.lastDmsServiceDate)
          : '';
      }
      return excelRow;
    });
  }

  private excelDate(value?: string | null): string {
    if (!value) return '';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
  }

  onChassisInput(value: string): void {
    this.chassisSearchTerm = value;
    this.selectedChassisNo = '';
    this.chassisSuggestions = [];
    this.chassisSuggestionsFailed = false;
    if (this.chassisSearchTimer) clearTimeout(this.chassisSearchTimer);

    const term = value.trim();
    const requestId = ++this.chassisSearchRequestId;
    if (term.length < 2) {
      this.showChassisSuggestions = false;
      this.chassisSuggestionsLoading = false;
      return;
    }

    this.showChassisSuggestions = true;
    this.chassisSuggestionsLoading = true;
    this.chassisSearchTimer = setTimeout(() => {
      this.api.searchOldChassis(term, this.isAdmin ? this.dealerCode : '').subscribe({
        next: suggestions => {
          if (requestId !== this.chassisSearchRequestId) return;
          this.chassisSuggestions = suggestions;
          this.chassisSuggestionsLoading = false;
        },
        error: () => {
          if (requestId !== this.chassisSearchRequestId) return;
          this.chassisSuggestionsLoading = false;
          this.chassisSuggestionsFailed = true;
        }
      });
    }, 250);
  }

  selectChassis(chassisNo: string): void {
    if (this.chassisSearchTimer) clearTimeout(this.chassisSearchTimer);
    this.chassisSearchRequestId++;
    this.chassisSearchTerm = chassisNo;
    this.selectedChassisNo = chassisNo;
    this.chassisSuggestions = [];
    this.showChassisSuggestions = false;
    this.chassisSuggestionsLoading = false;
    this.chassisSuggestionsFailed = false;
  }

  onDealerChange(): void {
    if (this.isOld && this.chassisSearchTerm.trim()) {
      this.onChassisInput(this.chassisSearchTerm);
    }
  }

  hideChassisSuggestions(): void {
    setTimeout(() => this.showChassisSuggestions = false, 150);
  }

  changePage(page: number): void {
    if (page < 1 || page === this.page || (page > this.page && !this.data?.hasMore)) return;
    this.page = page;
    void this.load();
  }

  changePageSize(pageSize: number): void {
    if (!this.pageSizes.includes(pageSize) || pageSize === this.pageSize) return;
    this.pageSize = pageSize;
    this.page = 1;
    void this.load();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] ?? null;
    this.notice = null;
    this.error = null;
  }

  async importWorkbook(): Promise<void> {
    if (!this.selectedFile || this.importing) return;
    this.importing = true;
    this.error = null;
    this.notice = null;
    try {
      const result = await firstValueFrom(this.api.importLegacy(this.selectedFile));
      const notice = `Import complete: ${result.processed.toLocaleString()} rows processed; ${result.insertedOrUpdated.toLocaleString()} rows inserted or updated. Click Search to refresh the report.`;
      this.selectedFile = null;
      if (this.workbookInput) this.workbookInput.nativeElement.value = '';
      this.notice = notice;
    } catch (error) {
      this.error = this.errorMessage(error);
    } finally {
      this.importing = false;
    }
  }

  private errorMessage(error: any): string {
    if (error?.status === 0) return 'API not reachable.';
    return error?.error?.message || error?.message || 'The service reminder request failed.';
  }

}
