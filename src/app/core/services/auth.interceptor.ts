import { HttpInterceptorFn } from '@angular/common/http';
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
    return next(req);
};