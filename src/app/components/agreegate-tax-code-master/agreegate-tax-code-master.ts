// src\app\components\agreegate-tax-code-master\agreegate-tax-code-master.ts
import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal, NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { AgreegateTaxCodeMasterService } from '../../core/services/agreegate-tax-code-masterservice';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { SearchDebouncer } from '../../shared/search/table-search';

@Component({
  selector: 'app-agreegate-tax-code-master',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NgbPaginationModule,
    NgbTooltipModule
  ],
  templateUrl: './agreegate-tax-code-master.html',
  styleUrls: ['./agreegate-tax-code-master.scss']
})
export class AgreegateTaxCodeMaster implements OnInit {
  readonly SUBMENU_ID = 12;
  canCreate = false;

  @ViewChild('importFileInput') importFileInput!: ElementRef<HTMLInputElement>;

  constructor(
    private agreegatetaxService: AgreegateTaxCodeMasterService,
    private loader: LoaderService,
    public toaster: ToastService,
    private modalService: NgbModal,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
  }

  // FORM DATA
  formData: any = {
    id: 0,
    ataxCode: '',
    description: '',
    SrNo: '',
    TaxCode: '',
    TaxRate: '',
    createdBy: 'Admin'
  };

  //taxcode dropdown list
  taxList: any[] = [];
  selectedTax: any;
  addGridData: any = {
    ataxCode: '',
    description: '',
    taxDetails: []
  };

  //  DATA LISTS
  taxDetails: any[] = [];
  filteredData: any[] = [];
  pagedData: any[] = [];

  selectedagreegateitem: any;
  searchTerm: string = '';
  private searchDebounce = new SearchDebouncer(200);   // search runs as you type (one request per pause)

  //  PAGINATION
  page = 1;
  pageSize = 10;
  collectionSize = 0;

  //  SORTING
  sortColumn: string = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  //  ALERT
  showAlert: boolean = false;
  alertMessage: string = '';


  ngOnInit(): void {
    this.loadAggreegateTaxCode();
    this.agreegatetaxService.getTaxCodesWithRate().subscribe(res => {
      this.taxList = res;
    });
  }
  onTaxChange() {
    if (this.selectedTax) {

      // 👇 BOTH values set karo
      this.formData.TaxCode = this.selectedTax.taxCode;
      this.formData.TaxRate = this.selectedTax.taxRate;

    } else {
      this.formData.TaxCode = '';
      this.formData.TaxRate = '';
    }
  }
  // LOAD DATA
  loadAggreegateTaxCode() {
    this.loader.show();
    this.agreegatetaxService.getAggregateTaxcodesAsync(this.searchTerm)
      .subscribe({
        next: (res: any) => {

          this.filteredData = Array.isArray(res.data) ? res.data : [];

          this.collectionSize = this.filteredData.length;
          this.loader.hide();
          this.refreshTable();
        },
        error: (err) => {
          console.error(err)
          this.loader.hide();
        }
      });
  }

  //  SEARCH
  searchItems(event: any) {
    this.searchTerm = event.target.value || '';
    this.searchDebounce.run(() => {
      this.page = 1;
      this.loadAggreegateTaxCode();
    });
  }

