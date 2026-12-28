// src\app\core\services\job-category.service.ts
// 28.12.2026 Job Category (B2B / B2C / Both) of the job masters + B2B Priority Master - API JobCategoryController
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export type JobMaster = 'JobType' | 'ServiceHead' | 'ServiceType' | 'JobSource' | 'Complaint';
export type JobCategory = 'B2B' | 'B2C' | 'Both';
export interface B2BPriority { id: number; priorityName: string; sortOrder: number; isActive: boolean; }

/** loaded categories, shared by the cells and the list filters (updated in place when a cell is changed) */
const loaded = new Map<JobMaster, Map<number, JobCategory>>();
/** category of one master row - B2C when it has no entry (or is not loaded yet) */
export function jobCategoryOf(master: JobMaster, id: number | string | null | undefined): JobCategory {
  return loaded.get(master)?.get(Number(id)) ?? 'B2C';
}
/** list filter: true when nothing is selected or the row's category is selected */
export function matchesJobCategory(master: JobMaster, selected: string[], id: number | string | null | undefined): boolean {
  return !selected?.length || selected.includes(jobCategoryOf(master, id));
}

@Injectable({ providedIn: 'root' })
export class JobCategoryService {
  private base = `${environment.apiUrl}/job-category`;
  private cache = new Map<JobMaster, Observable<Map<number, JobCategory>>>();
  constructor(private http: HttpClient) {}

  /** masterId -> category (a row without an entry is B2C) */
  categories(master: JobMaster, reload = false): Observable<Map<number, JobCategory>> {
    if (reload || !this.cache.has(master)) {
      this.cache.set(master, this.http.get<{ masterId: number; jobCategory: JobCategory }[]>(`${this.base}/${master}`).pipe(
        map(rows => {
          const m = new Map((rows || []).map(r => [Number(r.masterId), r.jobCategory] as [number, JobCategory]));
          loaded.set(master, m);
          return m;
        }),
        catchError(() => of(new Map<number, JobCategory>())),
        shareReplay(1)));
    }
    return this.cache.get(master)!;
  }
  setCategory(master: JobMaster, id: number, jobCategory: JobCategory) {
    return this.http.put<{ success: boolean; message: string }>(`${this.base}/${master}/${id}`, { jobCategory }).pipe(
      tap(() => {
        if (!loaded.has(master)) loaded.set(master, new Map());
        loaded.get(master)!.set(Number(id), jobCategory);
      }));
  }

  /** after Add: give the new row its category. B2C needs nothing (no entry = B2C). The new id comes from the
   *  insert response, or else from the reloaded list (newest row with that name). */
  afterInsert(master: JobMaster, res: any, list$: Observable<any>, nameProps: string[], name: string, category: JobCategory): Observable<unknown> {
    if (category === 'B2C') return of(null);
    const direct = typeof res === 'number' ? res : (res?.id ?? res?.Id ?? (typeof res?.data === 'number' ? res.data : res?.data?.id));
    if (Number(direct) > 0) return this.setCategory(master, Number(direct), category);
    const key = (name || '').trim().toLowerCase();
    return list$.pipe(
      map((rows: any) => (Array.isArray(rows) ? rows : rows?.data || [])
        .filter((r: any) => nameProps.some(p => String(r?.[p] ?? '').trim().toLowerCase() === key))
        .reduce((m: number, r: any) => Math.max(m, Number(r?.id) || 0), 0)),
      switchMap((id: number) => id > 0 ? this.setCategory(master, id, category) : of(null)),
      catchError(() => of(null)));
  }
  /** after Edit: save the category when it changed */
  afterUpdate(master: JobMaster, id: number, category: JobCategory): Observable<unknown> {
    return Number(id) > 0 && jobCategoryOf(master, id) !== category ? this.setCategory(master, Number(id), category) : of(null);
  }

  priorities(): Observable<B2BPriority[]> { return this.http.get<B2BPriority[]>(`${this.base}/b2b-priority`); }
  addPriority(p: Partial<B2BPriority>) { return this.http.post<{ success: boolean; message: string }>(`${this.base}/b2b-priority`, p); }
  updatePriority(id: number, p: Partial<B2BPriority>) { return this.http.put<{ success: boolean; message: string }>(`${this.base}/b2b-priority/${id}`, p); }
  deletePriority(id: number) { return this.http.delete<{ success: boolean; message: string }>(`${this.base}/b2b-priority/${id}`); }
}
