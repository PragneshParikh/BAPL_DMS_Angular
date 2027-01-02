//src\app\core\services\job-card-service.ts
import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class JobCardService {
  private baseUrl = environment.apiUrl

  constructor(private httpClient: HttpClient) { }

  // 29.12.2026 jobCategory 'B2B' (B2B job card made in DMS): only the masters tagged B2B / Both. Default: B2C list.
  private cat(jobCategory?: string, first = true): string {
    return jobCategory === 'B2B' ? `${first ? '?' : '&'}jobCategory=B2B` : '';
  }

  getJobType(jobCategory?: string): Observable<any> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetJobType${this.cat(jobCategory)}`);
  }

  getServiceHead(jobTypeId: number, jobCategory?: string): Observable<any> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetServiceHead?jobTypeId=${jobTypeId}${this.cat(jobCategory, false)}`);
  }

  getServiceType(serviceHeadId: number, jobCategory?: string): Observable<any> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetServiceType?serviceHeadId=${serviceHeadId}${this.cat(jobCategory, false)}`);
  }

  /** term (24.12.2026): typed chassis / reg no text, 3+ characters - the API then returns only the matches */
  /** 30.12.2026 locationCode: PDI list of a dealer employee = vehicles at his location only */
  /** 31.12.2026 searchBy: Search Criteria 'chassis' | 'reg' (from 1 character) */
  getAllInspectedChassis(dealerCode: string, jobTypeId: number, term?: string, locationCode?: string, searchBy?: 'chassis' | 'reg'): Observable<any> {
    if (!jobTypeId) jobTypeId = 0;
    const parts: string[] = [];
    if (term && term.trim().length >= 1) parts.push(`term=${encodeURIComponent(term.trim())}`);
    if (searchBy) parts.push(`searchBy=${searchBy}`);
    if (locationCode && locationCode.trim()) parts.push(`locationCode=${encodeURIComponent(locationCode.trim())}`);
    const q = parts.length ? `?${parts.join('&')}` : '';
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetAllInspectedChassis/${dealerCode}/${jobTypeId}${q}`);
  }

  getJobSource(jobCategory?: string): Observable<any> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetJobSource${this.cat(jobCategory)}`);
  }

  getPdiChecklist(oemModelId: number): Observable<any> {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetPdiChecklist?oemModelId=${oemModelId}`)
  }

  getJobCardList(search: any): Observable<any> {

    let params = new HttpParams();

    if (search.dealerCode) {
      params = params.set('dealerCode', search.dealerCode);
    }

    if (search.fromDate) {
      params = params.set('dateFrom', search.fromDate);
    }

    if (search.toDate) {
      params = params.set('dateTo', search.toDate);
    }

    if (search.jobNo) {
      params = params.set('jobNo', search.jobNo);
    }

    if (search.registerNo) {
      params = params.set('registerNo', search.registerNo);
    }
    if (search.serviceLocation) {
      params = params.set('serviceLocation', search.serviceLocation);
    }

    if (search.chassisNo) {
      params = params.set('chassisNo', search.chassisNo);
    }

    return this.httpClient.get<any[]>(
      `${this.baseUrl}/JobCard/GetJobCardList`,
      { params }
    );
  }

  insertJobCard(data: any) {
    return this.httpClient.post(`${this.baseUrl}/JobCard/SaveJobCardDetails`, data);
  }

  updateJobCard(data: any) {
    return this.httpClient.put(`${this.baseUrl}/JobCard/UpdateJobCardDetails`, data);
  }

    getJobCardForPrint(jobId: number): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/JobCard/GetJobCardForPrint/${jobId}`);
  }
  getFilterdDataByPaged(fromDate: Date | null, toDate: Date | null, jobNo: number | null, manualJobNo: number | null, pageIndex: number, pageSize: number): Observable<any> {

    const params = {
      pageIndex: pageIndex.toString(),
      pageSize: pageSize.toString(),
      fromDate: fromDate ? new Date(fromDate).toISOString() : '',
      toDate: toDate ? new Date(toDate).toISOString() : '',
      jobNo: jobNo ? jobNo.toString() : '',
      manualJobNo: manualJobNo ? manualJobNo.toString() : ''
    };

    return this.httpClient.get(`${this.baseUrl}/JobCard/GetFilteredJobCard`, { params });
  }

  getOpenJobCardDataByPaged(fromDate: Date | null, toDate: Date | null, jobNo: number | null, manualJobNo: number | null, pageIndex: number, pageSize: number, status: boolean, dealerCode: string | null): Observable<any> {
    const params = {
      pageIndex: pageIndex.toString(),
      pageSize: pageSize.toString(),
      fromDate: fromDate ? new Date(fromDate).toISOString() : '',
      toDate: toDate ? new Date(toDate).toISOString() : '',
      jobNo: jobNo ? jobNo.toString() : '',
      manualJobNo: manualJobNo ? manualJobNo.toString() : '',
      isClosed: status.toString(),
      dealerCode: dealerCode
    };

    return this.httpClient.get(`${this.baseUrl}/JobCard/GetJobCardByStatus`, { params });
  }

  getJobCardById(id: number): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/JobCard/${id}`);
  }

  deleteJobCard(id: number,role:string) {
    return this.httpClient.delete(`${this.baseUrl}/JobCard/DeleteJobCard/${id}/${role}`);
  }

  searchJobCard(payload: any) {
    return this.httpClient.post<any[]>(`${this.baseUrl}/JobCard/SearchJobCard/`, payload)
  }

  getJobCardServiceHistory(chassisNo: string, jobCardId: number) {
    return this.httpClient.get(`${this.baseUrl}/JobCard/GetServiceHistory/${chassisNo}/${jobCardId}`)
  }

  getCIRJobCardDetails(id: number) {

    return this.httpClient.get(`${this.baseUrl}/JobCard/GetCIRJobCardDetails/${id}`)
  }
  getMaterialedJobCardList(jobId: number,dealerCode:string) {
    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetMaterialedJobCardList/${jobId}/${dealerCode}`)
  }

  /** 02.01.2027 next Job No. for the dealer's Job Prefix (each prefix starts at 1) */
  getJobNo(dealerCode: string, jobPrefix?: string | null): Observable<any> {
    const q = jobPrefix ? `?jobPrefix=${encodeURIComponent(jobPrefix)}` : '';
    return this.httpClient.get(`${this.baseUrl}/JobCard/GetNextJobNo/${dealerCode}${q}`);
  }

  getInspectedChassisListDropDown(dealerCode: string): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/JobCard/GetInspectedChassisListDropDown/${dealerCode}`)
  }

  getJobCardListRepairBill(search: any): Observable<any> {

    let params = new HttpParams();

    if (search.dealerCode) {
      params = params.set('dealerCode', search.dealerCode);
    }

    if (search.fromDate) {
      params = params.set('dateFrom', search.fromDate);
    }

    if (search.toDate) {
      params = params.set('dateTo', search.toDate);
    }

    if (search.jobNo) {
      params = params.set('jobNo', search.jobNo);
    }

    if (search.registerNo) {
      params = params.set('registerNo', search.registerNo);
    }

    if (search.chassisNo) {
      params = params.set('chassisNo', search.chassisNo);
    }

    return this.httpClient.get<any[]>(
      `${this.baseUrl}/JobCard/GetJobCardListRepairBill`,
      { params }
    );
  }

  getJobCardStatusById(id: Number): Observable<any> {
    return this.httpClient.get(`${this.baseUrl}/JobCard/GetJobCardStatusById/${id}`);
  }

  getIssueTypebasedJobDetails(
    dealerCode: string | null,
    jobNo: number | null,
    serviceloc: string | null,
    fromDate: string | null,
    toDate: string | null,
    b2bJobNo: string | null = null
  ): Observable<any[]> {
    let params = new HttpParams();

    if (dealerCode) {
      params = params.set('dealerCode', dealerCode);
    }
    if (jobNo) {
      params = params.set('jobNo', jobNo.toString());
    }
    if (serviceloc) {
      params = params.set('serviceloc', serviceloc);
    }
    if (fromDate) {
      params = params.set('fromDate', fromDate);
    }
    if (toDate) {
      params = params.set('toDate', toDate);
    }
    if (b2bJobNo) {
      params = params.set('b2bJobNo', b2bJobNo);
    }

    return this.httpClient.get<any[]>(
      `${this.baseUrl}/JobCard/GetIssueTypebasedJobDetails`,
      { params }
    );
  }

    getLabourCodesByPart(partCode: string, jobId: number): Observable<any[]> {
    let params = new HttpParams()
      .set('partCode', partCode)
      .set('jobId', jobId.toString());

    return this.httpClient.get<any[]>(`${this.baseUrl}/JobCard/GetLabourCodesByPart`, { params });
  }

  getFreeServiceLabour(jobId: number, dealerCode: string) {
  return this.httpClient.get<any[]>(
    `${this.baseUrl}/JobCard/GetFreeServiceLabour?jobId=${jobId}&dealerCode=${dealerCode}`
  );
}
}
