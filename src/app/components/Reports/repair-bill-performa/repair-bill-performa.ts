import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoaderService } from '../../../core/services/loader';
import { RepairBillService } from '../../../core/services/repair-bill-service';
import { StorageService } from '../../../core/services/storage';
import { ActivatedRoute, Router } from '@angular/router';
import { IssueTypes } from '../../../constant';
import { CurrencyService } from '../../../core/services/currency-service';

@Component({
  selector: 'app-repair-bill-performa',
  imports: [CommonModule],
  templateUrl: './repair-bill-performa.html',
  styleUrl: './repair-bill-performa.scss',
})
export class RepairBillPerforma implements OnInit {
  performaData: any;
  repairBillId: number;
  partDetails: any[] = [];
  labourDetails: any[] = [];
  currentDate: Date = new Date();
  issueTypes = IssueTypes;
  invoiceTotal: number
  taxSummary: any[] = [];
  sgstRate: number
  cgstRate: number
  igstRate: number



  constructor(private loader: LoaderService,
    private repairBillService: RepairBillService,
    private storageService: StorageService,
    private convertToWord: CurrencyService,
    private route: ActivatedRoute,
    private router: Router,
  ) {

  }
  ngOnInit(): void {
    this.currentDate = new Date();
    this.route.params.subscribe(params => {

      if (params['repairBillId']) {
        this.repairBillId = +params['repairBillId'];
        this.loadgenerateRepairBillPerforma(this.repairBillId);
      }
    });


  }

  loadgenerateRepairBillPerforma(repairBillId: number) {
    this.loader.show();

    const DealerCode = this.storageService.getDealerCode();
    this.repairBillService.generateRepairBillPerformaDetails(DealerCode, repairBillId).subscribe({
      next: (res) => {
        this.loader.hide();
        this.performaData = res || null;
        const details = Array.isArray(res?.repairBillDetail) ? res.repairBillDetail : [];
        this.partDetails = details.filter((x: any) => String(x.itemType).toLowerCase() === 'part');
        this.labourDetails = details.filter((x: any) => String(x.itemType).toLowerCase() === 'labour');
        this.invoiceTotal = Number(res?.subTotal || 0) + Number(res?.roundOff || 0);
        this.loadTaxSummary();

      },
      error: (err) => {
        console.error(err);
        this.loader.hide();

      }

    });
  }
  get invoiceTotalInWords(): string {
    return this.convertToWord.convertToWords(this.invoiceTotal);
  }
  getIssueTypeName(id: number): string {
    return this.issueTypes.find(x => x.id === id)?.name || '';
  }

  backToRepairBill(): void {
    if (this.repairBillId) {
      void this.router.navigate(['/repair-bill', this.repairBillId]);
      return;
    }

    void this.router.navigate(['/repair-bill-list']);
  }

  downloadPerforma(): void {
    window.print();
  }

  get totalTaxable(): number {
    return this.taxSummary.reduce(
      (sum: number, item: any) => sum + (item.taxableValue || 0),
      0
    ) || 0;
  }

  get totalSGST(): number {
    return this.taxSummary.reduce(
      (sum: number, item: any) => sum + (item.sgstAmount || 0),
      0
    ) || 0;
  }

  get totalCGST(): number {
    return this.taxSummary.reduce(
      (sum: number, item: any) => sum + (item.cgstAmount || 0),
      0
    ) || 0;
  }

  get totalIGST(): number {
    return this.taxSummary.reduce(
      (sum: number, item: any) => sum + (item.igstAmount || 0),
      0
    ) || 0;
  }

  loadTaxSummary() {
    this.taxSummary = Array.isArray(this.performaData?.hsncoDeTaxSummary)
      ? this.performaData.hsncoDeTaxSummary
      : [];
  }

}
