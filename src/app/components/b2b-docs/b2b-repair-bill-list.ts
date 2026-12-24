import { SearchSelect } from '../../shared/search-select/search-select';
// src\app\components\b2b-docs\b2b-repair-bill-list.ts
// 19.12.2026 B2B Repair Bill list (/b2b-repair-bill-list) - RepairBillDocs of the JobCardScanner database,
// same layout as the B2C /repair-bill-list. Read-only: B2B bills are made in the B2B job card.
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { StorageService } from '../../core/services/storage';
import { ToastService } from '../../shared/toaster/toast-service';
import { B2BJobcardService } from '../b2b-jobcard/services/b2b-jobcard.service';
import { B2BDocsService } from './b2b-docs.service';
import { B2BDocListBase, ExcelColumn } from './b2b-doc-list-base';

@Component({
  selector: 'app-b2b-repair-bill-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbPaginationModule, NgbTooltipModule, SearchSelect],
  templateUrl: './b2b-repair-bill-list.html',
  styleUrl: './b2b-docs.scss'
})
export class B2BRepairBillList extends B2BDocListBase {
  readonly kind = 'repair-bills' as const;
  readonly title = 'B2B repair bills';
  readonly fileName = 'B2B_Repair_Bills';
  readonly excelColumns: ExcelColumn[] = [
    { key: 'billNumber', header: 'Bill No' }, { key: 'billDate', header: 'Bill Date', date: true },
    { key: 'jobCardNumber', header: 'Job Card No' }, { key: 'dealerCode', header: 'Dealer Code' }, { key: 'dealerName', header: 'Dealer' },
    { key: 'partyName', header: 'Party Name' }, { key: 'regNo', header: 'Reg No' }, { key: 'chassisNo', header: 'Chassis No' },
    { key: 'location', header: 'Location' }, { key: 'billType', header: 'Bill Type' }, { key: 'issueType', header: 'Bill Issue Type' },
    { key: 'status', header: 'Status' },
    { key: 'itemType', header: 'Item Type' }, { key: 'itemCode', header: 'Item / Labour Code' }, { key: 'itemDescription', header: 'Description' },
    { key: 'hsnCode', header: 'HSN / SAC' }, { key: 'itemIssueType', header: 'Issue Type' },
    { key: 'qty', header: 'Qty', num: true }, { key: 'rate', header: 'Rate', num: true },
    { key: 'discountType', header: 'Discount Type' }, { key: 'discountValue', header: 'Discount', num: true },
    { key: 'itemTaxable', header: 'Taxable', num: true }, { key: 'itemTax', header: 'GST', num: true }, { key: 'itemTotal', header: 'Line Total', num: true },
    { key: 'taxableAmount', header: 'Bill Taxable', num: true }, { key: 'taxAmount', header: 'Bill GST', num: true },
    { key: 'totalAmount', header: 'Bill Amount', num: true }, { key: 'amountReceived', header: 'Amount Received', num: true }
  ];

  constructor(api: B2BDocsService, b2b: B2BJobcardService, storage: StorageService, toaster: ToastService) {
    super(api, b2b, storage, toaster);
  }
}
