import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { MaintenanceService } from './maintenance.service';
import { MenuAccessService } from './menu-access.service';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment';

/** Attach the DMS bearer token only to requests sent to the DMS API. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const token = localStorage.getItem('token'); // Or get it from a service
    const apiBaseUrl = environment.apiUrl.replace(/\/+$/, '');
    const isDmsApiRequest = req.url === apiBaseUrl
        || req.url.startsWith(`${apiBaseUrl}/`)
        || req.url.startsWith(`${apiBaseUrl}?`);

    if (token && isDmsApiRequest) {
        // 25.12.2026 X-Menu-Id = the page making the call (route data[0]); the API checks this page's action rights
        const menuId = inject(MenuAccessService).currentMenuId();
        // 02.01.2027 X-Menu-Path = the page's URL path: the API also accepts the rights of a menu row with the same path
        // (a sub-screen's page, or a page saved under another menu row) - e.g. dealer employees given pages on /employee-rights
        const menuPath = menuId > 0 ? (inject(Router).url || '').split(/[?#]/)[0] : '';
        req = req.clone({
            setHeaders: {
                Authorization: `Bearer ${token}`,
                ...(menuId > 0 ? { 'X-Menu-Id': String(menuId) } : {}),
                ...(menuPath ? { 'X-Menu-Path': menuPath } : {})
            }
        });
    }
    // 21.12.2026 API being published (Azure app_offline, 503): show "Site under maintenance"
    const maintenance = inject(MaintenanceService);
    return next(req).pipe(tap({
        next: e => { if (isDmsApiRequest && e instanceof HttpResponse) maintenance.apiUp(); },
        error: (e: unknown) => {
            if (isDmsApiRequest && e instanceof HttpErrorResponse) maintenance.apiError(e.status);
            // 25.12.2026 action not allowed for this role: say so (the page's own error message is often generic)
            if (isDmsApiRequest && e instanceof HttpErrorResponse && e.status === 403) {
                const msg = (e.error && (e.error.message || e.error.Message)) || 'You do not have permission to do this.';
                Swal.fire({ toast: true, position: 'top-end', icon: 'warning', title: msg, showConfirmButton: false, timer: 4500, timerProgressBar: true });
            }
        }
    }));
};