// BAPL_DMS_Angular\src\app\layouts\sidebar\sidebar.component.ts
import { Component, OnInit, EventEmitter, Output, ViewChild, ElementRef } from '@angular/core';
import { NavigationEnd, Route, Router, RouterModule } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { MENU } from './menu';
import { MenuItem } from './menu.model';
import { environment } from '../../../environments/environment';
import { CommonModule } from '@angular/common';
import { NgbCollapseModule } from '@ng-bootstrap/ng-bootstrap';
import { SimplebarAngularModule } from 'simplebar-angular';
import { MenuService } from '../../core/services/menu-service';
import { BehaviorSubject, filter } from 'rxjs';
import { RolewiseMenuService } from '../../core/services/rolewisemenu-service';
import { LoaderService } from '../../core/services/loader';
import { StorageService } from '../../core/services/storage';
import { AuthenticationService } from '../../core/services/auth.service';
import { PageTabsService } from '../../core/services/page-tabs.service';
import { MenuAccessService } from '../../core/services/menu-access.service';
@Component({
  selector: 'app-sidebar',
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss'],
  imports: [CommonModule, NgbCollapseModule, RouterModule, TranslateModule, SimplebarAngularModule],
  standalone: true
})
export class SidebarComponent implements OnInit {

  menu: any;
  toggle: any = true;
  menuItems: MenuItem[] = [];
  filteredMenuItems: MenuItem[] = [];
  @ViewChild('sideMenu') sideMenu!: ElementRef;
  @Output() mobileMenuButtonClicked = new EventEmitter();
  isSidebarActive = true;

  constructor(public translate: TranslateService,
    private menuService: MenuService,
    private roleWiseMenuService: RolewiseMenuService,
    private loader: LoaderService,
    private storageService: StorageService,
    private router: Router,
    private authService: AuthenticationService,
    private pageTabs: PageTabsService,
    private menuAccess: MenuAccessService
  ) {
    translate.setDefaultLang('en');
  }

  private ensureSupportCategoryMasterMenu(items: MenuItem[]): void {
    if (!this.storageService.hasFullAccessRole()) return;

    const categoryMasterPath = '/masters/support-category-master';
    if (this.hasRouteRecursive(items, categoryMasterPath)) return;

    let mastersGroup = this.findMenuGroup(items, 'master') ??
      this.findMenuGroup(items, 'masters');
    if (!mastersGroup) {
      mastersGroup = {
        id: -1610,
        label: 'Masters',
        icon: 'ri-database-2-line',
        module: 'showroom',
        isCollapsed: true,
        subItems: []
      };
      items.push(mastersGroup);
    }

    mastersGroup.subItems = [...(mastersGroup.subItems ?? []), {
      id: -1611,
      label: 'Support Category Master',
      link: categoryMasterPath,
      module: 'showroom',
      parentId: mastersGroup.id
    }];
  }

  private ensureRoleConfigurationMenu(items: MenuItem[]): void {
    const role = (this.storageService.getRole() || '').trim().toLowerCase();
    if (role !== 'admin' && role !== 'superadmin') return;

    let mastersGroup = this.findMenuGroup(items, 'master') ??
      this.findMenuGroup(items, 'masters');
    if (!mastersGroup) {
      mastersGroup = {
        id: -1620,
        label: 'Masters',
        icon: 'ri-database-2-line',
        isCollapsed: true,
        subItems: []
      };
      items.push(mastersGroup);
    }

    const rolePages: MenuItem[] = [
      { id: -1621, label: 'Role Master', link: '/role-master', parentId: mastersGroup.id }
    ];
    if (role === 'superadmin') {
      rolePages.push({ id: -1622, label: 'Role Menu Rights', link: '/role-menu-rights', parentId: mastersGroup.id });
    }
    mastersGroup.subItems = [...(mastersGroup.subItems ?? []),
      ...rolePages.filter(page => !this.hasRouteRecursive(items, page.link!))];
  }

  private removeRoleMenuRightsMenu(items: MenuItem[]): MenuItem[] {
    return items.flatMap(item => {
      if (item.link === '/role-menu-rights') return [];
      if (!item.subItems?.length) return [item];

      const subItems = this.removeRoleMenuRightsMenu(item.subItems);
      return subItems.length ? [{ ...item, subItems }] : [];
    });
  }

