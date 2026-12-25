// src\app\core\services\rights-dom-guard.service.ts
// 25.12.2026 Hides, on EVERY page, the action buttons the logged-in role has no right for - so all Workshop pages follow
// Role Menu Rights without editing each page. Works from what is on screen (button text, title / aria-label, icon):
//   Add / New / Create, Edit / pencil, Delete / Remove / bin, Print, Excel / Export / Download, Import / Upload,
//   Approve, Reject, Dispatch, Job Search.
// Inside a form or a pop-up, Add / Edit / Delete of a LINE (part, labour, complaint ...) needs Add or Edit of the page
// (it is part of saving the document); in a list they need Add / Edit / Delete of the page.
// SuperAdmin / Admin see everything. An element with data-rights-skip (or inside one) is never touched.
// This is convenience only - the API refuses the same actions (MenuRightsFilter) even if a button is shown.
import { Injectable, NgZone } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { MenuAccessService, MenuPermissionBit as B } from './menu-access.service';

const SELECTOR = [
  'button', 'a.btn', 'a[title]', 'a[role="button"]', '.dropdown-item', '[role="button"]',
  'i[class*="ri-delete"]', 'i[class*="ri-edit"]', 'i[class*="ri-pencil"]', 'i[class*="ri-printer"]', 'i[class*="ri-file-excel"]'
].join(',');
const OUTSIDE = 'app-topbar, app-sidebar, #page-topbar, .app-menu, .navbar-menu, app-page-tabs, .page-tabs, app-footer, footer, '
  + '.rmr-table, app-db-filter, [data-rights-skip], .swal2-container, .db-head-tools, .dbf';

@Injectable({ providedIn: 'root' })
export class RightsDomGuard {
  private observer?: MutationObserver;
  private timer: any;

  constructor(private access: MenuAccessService, private router: Router, private zone: NgZone) {}

  start(): void {
    if (this.observer || typeof MutationObserver === 'undefined') return;
    this.access.loadCatalog().subscribe(() => this.schedule());
    this.zone.runOutsideAngular(() => {
      this.observer = new MutationObserver(() => this.schedule());
      this.observer.observe(document.body, { childList: true, subtree: true });
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.schedule());
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.apply(), 120);
  }

  private apply(): void {
    const restricted = this.access.isRestrictedRole();
    const menuId = this.access.currentMenuId();
    document.querySelectorAll<HTMLElement>(SELECTOR).forEach(el => {
      if (el.closest(OUTSIDE)) return;
      // an icon inside a button is decided by the button
      if (el.tagName === 'I' && el.parentElement?.closest('button, a, [role="button"]')) return;
      const need = restricted && menuId > 0 ? (this.extraOf(el, menuId) || this.needOf(el)) : 0;
      const allowed = !need || this.access.can(menuId, need);
      if (!allowed) {
        if (!el.hasAttribute('data-rights-hidden')) {
          el.setAttribute('data-rights-hidden', '');
          el.style.setProperty('display', 'none', 'important');
        }
      } else if (el.hasAttribute('data-rights-hidden')) {
        el.removeAttribute('data-rights-hidden');
        el.style.removeProperty('display');
      }
    });
  }

  /** 25.12.2026 a page-specific button (Service Schedule, PDI Checklist, Insurance, Discount ...) needs its own right */
  private extraOf(el: HTMLElement, menuId: number): number {
    const extras = this.access.extrasOf(menuId);
    if (!extras.length) return 0;
    // an icon-only button names its action in data-right="<label>"
    const marked = (el.getAttribute('data-right') || '').trim().toLowerCase();
    if (marked) return extras.find(e => e.label.toLowerCase() === marked)?.bit ?? 0;
    const t = ((el.innerText || el.textContent || '') + ' ' + (el.getAttribute('title') || '')).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!t || t.length > 60) return 0;
    // "Sync New DMS Data" -> Sync, "+Discount" -> Discount, "Add Insurance" -> Insurance
    const hit = extras.find(e => t.includes(e.label.toLowerCase()));
    return hit ? hit.bit : 0;
  }

  /** right(s) a button needs, any one is enough; 0 = not an action button (Search, Reset, Close, Save ...) */
  private needOf(el: HTMLElement): number {
    const text = (el.innerText || el.textContent || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60);
    const title = ((el.getAttribute('title') || '') + ' ' + (el.getAttribute('aria-label') || '')).toLowerCase();
    const icons = (el.className + ' ' + Array.from(el.querySelectorAll('i,span')).map(i => (i as HTMLElement).className).join(' ')).toLowerCase();
    const words = text + ' ' + title;
    const inForm = !!el.closest('form, .modal, .modal-content, [role="dialog"], .offcanvas');
    const lineOr = (bit: number) => (inForm ? B.Create | B.Edit | bit : bit);

    if (/\b(search|reset|clear|close|cancel|back|refresh|filter|show all|view all|apply|go)\b/.test(text) && !/job search/.test(words)) return 0;
    if (/\bapprov/.test(words) && !/list|record|approved/.test(words)) return B.Approve;
    if (/\breject/.test(words)) return B.Reject;
    if (/\bdispatch\b/.test(words) && !/list|view|report/.test(words)) return B.Dispatch | B.Create | B.Edit;
    if (/job search/.test(words)) return B.JobSearch;
    if (/\b(import|upload)\b/.test(words) || /ri-upload|ri-file-upload/.test(icons)) return inForm && !/import/.test(words) ? B.Create | B.Edit | B.Import : B.Import;
    if (/\b(excel|export|download)\b/.test(words) || /ri-file-excel|ri-download/.test(icons)) return B.Export;
    if (/\bprint\b|\bpdf\b/.test(words) || /ri-printer/.test(icons)) return B.Print;
    if (/\b(delete|remove)\b/.test(words) || /ri-delete|delete-bin/.test(icons)) return lineOr(B.Delete);
    if (/\b(edit|modify)\b/.test(words) || /ri-edit|ri-pencil/.test(icons)) return inForm ? B.Create | B.Edit : B.Edit;
    if (/^(\+\s*)?(add|new|create)\b|^add new|^\+$/.test(text) || /\b(add|new|create)\b/.test(title) || /ri-add-line|ri-add-circle|ri-add-box/.test(icons))
      return inForm ? B.Create | B.Edit : B.Create;
    return 0;
  }
}
