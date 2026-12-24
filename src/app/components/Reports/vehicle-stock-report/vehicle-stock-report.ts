import { SearchSelect } from '../../../shared/search-select/search-select';
import {
    Component,
    OnInit
} from '@angular/core';

import {
    CommonModule
} from '@angular/common';

import {
    FormsModule,
    ReactiveFormsModule,
    FormBuilder,
    FormGroup
} from '@angular/forms';

import {
    ReportService
} from '../../../core/services/report.service';

import {
    VehicleStockReportViewModel
} from '../../../ViewModels/models/vehicle-stock-report.model';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { getDefaultDateRange } from '../../../shared/date-range';
import { exportExcelFile } from '../../../shared/excel-export';
import { firstValueFrom } from 'rxjs';
@Component({
    selector: 'app-vehicle-stock-report',

    standalone: true,

    imports: [CommonModule,
        FormsModule,
        ReactiveFormsModule, SearchSelect],

    templateUrl:
        './vehicle-stock-report.html',
})
export class VehicleStockReportComponent
    implements OnInit {
        readonly SUBMENU_ID = 46;
        canDownload = false;

    filterForm: FormGroup;

    reportData:
        VehicleStockReportViewModel[] = [];

    dealerList: any[] = [];

    modelList: any[] = [];

    chassisList: string[] = [];

    // NEW — SuperAdmins can browse this report across every dealer, so they
    // keep the "Dealer Name" picker. Everyone else is always restricted
    // server-side to their own dealer's data now (see
    // ReportController.GetCurrentStockReport), so the picker can't actually
    // change what comes back — hide it and skip the dealer-list API call
    // entirely rather than show a control that does nothing.
    isSuperAdmin = false;

    // =====================================================
    // CHASSIS SEARCH SUGGESTIONS
    // Replaces the native <datalist> popup (unstyled, browser-rendered,
    // overlaps page content) with a custom app-styled dropdown rendered
    // directly below the search box. filteredChassisList is capped at 20
    // matches so it stays fast/readable even with a large chassisList.
    // =====================================================
    filteredChassisList: string[] = [];
    showChassisDropdown = false;

    private static readonly MAX_CHASSIS_SUGGESTIONS = 20;

    isLoading: boolean = false;
    exporting = false;

    // NEW — surfaced when loadReport() fails, so a broken request shows
    // something actionable instead of an indefinite "Loading..." with
    // nothing in the console for the user themselves to see.
    loadError: string | null = null;

    totalRecords: number = 0;

    pageIndex: number = 1;

    pageSize: number = 20;

get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalRecords / this.pageSize));
}

get pageStartRecord(): number {
    return this.totalRecords === 0 ? 0 : ((this.pageIndex - 1) * this.pageSize) + 1;
}

