import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { MaintenanceService } from './maintenance.service';
import { environment } from '../../../environments/environment';

/** Attach the DMS bearer token only to requests sent to the DMS API. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const token = localStorage.getItem('token'); // Or get it from a service
    const apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
    const isDmsApiRequest = req.url === apiBaseUrl
        || req.url.startsWith(`${apiBaseUrl}/`)
        || req.url.startsWith(`${apiBaseUrl}?`);

    if (token && isDmsApiRequest) {
        req = req.clone({
            setHeaders: {
                Authorization: `Bearer ${token}`
            }
        });
    }
    // 21.12.2026 API being published (Azure app_offline, 503): show "Site under maintenance"
    const maintenance = inject(MaintenanceService);
    return next(req).pipe(tap({
        next: e => { if (isDmsApiRequest && e instanceof HttpResponse) maintenance.apiUp(); },
        error: (e: unknown) => {
            if (isDmsApiRequest && e instanceof HttpErrorResponse) maintenance.apiError(e.status);
        }
    }));
};