  private ensureDealerLedgerMenu(items: MenuItem[]): void {
    if (this.hasRouteRecursive(items, '/dealer-ledger')) return;

    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!this.storageService.hasFullAccessRole() && !['dealer', 'bgemployee'].includes(role)) return;

    let accountsGroup = this.findMenuGroup(items, 'accounts');
    if (!accountsGroup) {
      accountsGroup = {
        id: -1800,
        label: 'Accounts',
        icon: 'ri-wallet-3-line',
        module: 'account',
        isCollapsed: true,
        subItems: []
      };
      items.push(accountsGroup);
    }

    accountsGroup.subItems = [...(accountsGroup.subItems ?? []), {
      id: -1801,
      label: 'Dealer Ledger',
      link: '/dealer-ledger',
      module: 'account',
      parentId: accountsGroup.id
    }];
  }

  private ensureDcInfoApprovalMenu(items: MenuItem[]): void {
    if (this.hasRouteRecursive(items, '/dealer-challan-approval')) return;
    if (!this.storageService.canViewDcInfoApproval()) return;

    const approvalGroup = this.ensureBgApprovalGroup(items);

    approvalGroup.subItems = [...(approvalGroup.subItems ?? []), {
      id: 188,
      label: 'DC Info Approval',
      link: '/dealer-challan-approval',
      module: 'workshop',
      parentId: approvalGroup.id
    }];
  }

  private ensurePartsPoApprovalMenu(items: MenuItem[]): void {
    if (!this.storageService.canViewPartsPoApproval() ||
        this.hasRouteRecursive(items, '/parts-po-approval')) return;

    const approvalGroup = this.ensureBgApprovalGroup(items);
    approvalGroup.subItems = [...(approvalGroup.subItems ?? []), {
      id: 193,
      label: 'Parts PO Approval',
      link: '/parts-po-approval',
      module: 'WorkShop',
      parentId: approvalGroup.id
    }];
  }

  private ensureBgApprovalGroup(items: MenuItem[]): MenuItem {
    let approvalGroup = this.findMenuGroup(items, 'bg approval') ??
      this.findMenuGroup(items, 'bg warranty') ??
      this.findMenuGroup(items, 'warranty');
    if (!approvalGroup) {
      approvalGroup = {
        id: -1880,
        label: 'BG Approval',
        icon: 'ri-shield-check-line',
        module: 'workshop',
        isCollapsed: true,
        subItems: []
      };
      items.push(approvalGroup);
    } else {
      approvalGroup.label = 'BG Approval';
    }
    return approvalGroup;
  }

  private renameBgWarrantyGroup(items: MenuItem[]): void {
    const group = this.findMenuGroup(items, 'bg warranty');
    if (group) group.label = 'BG Approval';
  }

  private removeUnauthorizedDcInfoApprovalMenu(items: MenuItem[]): MenuItem[] {
    return items.flatMap(item => {
      if (item.link === '/dealer-challan-approval') return [];
      if (!item.subItems?.length) return [item];

      const subItems = this.removeUnauthorizedDcInfoApprovalMenu(item.subItems);
      return subItems.length ? [{ ...item, subItems }] : [];
    });
  }

  private removePartsPoApprovalMenu(items: MenuItem[]): MenuItem[] {
    return items.flatMap(item => {
      if (item.link === '/parts-po-approval') return [];
      if (!item.subItems?.length) return [item];

      const subItems = this.removePartsPoApprovalMenu(item.subItems);
      return subItems.length ? [{ ...item, subItems }] : [];
    });
  }

  async ngOnInit() {

    document.documentElement.setAttribute(
      "data-sidebar-size",
      "sm-hover-active"
    );

    this.isSidebarActive = true;

    await this.getMasterMenu();
    this.loadRoleWiseMenuRights();
    // Subscribe to active module for filtering
    this.menuService.activeModule$.subscribe(module => this.filterMenuByModule(module));

    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd)
      )
      .subscribe(() => {
        this.activateMenuByRoute();
      });

    // Initial page load
    this.activateMenuByRoute();
  }

  activateMenuByRoute(): void {
    setTimeout(() => {
      this.initActiveMenu();
    });
  }

  /***
   * Activate droup down set
   */
  ngAfterViewInit() {
    setTimeout(() => {
      this.initActiveMenu();
    }, 0);
  }

  removeActivation(items: any) {
    items.forEach((item: any) => {
      item.classList.remove("active");
      item.classList.remove("sidebar-page-active");
    });
  }

  toggleItem(item: any) {
    this.filteredMenuItems.forEach((menuItem: any) => {

      if (menuItem == item) {
        menuItem.isCollapsed = !menuItem.isCollapsed
      } else {
        menuItem.isCollapsed = true
      }
      if (menuItem.subItems) {
        menuItem.subItems.forEach((subItem: any) => {

          if (subItem == item) {
            menuItem.isCollapsed = !menuItem.isCollapsed
            subItem.isCollapsed = !subItem.isCollapsed
          } else {
            subItem.isCollapsed = true
          }
          if (subItem.subItems) {
            subItem.subItems.forEach((childitem: any) => {

              if (childitem == item) {
                childitem.isCollapsed = !childitem.isCollapsed
                subItem.isCollapsed = !subItem.isCollapsed
                menuItem.isCollapsed = !menuItem.isCollapsed
              } else {
                childitem.isCollapsed = true
              }
              if (childitem.subItems) {
                childitem.subItems.forEach((childrenitem: any) => {

                  if (childrenitem == item) {
                    childrenitem.isCollapsed = false
                    childitem.isCollapsed = false
                    subItem.isCollapsed = false
                    menuItem.isCollapsed = false
                  } else {
                    childrenitem.isCollapsed = true
                  }
                })
              }
            })
          }
        })
      }
    });
  }

  activateParentDropdown(item: any) {
    item.classList.add("active");
    let parentCollapseDiv = item.closest(".collapse.menu-dropdown");

    if (parentCollapseDiv) {
      parentCollapseDiv.parentElement.children[0].classList.add("active");
      if (parentCollapseDiv.parentElement.closest(".collapse.menu-dropdown")) {
        if (parentCollapseDiv.parentElement.closest(".collapse").previousElementSibling)
          parentCollapseDiv.parentElement.closest(".collapse").previousElementSibling.classList.add("active");
        if (parentCollapseDiv.parentElement.closest(".collapse").previousElementSibling.closest(".collapse")) {
          parentCollapseDiv.parentElement.closest(".collapse").previousElementSibling.closest(".collapse").previousElementSibling.classList.add("active");
        }
      }
      return false;
    }
    return false;
  }

  updateActive(event: any) {
    const target = event.currentTarget as HTMLAnchorElement;
    const ul = document.getElementById("navbar-nav");
    if (ul) {
      const items = Array.from(ul.querySelectorAll<HTMLAnchorElement>("a.nav-link"));
      this.removeActivation(items);
    }
    this.activateParentDropdown(target);
    target.classList.add("sidebar-page-active");
  }

  initActiveMenu() {
    let pathName = window.location.pathname;
    // Check if the application is running in production
    if (environment.production) {
      // Modify pathName for production build
      pathName = pathName.replace('/velzon/angular/master', '');
    }

    const ul = document.getElementById("navbar-nav");
    if (ul) {
      const items = Array.from(ul.querySelectorAll<HTMLAnchorElement>("a.nav-link"));
      this.removeActivation(items);

      const activeTabId = this.pageTabs.activeTabId();
      const activeTab = this.pageTabs.tabs().find(tab => tab.id === activeTabId);
      const menuId = activeTab?.menuId;
      const normalizedPath = this.normalizeMenuPath(pathName);
      const exactOrLongestMatch = items
        .map((item: HTMLAnchorElement) => ({
          item,
          path: this.normalizeMenuPath(item.pathname)
        }))
        .filter(({ path }) => normalizedPath === path || normalizedPath.startsWith(`${path}/`))
        .sort((left, right) => right.path.length - left.path.length)[0]?.item;
      const matchingMenuItem = exactOrLongestMatch
        ?? (menuId !== null && menuId !== undefined
          ? items.find((item: HTMLAnchorElement) => Number(item.dataset['menuId']) === menuId)
          : undefined);

      if (matchingMenuItem) {
        const matchingMenuId = Number(matchingMenuItem.dataset['menuId']);
        const pageMenuItem = Number.isSafeInteger(matchingMenuId)
          ? this.findMenuItemById(matchingMenuId, this.filteredMenuItems)
          : this.findMenuItem(pathName, this.filteredMenuItems);
        if (pageMenuItem) {
          this.expandMenuPath(this.filteredMenuItems, pageMenuItem);
        }
        this.activateParentDropdown(matchingMenuItem);
        matchingMenuItem.classList.add("sidebar-page-active");
      }
    }
  }

  private normalizeMenuPath(path: string): string {
    const normalized = environment.production
      ? path.replace('/velzon/angular/master', '')
      : path;
    return normalized.replace(/\/+$/, '') || '/';
  }

  private findMenuItemById(menuId: number, menuItems: MenuItem[]): MenuItem | null {
    for (const item of menuItems) {
      if (Number(item.id) === menuId) {
        return item;
      }

      const nested = item.subItems?.length
        ? this.findMenuItemById(menuId, item.subItems)
        : null;
      if (nested) {
        return nested;
      }
    }

    return null;
  }

  private expandMenuPath(menuItems: MenuItem[], target: MenuItem): boolean {
    for (const item of menuItems) {
      if (item === target) {
        return true;
      }

      if (item.subItems?.length && this.expandMenuPath(item.subItems, target)) {
        item.isCollapsed = false;
        return true;
      }
    }

    return false;
  }

  private findMenuItem(pathname: string, menuItems: any[]): any {
    for (const menuItem of menuItems) {
      if (menuItem.link && menuItem.link === pathname) {
        return menuItem;
      }

      if (menuItem.subItems) {
        const foundItem = this.findMenuItem(pathname, menuItem.subItems);
        if (foundItem) {
          return foundItem;
        }
      }
    }

    return null;
  }
  /**
   * Returns true or false if given menu item has child or not
   * @param item menuItem
   */
  hasItems(item: MenuItem) {
    return Array.isArray(item.subItems) && item.subItems.length > 0;
  }

  /**
   * Toggle the menu bar when having mobile screen
   */
  toggleMobileMenu() {

    const currentSize =
      document.documentElement.getAttribute("data-sidebar-size");

    if (currentSize === "sm-hover-active") {

      document.documentElement.setAttribute(
        "data-sidebar-size",
        "sm-hover"
      );

      this.isSidebarActive = false;

    } else {

      document.documentElement.setAttribute(
        "data-sidebar-size",
        "sm-hover-active"
      );

      this.isSidebarActive = true;
    }
  }

  /**
   * SidebarHide modal
   * @param content modal content
   */
  SidebarHide() {
    document.body.classList.remove('vertical-sidebar-enable');
  }

  /**
   * Maps the /menu API response to the MenuItem shape the template expects.
   * Accepts common alternative field names so a backend naming change
   * (menuName, subMenus, children, moduleName, url ...) does not blank the sidebar.
   */
  private normalizeMenu(items: any[]): MenuItem[] {
    if (!Array.isArray(items)) return [];
    return items.map((m: any) => {
      const children = m.subItems ?? m.subMenus ?? m.subMenu ?? m.children ?? m.SubItems;
      return {
        ...m,
        id: m.id ?? m.menuId ?? m.Id,
        label: m.label ?? m.menuName ?? m.name ?? m.title ?? m.Label,
        icon: m.icon ?? m.menuIcon ?? m.iconClass ?? m.Icon,
        link: m.link ?? m.url ?? m.route ?? m.path ?? m.Link,
        module: m.module ?? m.moduleName ?? m.Module,
        isTitle: m.isTitle ?? m.IsTitle ?? false,
        isCollapsed: m.isCollapsed ?? true,
        subItems: Array.isArray(children) ? this.normalizeMenu(children) : undefined
      } as MenuItem;
    });
  }

  private menuLabelMap(items: MenuItem[]): Map<number, string> {
    const labels = new Map<number, string>();
    const collect = (menuItems: MenuItem[]): void => {
      for (const item of menuItems) {
        const id = Number(item.id);
        const translatedLabel = item.label === undefined || item.label === null
          ? ''
          : this.translate.instant(String(item.label));
        const label = typeof translatedLabel === 'string' ? translatedLabel.trim() : '';

        if (Number.isSafeInteger(id) && id >= 0 && label) {
          labels.set(id, label);
        }

        if (item.subItems?.length) {
          collect(item.subItems);
        }
      }
    };

    collect(items);
    return labels;
  }

  private menuModuleMap(items: MenuItem[]): Map<number, string> {
    const modules = new Map<number, string>();
    const collect = (menuItems: MenuItem[], inheritedModule?: string): void => {
      for (const item of menuItems) {
        const id = Number(item.id);
        const module = item.module?.toString().trim() || inheritedModule;

        if (Number.isSafeInteger(id) && id >= 0 && module) {
          modules.set(id, module);
        }

        if (item.subItems?.length) {
          collect(item.subItems, module);
        }
      }
    };

    collect(items);
    return modules;
  }

  private ensurePartsD2DReportMenu(items: MenuItem[]): void {
    if (this.hasRouteRecursive(items, '/parts-d2d-report')) return;

    // 27.11.2026 - this link was added for EVERY login, so it showed even after its rights were removed in
    // Role Menu Rights. The page is a normal MenuMaster page (rights id 158) and comes from /api/menu when
    // granted. Only SuperAdmin / Admin still get this fallback.
    if (!this.storageService.hasFullAccessRole()) return;

    const reportGroup = this.findMenuGroup(items, 'reports');
    const reportLink: MenuItem = {
      id: -1399,
      label: 'PartD2D Reports',
      link: '/parts-d2d-report',
      module: 'workshop',
      parentId: reportGroup?.id
    };

    if (reportGroup) {
      reportGroup.subItems = [...(reportGroup.subItems ?? []), reportLink];
      return;
    }

    items.push({
      id: -1398,
      label: 'Reports',
      icon: 'ri-bar-chart-2-line',
      isCollapsed: true,
      subItems: [reportLink]
    });
  }

  private ensureFFIRReportsMenu(items: MenuItem[]): void {
    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!this.storageService.hasFullAccessRole() && !['dealer', 'bgemployee'].includes(role)
      || this.hasRouteRecursive(items, '/ffir-report')) {
      return;
    }

    let reportGroup = this.findMenuGroup(items, 'reports');
    if (!reportGroup) {
      reportGroup = {
        id: -1403,
        label: 'Reports',
        icon: 'ri-bar-chart-2-line',
        module: 'workshop',
        isCollapsed: true,
        subItems: []
      };
      items.push(reportGroup);
    }

    reportGroup.subItems = [...(reportGroup.subItems ?? []), {
      id: -1404,
      label: 'FFIR Reports',
      link: '/ffir-report',
      module: reportGroup.module ?? 'workshop',
      parentId: reportGroup.id
    }];
  }

  private ensureItemLedgerMenu(items: MenuItem[]): void {
    if (this.hasRouteRecursive(items, '/item-ledger')) return;

    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!this.storageService.hasFullAccessRole() && !['dealer', 'bgemployee'].includes(role)) return;

    let stocksGroup = this.findMenuGroup(items, 'stocks');
    if (!stocksGroup) {
      stocksGroup = {
        id: -1500,
        label: 'Stocks',
        icon: 'ri-archive-line',
        module: 'workshop',
        isCollapsed: true,
        subItems: []
      };
      items.push(stocksGroup);
    }

    stocksGroup.subItems = [...(stocksGroup.subItems ?? []), {
      id: 9999,
      label: 'Item Ledger',
      link: '/item-ledger',
      module: 'workshop',
      parentId: stocksGroup.id
    }];
  }

  private ensureVehicleTransferReportMenu(items: MenuItem[]): void {
    if (this.hasRouteRecursive(items, '/vehicle-transfer-report')) return;

    const role = (this.storageService.getRole() || '').toLowerCase().replace(/[^a-z]/g, '');
    if (!this.storageService.hasFullAccessRole() && !['dealer', 'bgemployee'].includes(role)) return;

    let reportGroup = this.findMenuGroupByModule(items, 'reports', 'showroom');
    if (!reportGroup) {
      const unscopedReports = this.findMenuGroup(items, 'reports');
      if (unscopedReports && !unscopedReports.module) reportGroup = unscopedReports;
    }

    if (!reportGroup) {
      reportGroup = {
        id: -1510,
        label: 'Reports',
        icon: 'ri-bar-chart-2-line',
        module: 'showroom',
        isCollapsed: true,
        subItems: []
      };
      items.push(reportGroup);
    }

    reportGroup.subItems = [...(reportGroup.subItems ?? []), {
      id: -1511,
      label: 'Vehicle Transfer Report',
      link: '/vehicle-transfer-report',
      module: 'showroom',
      parentId: reportGroup.id
    }];
  }

  private findMenuGroup(items: MenuItem[], label: string): MenuItem | undefined {
    for (const item of items) {
      if ((item.label ?? '').toString().trim().toLowerCase() === label) return item;
      const nested = item.subItems ? this.findMenuGroup(item.subItems, label) : undefined;
      if (nested) return nested;
    }
    return undefined;
  }

  private findMenuGroupByModule(items: MenuItem[], label: string, module: string): MenuItem | undefined {
    const targetLabel = label.trim().toLowerCase();
    const targetModule = this.moduleKey(module);
    for (const item of items) {
      if ((item.label ?? '').toString().trim().toLowerCase() === targetLabel &&
        this.moduleKey(item.module) === targetModule) {
        return item;
      }
      const nested = item.subItems
        ? this.findMenuGroupByModule(item.subItems, label, module)
        : undefined;
      if (nested) return nested;
    }
    return undefined;
  }

  /** Distinct AutoDash-style icon per top-level menu (API sends one generic icon). */
  private static readonly MENU_ICONS: { [key: string]: string } = {
    'dashboard': 'ri-dashboard-3-line',   // ADDED — real "Dashboard" group now comes from MenuMaster
    'support': 'ri-customer-service-2-line',
    'master': 'ri-database-2-line',
    'process': 'ri-loop-right-line',
    'reports': 'ri-bar-chart-2-line',
    'services': 'ri-customer-service-2-line',
    'utility': 'ri-tools-line',
    'vehicles': 'ri-motorbike-line',
    'accounts': 'ri-wallet-3-line',
    'warranty claim': 'ri-shield-check-line',
    'stocks': 'ri-archive-line',
    'ebw process': 'ri-battery-2-charge-line',
    'bg warranty': 'ri-award-line',
    'access control': 'ri-shield-user-line',
    'role menu rights': 'ri-shield-user-line'
  };

  private iconFor(item: MenuItem): string | undefined {
    const key = (item.label ?? '').toString().trim().toLowerCase();
    if (key === 'vehicles') return SidebarComponent.MENU_ICONS[key];

    const generic = !item.icon || item.icon === 'ri-dashboard-2-line';
    if (!generic || item.isTitle) return item.icon;
    return SidebarComponent.MENU_ICONS[key] ?? 'ri-apps-2-line';
  }
  

  /** 'Work Shop', 'work_shop', 'WORKSHOP' -> 'workshop' */
  private moduleKey(value: any): string {
    return (value ?? '').toString().toLowerCase().replace(/[\s_-]/g, '');
  }

  // ADDED — recursively checks whether a real menu entry (at any depth) already
