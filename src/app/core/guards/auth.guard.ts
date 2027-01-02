import { Injectable } from '@angular/core';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

// Auth Services
import { AuthenticationService } from '../services/auth.service';
import { RolewiseMenuService } from '../services/rolewisemenu-service';
import { StorageService } from '../services/storage';
import { MenuAccessService } from '../services/menu-access.service';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class AuthGuard {
    constructor(
        private router: Router,
        private roleMenuService: RolewiseMenuService,
        private authService: AuthenticationService,
        private storageService: StorageService,
        private menuAccess: MenuAccessService
    ) { }

    canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        const currentUser = this.authService.currentUserValue;
        if (!currentUser) {
            this.router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
            return false;
        }

        return true;
    }

    canActivateChild(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | Observable<boolean> {
        // 25.12.2026 a restricted user whose rights are not loaded yet (first page after login): load them, then decide
        if (!this.authService.currentUserValue) return this.check(route, state);
        // 29.12.2026 the action catalog names the sub-screens with their own rights row - load it before deciding
        return this.menuAccess.loadCatalog().pipe(switchMap(() =>
            this.menuAccess.isRestrictedRole() && !(this.storageService.getMenuRights() || []).length
                ? this.menuAccess.refreshMenuRights().pipe(map(() => this.check(route, state)))
                : of(this.check(route, state))));
    }

    private check(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
        const currentUser = this.authService.currentUserValue;

        if (!currentUser) {
            this.router.navigate(['/login'], { queryParams: { returnUrl: state.url } });
            return false;
        }

        const requestedUrl = state.url;
        const requestedPath = requestedUrl.split(/[?#]/, 1)[0];

        const role = (this.storageService.getRole() || '').toLowerCase().trim();
        if (requestedUrl === '/' || requestedUrl === '') {
            return true;
        }
        if (requestedPath === '/api-tracking' && role !== 'superadmin' && !this.storageService.isEmployeeRole()) {
            this.router.navigate(['/']);
            return false;
        }

        if (requestedPath === '/dc-info' && this.storageService.isEmployeeRole()) {
            const menuId = Number(route.data[0]);
            const permission = this.storageService.getMenuRights()
                .filter(right => Number(right?.subMenuId) === menuId)
                .reduce((current, right) => current | (Number(right?.permission) || 0), 0);
            if ((permission & 1) !== 1) {
                this.router.navigate(['/']);
                return false;
            }
        }

        const normalizedRole = role.replace(/[^a-z]/g, '');
        if (requestedPath === '/support/tickets' &&
            (normalizedRole === 'dealer' || this.storageService.isDealerEmployeeLogin())) {
            return true;
        }

        if (requestedPath === '/role-menu-rights' && normalizedRole !== 'superadmin') {
            this.router.navigate(['/']);
            return false;
        }

        if (requestedPath === '/dealer-challan-approval') {
            if (this.storageService.canViewDcInfoApproval()) return true;
            this.router.navigate(['/']);
            return false;
        }

        if (requestedPath === '/parts-po-approval' ||
            requestedPath.startsWith('/parts-po-approval/')) {
            if (this.storageService.canViewPartsPoApproval()) return true;
            this.router.navigate(['/']);
            return false;
        }

        // 25.12.2026 role-wise rights now apply to BG employees / location logins too (the "temporary" full page access
        // for employees has ended) - only SuperAdmin / Admin open every page without rights.
        if (!this.menuAccess.isRestrictedRole()) {
            return true;
        }

        if (requestedPath === '/ffir-report'
            && (normalizedRole === 'dealer' || normalizedRole === 'bgemployee')) {
            return true;
        }

        let menuRights: any[] = [];

        try {
            menuRights = this.storageService.getMenuRights();
        } catch (e) {
            console.error('Invalid menuRights in storage');
            this.authService.logout();      
            this.router.navigate(['/login']);
            return false;
        }

        // 29.12.2026 a sub-screen (add / edit / detail ...) is checked on its own rights row when it has one
        const subMenuId = route.data[0] === 0 ? 0 : (this.menuAccess.menuIdOf(route) || route.data[0]);

        if (subMenuId === 0) {
            return true;
        }

        if (!subMenuId) {
            this.router.navigate(['/']);
            return false;
        }

        // A user can have more than one rights row for a page (two roles, or legacy
        // duplicate rows). Combine them - a 0-permission row must not hide a grant.
        const permission = (menuRights || [])
            .filter(r => Number(r?.subMenuId) === Number(subMenuId))
            .reduce((acc, r) => acc | (Number(r?.permission) || 0), 0);

        const hasAccess = permission > 0;

        if (!hasAccess) {
            this.router.navigate(['/']);
            return false;
        }

        // 27.11.2026 - an "add" page needs the Add right (bit 2), not only View
        const path = (requestedUrl || '').split('?')[0].toLowerCase();
        if (/\/add(\/|$)/.test(path) && (permission & 2) !== 2) {
            this.router.navigate(['/']);
            return false;
        }

        return true;
    }

}