get pageEndRecord(): number {
    return Math.min(this.pageIndex * this.pageSize, this.totalRecords);
}
get pageNumbers(): number[] {
    const total = this.totalPages;
    const current = this.pageIndex;
    const windowSize = 5;

    let start = Math.max(1, current - Math.floor(windowSize / 2));
    let end = Math.min(total, start + windowSize - 1);
    start = Math.max(1, end - windowSize + 1);

    const pages: number[] = [];
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
}
    constructor(private fb: FormBuilder, private reportService: ReportService, private menuAccess: MenuAccessService) {
        // FIXED: this is the actual bug. filterForm must be built here (or at
        // the very top of ngOnInit, before any async call) so it's a real
        // FormGroup by the time the template's [formGroup]="filterForm" and
        // formControlName bindings run their first change-detection pass, and
        // before loadReport() ever reads `.value` off it.
        //
        // colorCode/isBilled have no UI control yet, but colorCode IS read
        // server-side (ReportRepo.GetCurrentStockReportAsync uses
        // filter.ColorCode), and onReset() already resets both — so both are
        // included here to match the filter model this component was clearly
        // meant to support.
        //
        // NEW — fromDate/toDate now default to the current month (1st of
        // this month through today) instead of null, so the report loads
        // pre-filtered to the current month on first open, same as the
        // Stock Report screen.
        this.filterForm = this.fb.group({
            dealerCode: [''],
            modelCode: [''],
            colorCode: [''],
            chassisNo: [''],
            stockStatus: [''],
            isBilled: [false],
            fromDate: [this.getDefaultFromDate()],
            toDate: [this.getDefaultToDate()]
        });
    }

    ngOnInit(): void {
    this.isSuperAdmin = this.checkIsSuperAdmin();
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
    this.loadDropdowns();
    this.loadReport();
    }

    /**
     * ASSUMPTION — I don't have this project's actual auth/token service, so
     * this reads the role the same flat way the Login API's JSON response
     * shape suggests it might be stored (`role` in localStorage). If this
     * app already keeps auth state in a shared AuthService/TokenService
     * instead, replace the body of this one method with a call into that
     * (e.g. `return this.authService.hasRole('SuperAdmin');`) — nothing else
     * in this component needs to change, since everything else here just
     * depends on `isSuperAdmin` being set correctly.
     *
     * NOTE — this is now duplicated in the D2D report and Vehicle Sale
     * Report components too. Worth pulling into one shared service/helper
     * once the real auth check is wired in, so it only needs fixing once.
     */
    private checkIsSuperAdmin(): boolean {
        const role = localStorage.getItem('role');
        return role === 'SuperAdmin';
    }

    // =====================================================
    // DEFAULT DATE RANGE (current month)
    // NEW — shared helpers for the constructor's initial form values and
    // onReset()'s restored values, so both stay in sync with a single
    // source of truth for "what does the default date range mean".
    // =====================================================

    private getDefaultFromDate(): string {
        return getDefaultDateRange().fromDate;
    }

    private getDefaultToDate(): string {
        return getDefaultDateRange().toDate;
    }

    // =====================================================
    // LOAD DROPDOWNS
    // =====================================================

    loadDropdowns(): void {

    // ============================================
    // DEALER LIST — SuperAdmin only (see isSuperAdmin above)
    // ============================================

    if (this.isSuperAdmin) {
        this.reportService
            .getDealerList()
            .subscribe({

                next: (response: any[]) => {

                    this.dealerList =
                        response.map(x => ({

                            dealerCode:
                                x.dealerCode,

                            dealerName:
                                x.dealerName
                        }));
                },

                error: (error) => {

                    console.error(error);
                }
            });
    }

    // ============================================
    // MODEL LIST
    // ============================================

    this.reportService
        .getModelList()
        .subscribe({

            next: (response: any[]) => {

                this.modelList =
                    response.map(x => ({

                        modelCode:
                            x.modelCode,

                        modelName:
                            x.modelName
                    }));
            },

            error: (error) => {

                console.error(error);
            }
        });

    // ============================================
    // CHASSIS LIST
    // ============================================

    this.reportService
        .getChassisList()
        .subscribe({

            next: (response: string[]) => {

                this.chassisList = response;
            },

            error: (error) => {

                console.error(error);
            }
        });
}

    // =====================================================
    // CHASSIS SEARCH — custom dropdown handlers
    // =====================================================

    onChassisInput(): void {
        this.updateChassisSuggestions();
    }

    onChassisFocus(): void {
        // Show suggestions immediately on focus too — an empty box shows
        // the first 20 chassis numbers rather than nothing, so the dropdown
        // isn't blank until the user starts typing.
        this.updateChassisSuggestions();
    }

    onChassisBlur(): void {
        // Delayed hide: a suggestion button's (mousedown) fires before this
        // blur completes, but not before a plain click would — the timeout
        // gives that handler a chance to run first instead of the dropdown
        // disappearing out from under the click.
        setTimeout(() => {
            this.showChassisDropdown = false;
        }, 150);
    }

    selectChassis(chassis: string): void {
        this.filterForm.patchValue({ chassisNo: chassis });
        this.showChassisDropdown = false;
    }

    private updateChassisSuggestions(): void {
        const text = (this.filterForm.get('chassisNo')?.value ?? '')
            .toString()
            .trim()
            .toUpperCase();

        const source = text
            ? this.chassisList.filter(c => c.toUpperCase().includes(text))
            : this.chassisList;

        this.filteredChassisList = source.slice(
            0,
            VehicleStockReportComponent.MAX_CHASSIS_SUGGESTIONS
        );

        this.showChassisDropdown = true;
    }

    // =====================================================
    // LOAD REPORT
    // =====================================================

    loadReport(): void {

        this.isLoading = true;
        this.loadError = null;

        // FIXED: wrapped in try/catch. Previously, if building `filter`
        // threw for any reason (as it did when filterForm was undefined),
        // the exception happened before .subscribe() ever ran — so neither
        // the next nor error callback (the only places that reset
        // isLoading) ever fired, and the page was stuck on "Loading..."
        // forever with no feedback. Now any such failure still clears
        // isLoading and surfaces a message instead of hanging silently.
        try {
            const filter = {

                ...this.filterForm.value,

                pageIndex: this.pageIndex,

                pageSize: this.pageSize
            };

            this.reportService
                .getVehicleStockReport(filter)
                .subscribe({

                    next: (response) => {

                    this.reportData =
                             response.data.map(
                                (x: any, index: number) => ({

                                    ...x,

                                    srNo:
                                        ((this.pageIndex - 1)
                                            * this.pageSize)
                                            + index + 1
                                })

                            );

                        this.totalRecords =
                            response.totalRecords;

                        this.isLoading = false;
                    },

                    error: (error) => {

                        console.error(error);

                        this.loadError = 'Failed to load the report. Please try again.';
                        this.isLoading = false;
                    }
                });
        } catch (error) {
            console.error(error);
            this.loadError = 'Failed to load the report. Please try again.';
            this.isLoading = false;
        }
    }

    // =====================================================
    // SEARCH
    // =====================================================

    onSearch(): void {

        this.pageIndex = 1;

        this.loadReport();
    }

    goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.pageIndex) return;
    this.pageIndex = page;
    this.loadReport();
}

previousPage(): void {
    this.goToPage(this.pageIndex - 1);
}