// provides this route, so the fallback below never duplicates the DB-driven
// "Dashboard > Overview" entry added via the MenuMaster SQL script.
private hasRouteRecursive(items: MenuItem[] | undefined, path: string): boolean {
  if (!items) return false;
  return items.some(m => m.link === path || this.hasRouteRecursive(m.subItems, path));
}

  private filterMenuByModule(module: string) {
    if (!this.menuItems) return;
    const selected = this.moduleKey(module);

    const isSuperAdmin = this.storageService.hasFullAccessRole();

    const filteredMenu = JSON.parse(JSON.stringify(this.menuItems)) // deep copy
      .map((menu: any) => {
        if (menu.subItems) {
          menu.subItems = menu.subItems.filter((sub: any) => {
            const subPath = (sub.link || '').split(/[?#]/, 1)[0].replace(/^\/+|\/+$/g, '').toLowerCase();
            return (isSuperAdmin || subPath !== 'api-tracking') &&
              (!sub.module || this.moduleKey(sub.module) === selected);
          });

        }
        return menu;
      })
      .filter((menu: any) => {
        if (menu.isTitle) {
          return true;
        }
        if (Array.isArray(menu.subItems)) {
          return menu.subItems.length > 0;
        }
        return !menu.module || this.moduleKey(menu.module) === selected;
      });

    filteredMenu.forEach((m: MenuItem) => (m.icon = this.iconFor(m)));
    const titleIndex = filteredMenu.findIndex((m: MenuItem) => m.isTitle);

    // FIXED — only inject the synthetic fallback Dashboard link if nothing in
    // the real menu tree (at any depth, e.g. "Dashboard > Overview" from the
    // DB) already provides route '/'. Prevents a duplicate Dashboard entry
    // once the MenuMaster rows above are in place.
    const hasDashboard = this.hasRouteRecursive(filteredMenu, '/');
    // 25.12.2026 employee logins get no default Dashboard link - only the pages given to them
    const isEmployeeLogin = this.menuService.isEmployeeLogin;
    if (!hasDashboard && !isEmployeeLogin) {
      filteredMenu.splice(titleIndex + 1, 0, { id: -1, label: 'Dashboard', icon: 'ri-dashboard-3-line', link: '/' } as MenuItem);
    }

    this.filteredMenuItems = filteredMenu;

    if (this.menuItems.length && !filteredMenu.some((m: any) => !m.isTitle)) {
      const modules = Array.from(new Set(
        this.menuItems.flatMap((m: any) => (m.subItems ?? []).map((s: any) => s.module ?? '(none)'))
      ));
      console.warn(`[Sidebar] No menu items for module "${module}". ` +
        `Items from /menu: ${this.menuItems.length}. Module values found: ${JSON.stringify(modules)}`,
        this.menuItems);
    }

    setTimeout(() => this.initActiveMenu());
  }

  async getMasterMenu(): Promise<any> {
    return new Promise((resolve, reject) => {
      this.loader.show();
      this.menuService.getMenu().subscribe({
        next: (menu: any) => {
          // API may return a plain array or a wrapped object ({ data: [...] })
          const raw = Array.isArray(menu) ? menu : (menu?.data ?? menu?.result ?? menu?.items ?? []);
          this.menuItems = this.normalizeMenu(raw);
          if ((this.storageService.getRole() || '').toLowerCase().trim() !== 'superadmin') {
            this.menuItems = this.removeRoleMenuRightsMenu(this.menuItems);
          }
          if (!this.storageService.canViewDcInfoApproval()) {
            this.menuItems = this.removeUnauthorizedDcInfoApprovalMenu(this.menuItems);
          }
          this.menuItems = this.removePartsPoApprovalMenu(this.menuItems);
          this.renameBgWarrantyGroup(this.menuItems);
          this.ensurePartsD2DReportMenu(this.menuItems);
          this.ensureFFIRReportsMenu(this.menuItems);
          this.ensureItemLedgerMenu(this.menuItems);
          this.ensureVehicleTransferReportMenu(this.menuItems);
          this.ensureSupportCategoryMasterMenu(this.menuItems);
          this.ensureRoleConfigurationMenu(this.menuItems);
          this.ensureDealerLedgerMenu(this.menuItems);
          this.ensureDcInfoApprovalMenu(this.menuItems);
          this.ensurePartsPoApprovalMenu(this.menuItems);
          this.menuService.setSidebarMenu(this.menuItems);
          // 25.12.2026 employees open on the first tab / page they have rights to
          this.menuService.applyLanding();
          this.pageTabs.setMenuLabels(
            this.menuLabelMap(this.menuItems),
            this.menuModuleMap(this.menuItems)
          );
          resolve(menu);
          this.loader.hide();
        }, error: (err) => {
          console.error('Error fetching menu:', err);
          reject(err);
          this.loader.hide();
        }
      });
    });
  }

  logout(): void {
    if (!confirm('Log out of BGauss DMS?')) return;
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  loadRoleWiseMenuRights() {
    // 25.12.2026 effective rights of the logged-in user (dealer, BG employee - incl. his own rights - or location login),
    // exactly what the API checks. The old role endpoint is used only by an API without GET menu-rights/my.
    this.menuAccess.refreshMenuRights().subscribe();
  }

}
