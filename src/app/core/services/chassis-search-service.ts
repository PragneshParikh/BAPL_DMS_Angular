import { Injectable } from '@angular/core';

import { HttpClient } from '@angular/common/http';

import { environment } from '../../../environments/environment';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class ChassisSearchService {

  protected baseUrl =
    environment.apiUrl;

  constructor(
    private httpClient: HttpClient
  ) { }

  // ============================================
  // GET CHASSIS DETAILS
  // ============================================

  getChassisDetails(
    chassisNumber: string
  ) {

    return this.httpClient.get(
      `${this.baseUrl}/chassis/${chassisNumber}`
    );
  }

  // ============================================
  // IMPORT CHASSIS EXCEL
  // ============================================

  importChassisExcel(
    file: File
  ) {

    const formData =
      new FormData();

    formData.append(
      'file',
      file
    );

    return this.httpClient.post(
      `${this.baseUrl}/chassis/import`,
      formData
    );
  }

  getGlobalChassisDetails(chassisNo: string): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/chassis/global/${chassisNo}`);
  }

  getChassisDetailsByLocationCode(locationCode: string): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/chassis-details/chassisList?locationCode=${locationCode}`);
  }
   getAllSoldChassis() {
    return this.httpClient.get<any[]>(`${this.baseUrl}/chassis-details/soldChassis`);
  }

   searchVehicleSalesChassis(searchText: string, pageIndex: number, searchCriteria = 'chassis') {
     return this.httpClient.get<{ chassisNo: string[]; regNo: string[]; hasMore: boolean }>(
       `${this.baseUrl}/JobCard/SearchVehicleSalesChassis`,
       { params: { searchText, pageIndex, searchCriteria } }
     );
   }

    searchGlobalChassisList(term: string): Observable<any[]> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/chassis/global-list`,{ params: { term } });
  }
}