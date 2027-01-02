import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NgbActiveModal, NgbPaginationModule } from '@ng-bootstrap/ng-bootstrap';
import { catchError, forkJoin, of } from 'rxjs';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { JobCardService } from '../../core/services/job-card-service';
import { SharedModule } from '../../shared/shared.module';
import { StorageService } from '../../core/services/storage';
import { B2BJobcardService } from '../../components/b2b-jobcard/services/b2b-jobcard.service';
import { B2BJobCardFilter, B2BJobCardListRow, B2BPaged } from '../../components/b2b-jobcard/models/b2b-jobcard.model';
import { getDefaultDateRange } from '../../shared/date-range';

/** 02.01.2027 false = job searches list DMS job cards only (no JobCardScanner B2B job cards) */
const USE_JOBCARDSCANNER = false;

@Component({
  selector: 'app-job-search',
  imports: [FormsModule, ReactiveFormsModule, CommonModule, NgbPaginationModule],
  templateUrl: './job-search.html',
  styleUrl: './job-search.scss',
})
export class JobSearch {
  private _sourceType = '';
  private initialSearchStarted = false;

  @Input()
  set sourceType(value: string) {
    this._sourceType = value;
    if (value === 'material-transfer' && !this.initialSearchStarted) {
      this.initialSearchStarted = true;
      this.onSearchJob();
    }
  }

  get sourceType(): string {
    return this._sourceType;
  }

  jobList: any[] = [];

  formData = {
    jobNo: null,
    manualJobNo: null,
    dateFrom: null,
    dateTo: null,
    registerNo: '',
    chassisNo: '',
    jobType: ''
  };

  page = 1;
  pageSize = 10;
  collectionSize = 0;

  isSuperAdmin: boolean = false;
  dealerCode: string = '';

  constructor(
    private activeModal: NgbActiveModal,
    private loader: LoaderService,
    private toast: ToastService,
    private jobCardService: JobCardService,
    private storageService: StorageService,
    private b2bJobcardService: B2BJobcardService
  ) {

    this.isSuperAdmin = this.storageService.getRole().toLowerCase() === 'superadmin';

    if (!this.isSuperAdmin) {
      this.dealerCode = this.storageService.getDealerCode();
    }

    const dateRange = getDefaultDateRange();
    this.formData = {
      jobNo: null,
      manualJobNo: null,
      dateFrom: dateRange.fromDate,
      dateTo: dateRange.toDate,
      registerNo: '',
      chassisNo: '',
      jobType: ''
    };
  }

  onSubmit(form: any) {
    // Logic to handle job search form submission 
  }

  close(result: any) {
    this.activeModal.dismiss("closed");
  }

  backToList() {
    // Logic to navigate back to the job list or previous page
  }

  onPageChange(page: number) {
    this.page = page;
    this.onSearchJob();
  }

  onSearchJob() {
    const fromDate = this.formData.dateFrom;
    const toDate = this.formData.dateTo;
    const jobNo = this.formData.jobNo;
    const manualJobNo = this.formData.manualJobNo;
    const selectedJobType = String(this.formData.jobType || '').trim();

    this.loader.show();

    if (this.sourceType === 'material-transfer') {
      this.searchMaterialTransferJobs(fromDate, toDate, jobNo);
    } else {
      this.jobCardService.getFilterdDataByPaged(fromDate, toDate, jobNo, manualJobNo, this.page, this.pageSize).subscribe({
        next: (res) => {
          this.jobList = this.filterByJobType(res.data || [], selectedJobType);
          this.collectionSize = res.totalRecords;
          this.loader.hide();
        },
        error: (err) => {
          this.loader.hide();
          console.error(err);
          this.toast.show('Something went wrong.', { classname: 'bg-danger text-white', delay: 5000 });
        }
      });
    }
  }

