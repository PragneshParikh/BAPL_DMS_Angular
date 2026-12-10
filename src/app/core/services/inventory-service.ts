import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ItemLedgerEntry } from '../../ViewModels/models/item-ledger.model';

type ItemLedgerApiEntry = ItemLedgerEntry & {
  ItemRate?: number | null;
};

@Injectable({
  providedIn: 'root',
})
export class InventoryService {
  protected baseUrl = environment.apiUrl;

  constructor(private httpClient: HttpClient) { }

  get(): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/inventory`);
  }

  getPartsByDealerAndDateRange(formData: any, pageIndex: number, pageSize: number): Observable<any> {

    let params = new HttpParams();

    if (formData.fromDate) {
      params = params.set('fromDate', formData.fromDate);
      params = params.set('toDate', formData.toDate);
    }

    if (formData.dealerCode) {
      params = params.set('dealerCode', formData.dealerCode);
    }

    params = params.set('pageIndex', pageIndex);
    params = params.set('pageSize', pageSize);

    return this.httpClient.get(`${this.baseUrl}/inventory/GetPartsByDealerAndDateRange`, { params });
  }

  getItemLedger(
    fromDate: string,
    toDate: string,
    itemCode: string | null,
    locationCode: string | null,
    locationDealerCode: string | null,
    dealerCode: string | null
  ): Observable<ItemLedgerEntry[]> {
    let params = new HttpParams()
      .set('fromDate', fromDate)
      .set('toDate', toDate);

    if (itemCode) {
      params = params.set('itemCode', itemCode);
    }

    if (locationCode) {
      params = params.set('locationCode', locationCode);
    }

    if (locationDealerCode) {
      params = params.set('locationDealerCode', locationDealerCode);
    }

    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }

    return this.httpClient.get<ItemLedgerApiEntry[]>(`${this.baseUrl}/inventory/GetItemLedger`, { params }).pipe(
      map(entries => entries.map(entry => ({
        ...entry,
        itemRate: entry.itemRate ?? entry.ItemRate ?? 0
      })))
    );
  }

  getItemLedgerExport(dealerCode: string | null): Observable<ItemLedgerEntry[]> {
    let params = new HttpParams();
    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }

    return this.httpClient.get<ItemLedgerApiEntry[]>(
      `${this.baseUrl}/inventory/GetItemLedgerExport`,
      { params }
    ).pipe(
      map(entries => (entries ?? []).map(entry => ({
        ...entry,
        itemRate: entry.itemRate ?? entry.ItemRate ?? 0
      })))
    );
  }
}
