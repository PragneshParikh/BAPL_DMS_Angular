import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class ApiTrackingService {
  protected baseURL = environment.apiUrl;

  constructor(private httpClient: HttpClient) { }

  getApiTracking(): Observable<any> {
    return this.httpClient.get(`${this.baseURL}/api-tracking`);
  }

  getDataByFilter(fromDate: Date, toDate: Date, endPoint: string, searchCriteria: string, status: string): Observable<any> {

    const formatLocalDateTime = (date: Date): string => {
      const pad = (value: number): string => String(value).padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    };

    const params = {
      fromDate: formatLocalDateTime(fromDate),
      toDate: formatLocalDateTime(toDate),
      endPoint: endPoint || '',
      searchCriteria: searchCriteria || '',
      status: status || ''
    };

    return this.httpClient.get(`${this.baseURL}/api-tracking/FilterData`, { params });

  }

  getExcelDownload(): Observable<any> {
    return this.httpClient.get(`${this.baseURL}/api-tracking/DownloadExcel`, { responseType: 'blob' });
  }
}
