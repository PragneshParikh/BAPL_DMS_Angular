import { SearchSelect } from '../../shared/search-select/search-select';
// src\app\components\b2b-docs\b2b-material-transfer-list.ts
// 19.12.2026 B2B Material Transfer list (/b2b-material-transfer) - MaterialTransferDocs of the JobCardScanner
// database, same layout as the B2C /material-transfer. Read-only: B2B transfers are made in the B2B job card.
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
  selector: 'app-b2b-material-transfer-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgbPaginationModule, NgbTooltipModule, SearchSelect],
  templateUrl: './b2b-material-transfer-list.html',
  styleUrl: './b2b-docs.scss'
})
export class B2BMaterialTransferList extends B2BDocListBase {
  readonly kind = 'material-transfers' as const;
  readonly title = 'B2B material transfers';
  readonly fileName = 'B2B_Material_Transfers';
  readonly excelColumns: ExcelColumn[] = [
    { key: 'transferNumber', header: 'Transfer No' }, { key: 'transferDate', header: 'Transfer Date', date: true },
    { key: 'jobCardNumber', header: 'Job Card No' }, { key: 'dealerCode', header: 'Dealer Code' }, { key: 'dealerName', header: 'Dealer' },
    { key: 'partyName', header: 'Party Name' }, { key: 'location', header: 'Location' }, { key: 'transferType', header: 'Transfer Type' },
    { key: 'status', header: 'Status' }, { key: 'billState', header: 'Repair Bill' },
    { key: 'itemType', header: 'Item Type' }, { key: 'itemCode', header: 'Item Code' }, { key: 'itemDescription', header: 'Description' },
    { key: 'hsnCode', header: 'HSN' }, { key: 'itemIssueType', header: 'Issue Type' },
    { key: 'qty', header: 'Qty', num: true }, { key: 'mrp', header: 'MRP', num: true }, { key: 'rate', header: 'Rate', num: true },
    { key: 'discountType', header: 'Discount Type' }, { key: 'discountValue', header: 'Discount', num: true },
    { key: 'itemAmount', header: 'Line Amount', num: true }, { key: 'rackNo', header: 'Rack' }, { key: 'bin', header: 'Bin' },
    { key: 'serialNo', header: 'Serial No' }, { key: 'totalAmount', header: 'Transfer Amount', num: true }
  ];

  constructor(api: B2BDocsService, b2b: B2BJobcardService, storage: StorageService, toaster: ToastService) {
    super(api, b2b, storage, toaster);
  }
}
