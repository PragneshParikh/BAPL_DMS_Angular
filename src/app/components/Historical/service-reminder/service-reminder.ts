import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  ServiceReminderDealer,
  ServiceReminderPage,
  ServiceReminderService
} from '../../../core/services/service-reminder.service';
import { StorageService } from '../../../core/services/storage';

@Component({
  selector: 'app-service-reminder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './service-reminder.html',
  styleUrl: './service-reminder.scss'
})
export class ServiceReminder implements OnInit, OnDestroy {
  @ViewChild('workbookInput') private workbookInput?: ElementRef<HTMLInputElement>;
  readonly isOld: boolean;
  readonly isAdmin: boolean;
  readonly dealerScopeLabel: string;
  fromDate = this.formatDate(this.addDays(new Date(), -365));
  toDate = this.formatDate(this.addDays(new Date(), 365));
  dealerCode = '';
  page = 1;
  readonly pageSize = 50;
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
    if (this.isOld) {
      this.fromDate = '2000-01-01';
      this.toDate = '2026-11-30';
    }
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
  }

  ngOnDestroy(): void {
    if (this.chassisSearchTimer) clearTimeout(this.chassisSearchTimer);
    this.chassisSearchRequestId++;
  }

  get totalPages(): number {
    return this.data ? Math.max(1, Math.ceil(this.data.total / this.pageSize)) : 1;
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
        ? this.api.getOld(this.fromDate, this.toDate, dealer, this.page, this.pageSize, this.selectedChassisNo)
        : this.api.getNew(this.fromDate, this.toDate, dealer, this.page, this.pageSize, this.newChassisNo.trim());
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
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.page = page;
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

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