  private searchMaterialTransferJobs(fromDate: any, toDate: any, jobNo: any): void {
    const selectedJobType = String(this.formData.jobType || '').trim();
    const requiredRows = this.page * this.pageSize;
    const b2bPageSize = Math.min(requiredRows, 500);
    const b2bPageCount = Math.ceil(requiredRows / 500);
    const b2bFilter: Omit<B2BJobCardFilter, 'pageIndex' | 'pageSize'> = {
      dealerCode: this.dealerCode || null,
      fromDate,
      toDate,
      jobNo: jobNo === null || jobNo === '' ? null : String(jobNo),
      regNo: this.formData.registerNo || null,
      chassisNo: this.formData.chassisNo || null,
      excludeMaterialTransferred: true
    };
    const b2bPages = Array.from({ length: b2bPageCount }, (_, index) =>
      this.b2bJobcardService.getList({
        ...b2bFilter,
        pageIndex: index + 1,
        pageSize: b2bPageCount > 1 ? 500 : b2bPageSize
      })
    );
    const numericJobNo = this.toOptionalNumber(jobNo);

    forkJoin({
      b2c: this.jobCardService.getJobCardList({
        dealerCode: this.dealerCode || null,
        fromDate,
        toDate,
        jobNo: numericJobNo,
        registerNo: this.formData.registerNo || null,
        chassisNo: this.formData.chassisNo || null
      }).pipe(catchError((err) => {
        console.error('Could not load B2C job cards for material transfer', err);
        this.toast.show('B2C job cards could not be loaded. B2B results are shown if available.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
        return of([] as any[]);
      })),
      // 02.01.2027 only DMS job cards (B2C and B2B created in DMS) - JobCardScanner job cards are not listed any more
      b2b: (USE_JOBCARDSCANNER ? forkJoin(b2bPages) : of([] as B2BPaged<B2BJobCardListRow>[])).pipe(catchError((err) => {
        console.error('Could not load B2B job cards for material transfer', err);
        this.toast.show('B2B job cards could not be loaded. B2C results are shown if available.', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
        return of([] as B2BPaged<B2BJobCardListRow>[]);
      }))
    }).subscribe({
      next: ({ b2c, b2b }) => {
        const b2cRecords = Array.isArray(b2c) ? b2c : b2c?.data || [];
        const b2cRows = b2cRecords.filter((row: any) => {
          const transferred = row.isMaterialTransfer ?? row.jobCardHeader?.isMaterialTransfer;
          return transferred !== true && String(transferred).toLowerCase() !== 'true';
        }).map((row: any) => {
          const header = row.jobCardHeader || {};
          const customer = row.jobCardCustomer || {};
          const repairBillStatus = String(row.repairBillStatus ?? '').trim().toLowerCase();

          return {
            id: header.id,
            dealerCode: header.dealerCode,
            jobNo: header.jobNo,
            jobDate: header.jobinDate,
            locationName: row.location,
            jobType: row.serviceHead || row.jobtype,
            serviceType: row.serviceType,
            customerName: row.partyName || customer.customerName,
            registerNo: customer.registerNo,
            chasisNo: customer.chassisNo || header.chassisno,
            modelName: customer.modelName,
            recordType: 'B2C',
            category: String(header.inwardType || 'B2C').toUpperCase(),   // 02.01.2027 B2C / B2B job card (DMS)
            canSelect: !repairBillStatus || repairBillStatus === 'performa created'
          };
        });
        const b2bRows = b2b.flatMap((page) => page?.data || []).map((row: B2BJobCardListRow) => ({
          id: row.id,
          dealerCode: row.dealerCode,
          jobNo: row.jobCardNumber,
          jobDate: row.createdAt,
          locationName: row.serviceLocation,
          jobType: row.jobType,
          serviceType: row.serviceHead,
          customerName: row.customerName,
          registerNo: row.regNo,
          chasisNo: row.chassisNo,
          modelName: row.model,
          recordType: 'B2B',
          canSelect: true
        }));
        const mergedRows = this.filterByJobType([...b2cRows, ...b2bRows], selectedJobType).sort(
          (left, right) => new Date(right.jobDate).getTime() - new Date(left.jobDate).getTime()
        );

        this.jobList = mergedRows.slice((this.page - 1) * this.pageSize, requiredRows);
        this.collectionSize = b2cRows.length + (b2b[0]?.totalRecords || 0);
        this.loader.hide();
      },
      error: (err) => {
        this.loader.hide();
        console.error(err);
        this.toast.show('Could not load B2B and B2C job cards.', { classname: 'bg-danger text-white', delay: 5000 });
      }
    });
  }

  private toOptionalNumber(value: any): number | null {
    if (value === null || value === undefined || String(value).trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  onSelectJobType(selectedRow: any) {
    this.activeModal.close({ isAccepted: true, 'jobDetail': selectedRow });
  }

  reset() {
    this.formData = {
      jobNo: null,
      manualJobNo: null,
      dateFrom: null,
      dateTo: null,
      registerNo: '',
      chassisNo: '',
      jobType: ''
    };
  }

  private filterByJobType(rows: any[], jobType: string): any[] {
    if (!jobType || jobType === 'All') return rows;
    return rows.filter(row => {
      const recordType = String(row.category ?? row.recordType ?? row.jobCardType ?? row.jobType ?? '').trim().toUpperCase();
      return recordType === jobType.toUpperCase();
    });
  }

}