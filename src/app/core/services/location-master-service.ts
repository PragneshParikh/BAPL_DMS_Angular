import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LocationDetailModel, UpdateLocationDetail } from '../../ViewModels/models/LocationDetailModel';
import { LocationMenuAccessResponse } from '../../ViewModels/models/LocationMenuAccessModel';
import { StorageService } from './storage';
import { map } from 'rxjs/operators';


@Injectable({
  providedIn: 'root'
})
export class LocationMasterService {
  protected baseUrl = environment.apiUrl;

  constructor(private httpClient: HttpClient, private storage: StorageService) { }

  getAllLocationMaster(): Observable<any> {
    return this.httpClient.get<any>(`${this.baseUrl}/LocationMaster/GetAllLocationMaster`);
  }

  downloadLocationMasterExcel(): Observable<Blob> {
    return this.httpClient.get(`${this.baseUrl}/LocationMaster/DownloadLocationMasterExcel`, { responseType: 'blob' });
  }

  getLocationByDealerCode(dealerCode: string): Observable<any> {
    return this.httpClient.get<any>(`${this.baseUrl}/LocationMaster/GetLocationByDealerCode/${dealerCode}`)
      .pipe(map(response => this.scopeLocationResponse(response, false)));
  }


  getAllLocationByDealerCode(dealerCode: string): Observable<any> {
    return this.httpClient.get<any>(`${this.baseUrl}/LocationMaster/GetAllLocationByDealerCode/${dealerCode}`)
      .pipe(map(response => this.scopeLocationResponse(response, false)));
  }
  
  getLocationDropdownByDealerCode(dealerCode: string | null): Observable<any> {
    let params = new HttpParams();
    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    return this.httpClient.get<any>(`${this.baseUrl}/LocationMaster/GetLocationDropdownByDealerCode`, { params })
      .pipe(map(response => this.scopeLocationResponse(response, false)));
  }

  getLocationByDealerCodeAndAreaId(dealerCode: string, areaId: number): Observable<any> {
    return this.httpClient.get<any>(`${this.baseUrl}/LocationMaster/GetLocationByDealerByAreaId?dealerCode=${dealerCode}&areaId=${areaId}`)
      .pipe(map(response => this.scopeLocationResponse(response, false)));
  }

  getLocationList(dealerCode: string): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/LocationMaster/GetLocationTypeWiseNameByDealerCode?dealerCode=${dealerCode}`)
      .pipe(map(response => this.scopeLocationResponse(response, false)));
  }

  GetDealerPrimaryLocationByAreaId(areaId: number, locCode: string, dealerCode?: string): Observable<any> {
    let params = new HttpParams();

    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }

    params = params.set('areaId', areaId);
    params = params.set('locCode', locCode);

    return this.httpClient.get(`${this.baseUrl}/LocationMaster/GetDealerPrimaryLocationByAreaId`, { params });
  }

getDetail(id: number): Observable<LocationDetailModel> {
    return this.httpClient.get<LocationDetailModel>(`${this.baseUrl}/bg-role/location/${id}`);
  }

  updateDetail(id: number, model: UpdateLocationDetail): Observable<any> {
    return this.httpClient.put(`${this.baseUrl}/bg-role/location/${id}`, model);
  }

  // FIX: locationSelectedModule/locationSelectedArea were accepted as
  // parameters but never actually added to `params` — only roleId was sent.
  // That meant every call silently ignored which Module/Area was picked on
  // the Edit Location page, regardless of what the dropdowns showed.
  getMenuAccess(id: number, roleId?: string, locationSelectedModule?: string, locationSelectedArea?: string): Observable<LocationMenuAccessResponse> {
    let params = new HttpParams();
    if (roleId) params = params.set('roleId', roleId);
    if (locationSelectedModule) params = params.set('module', locationSelectedModule);
    if (locationSelectedArea) params = params.set('area', locationSelectedArea);
    return this.httpClient.get<LocationMenuAccessResponse>(`${this.baseUrl}/bg-role/location/${id}/menu-access`, { params });
  }

  // FIX: same bug as above but for the PUT body — module/area were accepted
  // as parameters but never included in the request body, so the backend's
  // UpdateDealerMenuAccessViewModel.Module always arrived as null, which
  // fails its required-field validation ("The Module field is required.").
  updateMenuAccess(id: number, roleId: string, grantedSubMenuIds: number[], locationSelectedModule: string, locationSelectedArea: string): Observable<any> {
    return this.httpClient.put(`${this.baseUrl}/bg-role/location/${id}/menu-access`, {
      roleId,
      grantedSubMenuIds,
      module: locationSelectedModule,
      area: locationSelectedArea
    });
  }

  importLocationExcel(file: File): Observable<any> {
  const formData = new FormData();
  formData.append('file', file);
  return this.httpClient.post<any>(`${this.baseUrl}/LocationMaster/ImportLocationMasterExcel`, formData);
}

    private scopeLocationResponse(response: any, enforceDealer = true): any {
      const role = (this.storage.getRole() || '').toLowerCase().replace(/[\s_-]/g, '');
      if (role === 'admin' || role === 'superadmin') {
        return response;
      }

      const dealerCode = (this.storage.getDealerCode() || '').trim().toLowerCase();
      const locationCode = (this.storage.getLoginLocationCode() || '').trim().toLowerCase();
      if (!dealerCode && !locationCode) {
        return response;
      }

      const filterRows = (rows: any[]): any[] => rows.filter((row: any) => {
        const rowDealer = String(
          row?.dealerCode ?? row?.DealerCode ?? row?.dealercode ?? row?.Dealercode ?? ''
        ).trim().toLowerCase();
        const rowLocation = String(
          row?.loccode ?? row?.Loccode ?? row?.locCode ?? row?.locationCode ?? row?.LocationCode ?? ''
        ).trim().toLowerCase();

        const dealerMatches = !enforceDealer || !dealerCode || rowDealer === dealerCode;
        const locationMatches = !locationCode || rowLocation === locationCode;
        return dealerMatches && locationMatches;
      });

      if (Array.isArray(response)) {
        return filterRows(response);
      }
      if (Array.isArray(response?.data)) {
        return { ...response, data: filterRows(response.data) };
      }
      if (Array.isArray(response?.Data)) {
        return { ...response, Data: filterRows(response.Data) };
      }
      return response;
    }

}