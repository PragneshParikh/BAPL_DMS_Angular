// src\app\components\repair-bill-invoice\repair-bill-invoice.ts
import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { RepairBillService } from '../../core/services/repair-bill-service';
import { StorageService } from '../../core/services/storage';

@Component({
  selector: 'app-repair-bill-invoice',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './repair-bill-invoice.html',
  styleUrls: ['./repair-bill-invoice.scss']
})
export class RepairBillInvoiceComponent implements OnInit {

  repairBillId = 0;

  data: any = null;

  details: any[] = [];

  taxSummary: any[] = [];

  loading = false;

  errorMsg = '';

  constructor(
    private route: ActivatedRoute,
    private repairBillService: RepairBillService,
    private storageService: StorageService
  ) { }

  ngOnInit(): void {

    this.repairBillId =
      Number(this.route.snapshot.paramMap.get('id'));

    this.loadInvoice();
  }

  loadInvoice(): void {
    if (!Number.isInteger(this.repairBillId) || this.repairBillId <= 0) {
      this.errorMsg = 'A valid Repair Bill ID is required to load the invoice.';
      return;
    }

    const dealerCode =
      this.storageService.getDealerCode();

    this.loading = true;

    this.repairBillService
      .generateRepairBillPerformaDetails(
        dealerCode,
        this.repairBillId
      )
      .subscribe({

        next: (res: any) => {
          this.data = res || null;
          this.details = Array.isArray(res?.repairBillDetail) ? res.repairBillDetail : [];
          this.taxSummary = Array.isArray(res?.hsncoDeTaxSummary)
            ? res.hsncoDeTaxSummary
            : Array.isArray(res?.hsnCodeTaxSummary) ? res.hsnCodeTaxSummary : [];
          this.loading = false;
          if (!this.data) this.errorMsg = 'Invoice details were not found.';
        },

        error: (err) => {

          console.error(err);

          this.loading = false;

          this.errorMsg =
            'Unable to load invoice.';
        }
      });
  }

  printPage(): void {

    window.print();
  }

  goBack(): void {

    history.back();
  }

  get subTotal(): number {

    return (
      (this.data?.totalPartNetAmount || 0) +
      (this.data?.totalLabourNetAmount || 0)
    );
  }

  getCode(item: any) {
    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partCode
      : item.labourCode;
  }

  getDesc(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partDesc
      : item.labourDescription;
  }

  getRate(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partRate
      : item.rate;
  }

  getQty(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partQty
      : item.qty;
  }

  getDiscount(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partDiscount
      : item.discount;
  }

  getTaxable(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partTaxbleAmount
      : item.taxableAmount;
  }

  getNet(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partNetAmount
      : item.netAmount;
  }

  getHsn(item: any) {

    return String(item?.itemType || '').toLowerCase() === 'part'
      ? item.partHSNCode
      : item.labourHSNCode;
  }

  amountInWords(amount: number): string {

    return `${amount.toFixed(2)} Rupees Only`;
  }
}