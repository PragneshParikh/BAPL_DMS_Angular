import { DOCUMENT } from '@angular/common';
import { DestroyRef, Inject, Injectable, signal } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { PageRouteReuseStrategy } from './page-route-reuse-strategy';
import { MenuService } from './menu-service';

export interface OpenPageTab {
  id: string;
  title: string;
  url: string;
  menuId: number | null;
  routeKey: string;
  dirty: boolean;
}

@Injectable({ providedIn: 'root' })
export class PageTabsService {
  private readonly tabsState = signal<OpenPageTab[]>([]);
  private readonly activeTabIdState = signal<string | null>(null);
  private pageTabNavigationCount = 0;
  private readonly menuLabels = new Map<number, string>();
  private readonly menuModules = new Map<number, string>();
  private cachedRouteReattached = false;

  readonly tabs = this.tabsState.asReadonly();
  readonly activeTabId = this.activeTabIdState.asReadonly();

  isPageTabNavigation(): boolean {
    return this.pageTabNavigationCount > 0;
  }

  isCachedRouteReattachment(): boolean {
    return this.cachedRouteReattached;
  }

  constructor(
    private readonly router: Router,
    private readonly reuseStrategy: PageRouteReuseStrategy,
    private readonly menuService: MenuService,
    @Inject(DOCUMENT) private readonly document: Document,
    destroyRef: DestroyRef
  ) {
    this.router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        this.reuseStrategy.beginNavigation();
        this.cachedRouteReattached = false;
      } else if (event instanceof NavigationEnd) {
        this.cachedRouteReattached = this.reuseStrategy.consumeReattachedRouteFlag();
        this.trackNavigation(event.urlAfterRedirects);
      }
    });

    const markDirty = (event: Event): void => {
      const ElementConstructor = this.document.defaultView?.Element;
      const target = event.target;
      if (!ElementConstructor || !(target instanceof ElementConstructor)) {
        return;
      }

      if (!target.matches('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      if (!target.closest('.main-content .page-content, .modal')) {
        return;
      }

      const activeId = this.activeTabId();
      if (activeId) {
        this.updateTabDirty(activeId, true);
      }
    };

    this.document.addEventListener('input', markDirty, true);
    this.document.addEventListener('change', markDirty, true);
    destroyRef.onDestroy(() => {
      this.document.removeEventListener('input', markDirty, true);
      this.document.removeEventListener('change', markDirty, true);
    });
  }

  setMenuLabels(
    labels: ReadonlyMap<number, string>,
    modules: ReadonlyMap<number, string> = new Map()
  ): void {
    this.menuLabels.clear();
    for (const [menuId, label] of labels) {
      this.menuLabels.set(menuId, label);
    }

    this.menuModules.clear();
    for (const [menuId, module] of modules) {
      this.menuModules.set(menuId, module);
    }

    this.tabsState.update(tabs => tabs.map(tab => {
      const title = tab.menuId === null ? undefined : this.menuLabels.get(tab.menuId);
      return title ? { ...tab, title } : tab;
    }));
  }

  markTabClean(tabId: string | null = this.activeTabId()): void {
    if (tabId) {
      this.updateTabDirty(tabId, false);
    }
  }

  activateTab(tab: OpenPageTab): void {
    if (tab.id === this.activeTabId()) {
      return;
    }

    const module = tab.menuId === null
      ? this.moduleForUrl(tab.url)
      : this.menuModules.get(tab.menuId);
    if (module) {
      this.menuService.filterMenu(module);
    }

    void this.navigateToTab(tab.url).catch(error => {
      console.error('Could not open the selected page tab.', error);
    });
  }

  closeTab(tab: OpenPageTab): void {
    const currentTabs = this.tabsState();
    const index = currentTabs.findIndex(openTab => openTab.id === tab.id);
    if (index < 0) {
      return;
    }

    if (tab.id !== this.activeTabId()) {
      this.removeTab(tab.id);
      return;
    }

    const remainingTabs = currentTabs.filter(openTab => openTab.id !== tab.id);
    const nextTab = remainingTabs[Math.min(index, remainingTabs.length - 1)];

    if (!nextTab && tab.url === '/') {
      return;
    }

    void this.navigateToTab(nextTab?.url ?? '/').then(navigated => {
      if (navigated) {
        this.removeTab(tab.id);
      }
    }).catch(error => {
      console.error('Could not close the active page tab.', error);
    });
  }

  private navigateToTab(url: string): Promise<boolean> {
    this.pageTabNavigationCount++;
    return this.router.navigateByUrl(url, { state: { pageTabSwitch: true } })
      .finally(() => this.pageTabNavigationCount--);
  }

  private trackNavigation(url: string): void {
    const pageRoute = this.findPageRoute(this.router.routerState.snapshot.root);
    if (!pageRoute) {
      this.reuseStrategy.clearStoredRoutes();
      this.tabsState.set([]);
      this.activeTabIdState.set(null);
      return;
    }

    const module = this.moduleForUrl(url);
    if (module) {
      this.menuService.filterMenu(module);
    }

    const routeKey = this.reuseStrategy.routeKey(pageRoute);
    const menuId = this.reuseStrategy.menuId(pageRoute);
    const id = this.reuseStrategy.tabKey(pageRoute);
    const existingTab = this.tabsState().find(openTab => openTab.id === id);
    const tab: OpenPageTab = {
      id,
      url,
      title: (menuId === null ? undefined : this.menuLabels.get(menuId)) ??
        existingTab?.title ??
        this.resolveTitle(pageRoute, url),
      menuId,
      routeKey,
      dirty: existingTab?.dirty ?? false
    };

    this.activeTabIdState.set(id);
    this.tabsState.update(tabs => {
      const existingIndex = tabs.findIndex(openTab => openTab.id === id);
      if (existingIndex < 0) {
        return [...tabs, tab];
      }

      const updatedTabs = [...tabs];
      updatedTabs[existingIndex] = tab;
      return updatedTabs;
    });

    setTimeout(() => {
      if (this.activeTabId() !== id) {
        return;
      }

      const title = (menuId === null ? undefined : this.menuLabels.get(menuId)) ??
        this.tabsState().find(openTab => openTab.id === id)?.title ??
        this.resolveTitle(pageRoute, url);
      this.tabsState.update(tabs =>
        tabs.map(openTab => openTab.id === id ? { ...openTab, title } : openTab)
      );
    });
  }

  private findPageRoute(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot | null {
    if (this.reuseStrategy.isPageRoute(route)) {
      return route;
    }

    for (const child of route.children) {
      const pageRoute = this.findPageRoute(child);
      if (pageRoute) {
        return pageRoute;
      }
    }

    return null;
  }

  private resolveTitle(route: ActivatedRouteSnapshot, url: string): string {
    const menuTitle = this.menuTitleForUrl(url);
    if (menuTitle) {
      return menuTitle;
    }

    const configuredTitle = route.title ?? route.data['pageTitle'];
    if (typeof configuredTitle === 'string' && configuredTitle.trim()) {
      return configuredTitle.trim();
    }

    const heading = this.document
      .querySelector('.main-content .page-title-box h4')
      ?.textContent
      ?.trim();
    return heading || this.titleFromRoute(route, url);
  }

  private menuTitleForUrl(url: string): string | null {
    const currentPath = this.normalizePath(url);
    const menuLinks = Array.from(
      this.document.querySelectorAll<HTMLAnchorElement>('.navbar-menu a[href]')
    );

    const match = menuLinks
      .map(link => ({
        path: this.normalizePath(link.pathname),
        title: link.textContent?.trim().replace(/\s+/g, ' ') ?? ''
      }))
      .filter(link => link.title &&
        (currentPath === link.path ||
          currentPath.startsWith(`${link.path}/`) ||
          link.path.endsWith(currentPath)))
      .sort((left, right) => right.path.length - left.path.length)[0];

    return match?.title || null;
  }

  private normalizePath(value: string): string {
    const path = value.split(/[?#]/, 1)[0].replace(/\/+$/, '');
    return path || '/';
  }

  private moduleForUrl(url: string): string | undefined {
    const path = this.normalizePath(url).toLowerCase();
    return path === '/support' || path.startsWith('/support/')
      ? 'Support'
      : undefined;
  }

  private titleFromRoute(route: ActivatedRouteSnapshot, url: string): string {
    const routePath = route.routeConfig?.path || url.split(/[?#]/, 1)[0].replace(/^\/+/, '');
    const words = routePath
      .split('/')
      .filter(segment => segment && !segment.startsWith(':'))
      .join(' ')
      .replace(/[-_]+/g, ' ')
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .trim();

    if (!words) {
      return 'Dashboard';
    }

    return words
      .split(/\s+/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  private removeTab(id: string): void {
    const tab = this.tabsState().find(openTab => openTab.id === id);
    if (tab) {
      if (tab.menuId !== null) {
        this.reuseStrategy.discardStoredRoutesForModule(tab.menuId);
      } else {
        this.reuseStrategy.discardStoredRoute(tab.routeKey);
      }
    }
    this.tabsState.update(tabs => tabs.filter(tab => tab.id !== id));
    if (this.activeTabId() === id) {
      this.activeTabIdState.set(null);
    }
  }

  private updateTabDirty(tabId: string, dirty: boolean): void {
    this.tabsState.update(tabs => {
      const tab = tabs.find(openTab => openTab.id === tabId);
      if (!tab || tab.dirty === dirty) {
        return tabs;
      }

      return tabs.map(openTab => openTab.id === tabId ? { ...openTab, dirty } : openTab);
    });
  }
}
