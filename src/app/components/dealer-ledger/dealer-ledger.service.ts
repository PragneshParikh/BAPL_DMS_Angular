import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { DealerLedgerEntry } from './dealer-ledger.model';

type ErpDealerLedgerEntry = {
  VoucherNo?: string | null;
  VoucherDate?: string | null;
  Particulars?: string | null;
  DRAmt?: number | string | null;
  CRAmt?: number | string | null;
  ClosingAmt?: number | string | null;
  BranchName?: string | null;
  ProductGroupName?: string | null;
  voucherNo?: string | null;
  voucherDate?: string | null;
  particulars?: string | null;
  drAmt?: number | string | null;
  crAmt?: number | string | null;
  closingAmt?: number | string | null;
  branchName?: string | null;
  productGroupName?: string | null;
};

@Injectable({ providedIn: 'root' })
export class DealerLedgerService {
  private readonly endpoint = `${environment.ERPApiUrl}/FinanceReport/GetGroupWiseCustomerLedgerAPI`;
  private readonly productGroup = 2;

  constructor(private readonly http: HttpClient) {}

  getLedger(fromDate: string, toDate: string, partyCode: string): Observable<DealerLedgerEntry[]> {
    const queryFromDate = `${fromDate.slice(0, 7)}-01`;
    return this.getLedgerByProductGroup(queryFromDate, toDate, partyCode, this.productGroup);
  }

  private getLedgerByProductGroup(
    fromDate: string,
    toDate: string,
    partyCode: string,
    productGroup: number
  ): Observable<DealerLedgerEntry[]> {
    const params = new HttpParams()
      .set('Fromdate', fromDate)
      .set('ToDate', toDate)
      .set('PartyCode', partyCode.trim())
      .set('ProductGroup', productGroup);

    return this.http.get<ErpDealerLedgerEntry[]>(this.endpoint, { params }).pipe(
      map(rows => {
        if (!Array.isArray(rows)) {
          throw new Error('ERP returned an invalid Dealer Ledger response.');
        }

        return rows.map(row => this.mapEntry(row)).filter(row => {
          const hasText = [
            row.voucherNo,
            row.voucherDate,
            row.particulars,
            row.branchName,
            row.productGroupName
          ].some(value => !!value?.trim());
          const hasAmount = [row.drAmt, row.crAmt, row.closingAmt]
            .some(amount => amount !== null && amount !== 0);
          return hasText || hasAmount;
        });
      })
    );
  }

  private mapEntry(row: ErpDealerLedgerEntry): DealerLedgerEntry {
    return {
      voucherNo: row.VoucherNo ?? row.voucherNo ?? null,
      voucherDate: row.VoucherDate ?? row.voucherDate ?? null,
      particulars: row.Particulars ?? row.particulars ?? null,
      drAmt: this.toAmount(row.DRAmt ?? row.drAmt),
      crAmt: this.toAmount(row.CRAmt ?? row.crAmt),
      closingAmt: this.toAmount(row.ClosingAmt ?? row.closingAmt),
      branchName: row.BranchName ?? row.branchName ?? null,
      productGroupName: row.ProductGroupName ?? row.productGroupName ?? null
    };
  }

  private toAmount(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === '') return null;
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : null;
  }
}
