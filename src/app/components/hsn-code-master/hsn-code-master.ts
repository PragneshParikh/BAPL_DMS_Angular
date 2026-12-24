// src\app\components\hsn-code-master\hsn-code-master.ts
import { CommonModule } from '@angular/common';
import { Component, ElementRef, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { NgbModal, NgbModule, NgbModalRef, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, switchMap } from 'rxjs';
import { HsnCodeMasterService } from '../../core/services/hsn-code-master-service';
import { HsnCodeMasterViewModel } from '../../ViewModels/HSNCodeMaster/HSNCodeMaterViewModel';
import { ToastService } from '../../shared/toaster/toast-service';
import { HsnCodeMasterAddEditModel } from '../../ViewModels/HSNCodeMaster/HsnCodeMasterAddEditModel';
import { LoaderService } from '../../core/services/loader';
import { MenuAccessService } from '../../core/services/menu-access.service';
@Component({
  selector: 'app-hsn-code-master',
  standalone: true,
  imports: [CommonModule, NgbModule, FormsModule, NgbTooltipModule],
  templateUrl: './hsn-code-master.html',
  styleUrl: './hsn-code-master.scss'
})
export class HsnCodeMaster implements OnInit {

  @ViewChild('hsnModal') hsnModal!: TemplateRef<unknown>;
  @ViewChild('importFileInput') importFileInput!: ElementRef<HTMLInputElement>;
  readonly SUBMENU_ID = 13;
  canCreate = false;
  canDownload = false;
  modalRef!: NgbModalRef;

  hsnCodeList: HsnCodeMasterViewModel[] = [];
  paginatedHsnCodes: HsnCodeMasterViewModel[] = [];

  selectedHSNCodeId: number | null = null;

  page = 1;
  pageSize = 10;

  sortColumn = '';
  sortDirection: 'asc' | 'desc' = 'asc';

  searchTerm = '';

  isAddMode = false;
  isViewMode = false;

  formHsn: HsnCodeMasterAddEditModel = {
    hsncode: '',
    description: '',
    type: 'HSN'
  };

  originalFormHsn!: HsnCodeMasterAddEditModel;

  private searchSubject = new Subject<string>();
  isDuplicateHSN = false;


  constructor(
    private hsnService: HsnCodeMasterService,
    private modalService: NgbModal,
    public toastService: ToastService,
    public loader: LoaderService,
    private menuAccess: MenuAccessService
  ) {
    this.canCreate = this.menuAccess.canCreate(this.SUBMENU_ID);
    this.canDownload = this.menuAccess.canDownload(this.SUBMENU_ID);
  }

  ngOnInit(): void {
    this.loadHsnCodes();
    this.setupSearch();
  }

  // ================= LOAD =================
  loadHsnCodes(search?: string) {

    this.loader.show();
    this.hsnService.getHSNCodeMasterList(search).subscribe({
      next: (data) => {
        this.hsnCodeList = data || [];
        this.page = 1;
        this.refreshPage();
        this.loader.hide();
      },
      error: () => {
        this.loader.hide();
        this.toastService.show('Failed to load data', {
          classname: 'bg-danger text-white',
          delay: 4000
        });
      }
    });
  }

  // ================= PAGINATION =================
  refreshPage() {
    const start = (this.page - 1) * this.pageSize;
    const end = start + this.pageSize;
    this.paginatedHsnCodes = this.hsnCodeList.slice(start, end);
  }


  onSort(column: string) {

    if (this.sortColumn === column) {
      this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortColumn = column;
      this.sortDirection = 'asc';
    }

    this.hsnCodeList.sort((a, b) => {

      let valueA = '';
      let valueB = '';


      switch (column) {

        case 'hsncode':
          valueA = a.hsncode ?? '';
          valueB = b.hsncode ?? '';

          // NUMBER + TEXT SORT
          const splitA = valueA.toString().match(/^(\d+)(.*)$/);
          const splitB = valueB.toString().match(/^(\d+)(.*)$/);

          const numA = splitA ? parseInt(splitA[1], 10) : 0;
          const numB = splitB ? parseInt(splitB[1], 10) : 0;

          const textA = splitA ? splitA[2] : valueA.toString();
          const textB = splitB ? splitB[2] : valueB.toString();

          if (numA !== numB) {
            return this.sortDirection === 'asc' ? numA - numB : numB - numA;
          }

          return this.sortDirection === 'asc'
            ? textA.localeCompare(textB)
            : textB.localeCompare(textA);

        case 'description':
          valueA = a.description ?? '';
          valueB = b.description ?? '';
          break;

        case 'type':
          valueA = a.type ?? '';
          valueB = b.type ?? '';
          break;

        default:
          return 0;
      }

      //  NORMAL STRING SORT
      const strA = valueA.toLowerCase();
      const strB = valueB.toLowerCase();

      if (strA < strB) return this.sortDirection === 'asc' ? -1 : 1;
      if (strA > strB) return this.sortDirection === 'asc' ? 1 : -1;

      return 0;

    });

    this.refreshPage();
  }

  // ================= SEARCH =================
  setupSearch() {
    this.searchSubject.pipe(
      debounceTime(200),
      distinctUntilChanged(),
      switchMap(search =>
        this.hsnService.getHSNCodeMasterList(search || '')
      )
    ).subscribe({
      next: (data) => {
        this.hsnCodeList = data || [];
        this.page = 1;
        this.refreshPage();
      }
    });
  }

  // onSearchChange() {
  //   if (!this.searchTerm.trim()) {
  //     this.loadHsnCodes();
  //     return;
  //   }
  //   this.searchSubject.next(this.searchTerm);
  // }

  // ================= ADD =================

  onSearchChange() {
    const value = this.searchTerm?.trim() || '';
    this.searchSubject.next(value);
  }

  resetFilters(): void {
    this.searchTerm = '';
    this.page = 1;
    this.searchSubject.next('');
  }

  openAddModal() {
    this.isDuplicateHSN = false;

    this.isAddMode = true;
    this.isViewMode = false;

    this.selectedHSNCodeId = null;

    this.formHsn = {
      hsncode: '',
      description: '',
      type: ''
    };

    this.originalFormHsn = { ...this.formHsn };

    this.modalRef = this.modalService.open(this.hsnModal, {
      size: 'lg',
      centered: true
    });
  }



  // ================= SAVE =================
  saveHsn() {

    if (!this.formHsn.hsncode || !this.formHsn.type) {
      this.toastService.show('HSN Code and Type are required', {
        classname: 'bg-danger text-white',
        delay: 4000
      });
      return;
    }
    this.loader.show();
    this.hsnService.addHSNCodeMaster(this.formHsn).subscribe({

      next: () => {
        this.loader.hide();
        this.toastService.show('HSN Code added successfully!', {
          classname: 'bg-success text-white',
          delay: 5000
        });

        this.modalRef.close();
        this.loadHsnCodes();
      },

      error: (err) => {
        this.loader.hide();

        let message = 'Something went wrong';

        if (err?.error) {
          if (typeof err.error === 'string') {
            message = err.error;
          } else if (err.error.message) {
            message = err.error.message;
          }
        }

        this.toastService.show(message, {
          classname: 'bg-warning text-white',
          delay: 5000
        });

      }

    });
  }

  onSubmit(form: any) {
    if (form.invalid) {
      Object.values(form.controls).forEach((control: any) => {
        control.markAsTouched();
      });
      return;
    }

    this.saveHsn();
  }
  downloadHSNCodeMasterExcel() {
    this.loader.show();
    this.hsnService.downloadHSNCodeMasterExcel().subscribe((data: Blob) => {

      const blob = new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      const downloadURL = window.URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = downloadURL;
      link.download = 'HSNCodeMasterList.xlsx';

      link.click();

      window.URL.revokeObjectURL(downloadURL);

      this.loader.hide();
      this.toastService.show('Excel downloaded successfully!', {
        classname: 'bg-success text-white',
        delay: 5000
      }); 
    }, error => {
      this.loader.hide();
      this.toastService.show('Failed to download Excel', {
        classname: 'bg-danger text-white',
        delay: 5000
      });
    });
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

    this.hsnService.importHSNCodeExcel(file).subscribe({
      next: (res: any) => {
        this.loader.hide();
        input.value = ''; // reset so selecting the same file again still fires a change event

        // NOTE: assumes the API returns camelCase JSON (insertedCount/skippedCount/
        // failedCount) — adjust the property names below if your API uses PascalCase.
        const summary = res?.data;
        const message = summary
          ? `Import complete: ${summary.insertedCount} added, ${summary.skippedCount} skipped, ${summary.failedCount} failed.`
          : 'HSN Code data imported successfully';

        this.toastService.show(message, {
          classname: summary?.failedCount ? 'bg-warning text-dark' : 'bg-success text-white',
          delay: 5000
        });

        this.loadHsnCodes();
      },
      error: (err) => {
        this.loader.hide();
        input.value = '';

        this.toastService.show('Failed to import HSN Code data', {
          classname: 'bg-danger text-white',
          delay: 5000
        });
      }
    });
  }

  // ================= EDIT =================
  openEditModal(hsn: HsnCodeMasterViewModel) {
    this.isDuplicateHSN = false;

    this.isAddMode = false;
    this.isViewMode = true;

    this.selectedHSNCodeId = hsn.id;

    this.formHsn = {
      hsncode: hsn.hsncode,
      description: hsn.description,
      type: hsn.type
    };

    this.originalFormHsn = { ...this.formHsn };

    this.modalRef = this.modalService.open(this.hsnModal, {
      size: 'lg',
      centered: true
    });
  }


}