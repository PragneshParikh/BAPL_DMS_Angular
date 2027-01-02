//src\app\core\services\storage.ts
import { Injectable } from '@angular/core';

@Injectable({
    providedIn: 'root'
})
export class StorageService {

    encode(data: any): string {
        return btoa(JSON.stringify(data));
    }

    decode(encoded: string): any {
        try {
            return JSON.parse(atob(encoded));
        } catch (err) {
            // ADDED — a corrupted/non-base64 value should never crash app
            // bootstrap. Log it, clean up the bad key, and return null so
            // callers fall back to "no user" instead of throwing.
            console.warn('StorageService: failed to decode stored value, clearing it.', err);
            return null;
        }
    }

    setUser(user: any) {
        const encoded = this.encode(user);
        localStorage.setItem('currentUser', encoded);
    }

    getUser() {
        const data = localStorage.getItem('currentUser');
        if (!data) return null;

        const decoded = this.decode(data);

        // ADDED — if decode failed, remove the bad entry so future calls
        // don't keep hitting the same corrupted value.
        if (decoded === null) {
            localStorage.removeItem('currentUser');
        }

        return decoded;
    }

    getUserId() {
        const data = this.getUser();
        return data?.userId;
    }

    getDealerCode(): string {
        // 03.12.2026 a BG employee is mapped to many dealers (stored as one comma list). Pages put this value
        // straight into URLs / single-dealer filters, so a 600+ code list broke every page (URL too long,
        // "dealer not found"). Such a user now works as ONE dealer at a time - the "working dealer" picked in
        // the profile menu (default: the first mapped dealer). Report dealer dropdowns still offer every mapped dealer.
        const all = this.getAllDealerCodes();
        if (all.length > 1) return this.getWorkingDealer();
        const storedDealerCode = (localStorage.getItem('dealerCode') || '').trim();
        if (storedDealerCode) return storedDealerCode;

        const user = this.getUser();
        return String(user?.dealerCode ?? user?.DealerCode ?? user?.userName ?? '').trim();
    }

    getLoginLocationCode(): string {
        const user = this.getUser();
        const userLocation = String(
            user?.employeeLocationCode ??
            user?.locationCode ??
            user?.LocationCode ??
            localStorage.getItem('employeeLocationCode') ??
            ''
        ).trim();
        return userLocation || (localStorage.getItem('locationCode') || '').trim();
    }

    /** every dealer code this login is mapped to (one for a dealer, many for a BG employee) */
    getAllDealerCodes(): string[] {
        const user = this.getUser();
        const raw = localStorage.getItem('dealerCode')
            || user?.dealerCode
            || user?.DealerCode
            || '';
        return String(raw).split(',').map(c => c.trim()).filter(c => !!c);
    }

    isMultiDealer(): boolean {
        return this.getAllDealerCodes().length > 1;
    }

    /** the one dealer a multi-dealer login is currently working as */
    getWorkingDealer(): string {
        const all = this.getAllDealerCodes();
        const picked = (localStorage.getItem('workingDealer') || '').trim();
        const hit = all.find(c => c.toLowerCase() === picked.toLowerCase());
        return hit || all[0] || '';
    }

    setWorkingDealer(code: string): void {
        if (code) localStorage.setItem('workingDealer', code.trim());
        else localStorage.removeItem('workingDealer');
    }

    setMenuRights(rights: { subMenuId: number; permission: number }[]): void {
        try {
            localStorage.setItem('menuRights', JSON.stringify(rights || []));
        } catch (e) {
            console.error('Failed to persist menu rights', e);
        }
    }

    getMenuRights(): { subMenuId: number; permission: number }[] {
        try {
            const raw = localStorage.getItem('menuRights');
            return raw ? JSON.parse(raw) : [];
        } catch (e) {
            console.error('Failed to parse stored menu rights', e);
            return [];
        }
    }

    clear() {
        localStorage.removeItem('currentUser');
        localStorage.removeItem('token');
        localStorage.removeItem('selectedModule');
        localStorage.removeItem('menuRights');
        localStorage.removeItem('role');
        localStorage.removeItem('workingDealer');
    }

    setRole(role: string) {
        localStorage.setItem('role', role);
    }

    getRole(): string {
        return localStorage.getItem('role') || '';
    }

    isEmployeeRole(): boolean {
        const normalizedRole = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        return normalizedRole === 'employee' || normalizedRole === 'bgemployee';
    }

    isEmployeeLogin(): boolean {
        const user = this.getUser();
        return this.isEmployeeRole() ||
            this.isDealerEmployeeLogin() ||
            !!user?.bgEmployeeCode ||
            !!user?.employeeCode ||
            user?.isMagnemiteDealerEmployee === true;
    }

    isDealerEmployeeLogin(): boolean {
        const normalizedRole = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        const user = this.getUser();
        return !user?.bgEmployeeCode &&
            (normalizedRole === 'employee' ||
             user?.isMagnemiteDealerEmployee === true ||
             !!user?.employeeCode);
    }

    isMagnemiteDealerLogin(): boolean {
        const user = this.getUser();
        if (user?.isMagnemiteDealerEmployee === true) return true;
        return String(user?.compName || '').toLowerCase().includes('magnemite moto llp');
    }

    canViewDcInfoApproval(): boolean {
        const role = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        if (role === 'superadmin') return true;
        if (this.isDealerEmployeeLogin()) return false;

        const designation = (this.getUser()?.employeeDesignation || '')
            .toString()
            .toLowerCase()
            .replace(/[^a-z]/g, '');
        const isGeneralManager = designation.includes('generalmanager') &&
            !designation.includes('assistant') &&
            !designation.includes('deputy');
        const isVicePresident = designation === 'vp' ||
            designation.endsWith('vp') ||
            designation.includes('vicepresident') ||
            designation === 'nationalhead';
        const isZonalSalesManager = designation.endsWith('zsm') ||
            designation.includes('zonalsalesmanager') ||
            designation.includes('zonesalesmanager');
        const isRegionalSalesManager = designation.endsWith('rsm') ||
            designation.includes('regionalsalesmanager');

        return isGeneralManager || isVicePresident || isZonalSalesManager || isRegionalSalesManager;
    }

    canViewPartsPoApproval(): boolean {
        const role = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        return role === 'superadmin' ||
            (!this.isDealerEmployeeLogin() && this.isGeneralManagerDesignation());
    }

    canDecidePartsPoApproval(): boolean {
        const role = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        return role !== 'superadmin' &&
            !this.isDealerEmployeeLogin() &&
            this.isGeneralManagerDesignation();
    }

    private isGeneralManagerDesignation(): boolean {
        const designation = (this.getUser()?.employeeDesignation || '')
            .toString()
            .toLowerCase()
            .replace(/[^a-z]/g, '');
        return designation.includes('generalmanager') &&
            !designation.includes('assistant') &&
            !designation.includes('deputy');
    }

    hasFullAccessRole(): boolean {
        const normalizedRole = this.getRole().toLowerCase().replace(/[^a-z]/g, '');
        return normalizedRole === 'superadmin' || normalizedRole === 'admin' || this.isDealerEmployeeLogin();
    }

    setSelectedModule(module: string) {
        const encoded = this.encode(module);
        localStorage.setItem('selectedModule', encoded);
    }

    getSelectedModule(): string {
        const data = localStorage.getItem('selectedModule');
        if (!data) return '';

        const decoded = this.decode(data);

        if (decoded === null) {
            localStorage.removeItem('selectedModule');
            return '';
        }

        return decoded;
    }
}