  resetFilters(input: HTMLInputElement): void {
    input.value = '';
    this.searchTerm = '';
    this.page = 1;
    this.loadAggreegateTaxCode();
  }
  //  OPEN VIEW MODAL
  openDetails(modal: any, item: any) {

    // Step 1: Call API with selected ataxCode
    this.agreegatetaxService
      .getAggregateTaxCodesByAtaxCode(item.ataxCode)
      .subscribe({
        next: (res: any[]) => {

          // Step 2: Store full details
          this.selectedagreegateitem = {
            ataxCode: item.ataxCode,
            description: item.description,
            taxDetails: res
          };

          // Step 3: Open modal
          this.modalService.open(modal, { size: 'xl' });
        },
        error: (err) => console.error(err)
      });
  }
  //  INSERT
  addAggregateTax(form: any) {

    const nextSrNo = this.addGridData.taxDetails.length + 1;
    const payload = {
      ataxCode: this.formData.ataxCode,
      description: this.formData.description,
      createdBy: 'Admin',
      taxDetails: [
        {

          srNo: nextSrNo,
          taxCode: this.formData.TaxCode,
          taxRate: this.formData.TaxRate
        }
      ]
    };
    this.loader.show()
    this.agreegatetaxService.insertAggregateTaxCode(payload)
      .subscribe({
        next: (res: any) => {

          this.addGridData.ataxCode = this.formData.ataxCode;
          this.addGridData.description = this.formData.description;

          this.addGridData.taxDetails.push({
            srNo: nextSrNo,
            taxCode: this.formData.TaxCode,
            taxRate: this.formData.TaxRate
          });
          this.toaster.show('Aggregate TaxCode details added successfully!', {
            classname: 'bg-success text-white',
            delay: 5000
          });
          this.loadAggreegateTaxCode();
          this.loader.hide();
          form.resetForm();
        },
        error: (err) => {
          this.alertMessage = err.error?.message;
          this.showAlert = true;
          this.loader.hide();
        }
      });
  }



  // SR NO CHANGE
  onSrNoChange() {
    const selected = this.taxDetails.find(
      x => x.srNo == this.formData.SrNo
    );

    if (selected) {
      this.formData.TaxCode = selected.taxCode;
      this.formData.TaxRate = selected.taxRate;
    }
  }

  //  PAGINATION
  pageChange(page: number) {
    this.page = page;
    this.refreshTable();
  }

  refreshTable() {

    if (!Array.isArray(this.filteredData)) {
      this.filteredData = [];
    }

    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;

    this.pagedData = this.filteredData.slice(start, end);
  }

  //  SORT
  sort(column: string) {

    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.filteredData.sort((a, b) => {
      let valueA = a[column] ?? '';
      let valueB = b[column] ?? '';

      const result = valueA > valueB ? 1 : valueA < valueB ? -1 : 0;
      return this.sortDirection === 'asc' ? result : -result;
    });

    this.refreshTable();
  }



  //  OPEN ADD MODAL
  openAddDetails(modal: any) {
    this.resetForm();
    this.addGridData = {
      ataxCode: '',
      description: '',
      taxDetails: []
    };

    this.modalService.open(modal, { size: 'xl' });
  }

  //  RESET FORM
  resetForm() {
    this.formData = {
      id: 0,
      ataxCode: '',
      description: '',
      TaxRate: '',
      createdBy: 'Admin'
    };
    this.selectedTax = null;
  }

  // Opens the hidden file picker; the actual import happens in onImportFileSelected
  // once the user has chosen a file.
  triggerImportFileInput(): void {
    this.importFileInput.nativeElement.click();
  }

  onImportFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.loader.show();

    this.agreegatetaxService.importAggregateTaxCodeExcel(file).subscribe({
      next: (res: any) => {
        this.loader.hide();
        input.value = ''; // reset so selecting the same file again still fires a change event

        // NOTE: assumes the API returns camelCase JSON (insertedCount/updatedCount/
        // failedCount) — adjust the property names below if your API uses PascalCase.
        const summary = res?.data;
        const message = summary
          ? `Import complete: ${summary.insertedCount} added, ${summary.updatedCount} updated, ${summary.failedCount} failed.`
          : 'Aggregate Tax Code data imported successfully';

        this.toaster.show(message, {
          classname: summary?.failedCount ? 'bg-warning text-dark' : 'bg-success text-white',
          delay: 5000
        });

        this.loadAggreegateTaxCode();
      },
      error: (err) => {
        this.loader.hide();
        input.value = '';

        this.toaster.show('Failed to import Aggregate Tax Code data', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

}