nextPage(): void {
    this.goToPage(this.pageIndex + 1);
}
    // =====================================================
    // RESET
    // =====================================================

    onReset(): void {

        // CHANGED — fromDate/toDate now reset back to the current-month
        // default (matching the constructor's initial values) instead of
        // null, so "Reset" returns to the same starting view as a fresh
        // page load rather than an unfiltered all-dates report.
        this.filterForm.reset({

            dealerCode: '',

            modelCode: '',

            colorCode: '',

            chassisNo: '',

            stockStatus: '',

            isBilled: false,

            fromDate: this.getDefaultFromDate(),

            toDate: this.getDefaultToDate()
        });

        this.modelList = [];

        this.filteredChassisList = [];
        this.showChassisDropdown = false;

        this.pageIndex = 1;

        this.loadReport();
    }

    // =====================================================
    // FORMAT DATE
    // =====================================================

    formatDate(date: any): string {

        if (!date)
            return '';

        return new Date(date)
            .toLocaleDateString('en-IN');
    }

    // =====================================================
    // EXPORT CSV
    // =====================================================

    exportToCSV(): void {

        const headers = [

            'SR NO',
            'DEALER CODE',
            'DEALER NAME',
            'MODEL CODE',
            'MODEL NAME',
            'OEM MODEL',
            'COLOR',
            'CHASSIS NO',
            'MOTOR NO',
            'BATTERY NO',
            'INVOICE NO',
            'DISPATCH DATE',
            'RECEIVE DATE',
            'STOCK STATUS',
            'VEHICLE STATUS',
            'LOCATION',
            'DAYS IN STOCK'
        ];

        const rows = this.reportData.map(x => [

            x.srNo,
            x.dealerCode,
            x.dealerName,
            x.modelCode,
            x.modelName,
            x.oemModelName,
            x.colorName,
            x.chassisNo,
            x.motorNo,
            x.batteryNo,
            x.invoiceNo,
            this.formatDate(x.dispatchDate),
            this.formatDate(x.receiveDate),
            x.stockStatus,
            x.vehicleStatus,
            x.currentLocation,
            x.daysInStock
        ]);

        const csvContent = [
            headers,
            ...rows
        ]
            .map(e => e.join(','))
            .join('\n');

        const blob = new Blob(
            [csvContent],
            {
                type:
                    'text/csv;charset=utf-8;'
            }
        );

        const link =
            document.createElement('a');

        const url =
            URL.createObjectURL(blob);

        link.setAttribute('href', url);

        link.setAttribute(
            'download',
            'vehicle-stock-report.csv'
        );

        link.click();
    }

    async exportToExcel(): Promise<void> {
        if (this.exporting || this.isLoading) return;
        if (!this.totalRecords) {
            window.alert('There are no rows to export for the selected filters.');
            return;
        }

        this.exporting = true;
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        try {
            const pageSize = 1000;
            const filter = this.filterForm.getRawValue();
            const firstPage = await firstValueFrom(this.reportService.getVehicleStockReport({
                ...filter,
                pageIndex: 1,
                pageSize
            }));
            const rows = [...(firstPage.data ?? [])];
            const totalRecords = firstPage.totalRecords ?? rows.length;

            for (let pageIndex = 2; rows.length < totalRecords; pageIndex++) {
                const response = await firstValueFrom(this.reportService.getVehicleStockReport({
                    ...filter,
                    pageIndex,
                    pageSize
                }));
                const pageRows = response.data ?? [];
                if (!pageRows.length) {
                    throw new Error(`Vehicle stock export ended before all ${totalRecords} rows were retrieved.`);
                }
                rows.push(...pageRows);
            }

            if (rows.length !== totalRecords) {
                throw new Error(`Expected ${totalRecords} vehicle stock rows but received ${rows.length}.`);
            }

            const headers = [
                'SR NO', 'DEALER CODE', 'DEALER NAME', 'MODEL CODE', 'MODEL NAME',
                'OEM MODEL', 'COLOR', 'CHASSIS NO', 'MOTOR NO', 'BATTERY NO',
                'INVOICE NO', 'DISPATCH DATE', 'RECEIVE DATE', 'STOCK STATUS',
                'VEHICLE STATUS', 'LOCATION', 'DAYS IN STOCK'
            ];
            const exportRows = rows.map((row, index) => [
                index + 1,
                row.dealerCode,
                row.dealerName,
                row.modelCode,
                row.modelName,
                row.oemModelName,
                row.colorName,
                row.chassisNo,
                row.motorNo,
                row.batteryNo,
                row.invoiceNo,
                this.formatDate(row.dispatchDate),
                this.formatDate(row.receiveDate),
                row.stockStatus,
                row.vehicleStatus,
                row.currentLocation,
                row.daysInStock
            ]);
            const { fromDate, toDate } = this.filterForm.getRawValue();
            exportExcelFile(
                headers,
                exportRows,
                `VehicleStockReport_${fromDate || 'all'}_to_${toDate || 'all'}.xlsx`,
                'Vehicle Stock'
            );
        } catch (error) {
            console.error('Failed to export vehicle stock report.', error);
            window.alert('Unable to export all vehicle stock rows. Please try again.');
        } finally {
            this.exporting = false;
        }
    }
}