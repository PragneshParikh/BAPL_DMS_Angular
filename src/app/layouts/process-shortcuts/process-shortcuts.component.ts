import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, HostListener, NgZone, OnDestroy, OnInit } from '@angular/core';
import { Route, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { MenuService } from '../../core/services/menu-service';
import { PageTabsService } from '../../core/services/page-tabs.service';
import { MenuItem } from '../sidebar/menu.model';

interface ProcessShortcut {
  key: string;
  label: string;
  link: string;
  listLink: string | null;
  module: string | null;
}

@Component({
  selector: 'app-process-shortcuts',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './process-shortcuts.component.html',
  styleUrl: './process-shortcuts.component.scss'
})
export class ProcessShortcutsComponent implements OnInit, AfterViewInit, OnDestroy {
  processShortcuts: ProcessShortcut[] = [];
  visibleShortcuts: ProcessShortcut[] = [];
  overflowShortcuts: ProcessShortcut[] = [];
  moreMenuOpen = false;

  private activeModule = '';
  private readonly initialVisibleCount = 8;
  private menuItems: MenuItem[] = [];
  private moduleSubscription?: Subscription;
  private menuSubscription?: Subscription;
  private resizeObserver?: ResizeObserver;
  private layoutFrame?: number;

  constructor(
    private readonly elementRef: ElementRef<HTMLElement>,
    private readonly menuService: MenuService,
    private readonly router: Router,
    private readonly pageTabs: PageTabsService,
    private readonly zone: NgZone
  ) { }

  ngOnInit(): void {
    this.moduleSubscription = this.menuService.activeModule$.subscribe(module => {
      this.activeModule = module;
      this.updateShortcuts();
    });
    this.menuSubscription = this.menuService.sidebarMenu$.subscribe(items => {
      this.menuItems = items;
      this.updateShortcuts();
    });
  }

  ngAfterViewInit(): void {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.zone.run(() => this.scheduleShortcutLayout());
      });
      this.resizeObserver.observe(this.elementRef.nativeElement);
    }
    this.scheduleShortcutLayout();
  }

  ngOnDestroy(): void {
    this.moduleSubscription?.unsubscribe();
    this.menuSubscription?.unsubscribe();
    this.resizeObserver?.disconnect();
    if (this.layoutFrame !== undefined) cancelAnimationFrame(this.layoutFrame);
  }

  @HostListener('document:click', ['$event'])
  closeMoreOnOutsideClick(event: MouseEvent): void {
    if (!event.composedPath().includes(this.elementRef.nativeElement)) {
      this.moreMenuOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  closeMoreOnEscape(): void {
    this.moreMenuOpen = false;
  }

  private updateShortcuts(): void {
    const selectedModule = this.moduleKey(this.activeModule);
    if (selectedModule !== 'showroom' && selectedModule !== 'workshop') {
      this.setShortcuts([]);
      return;
    }

    const processGroups: { item: any; module: string | null }[] = [];
    const findGroups = (items: any[], inheritedModule: string | null = null): void => {
      for (const item of items ?? []) {
        const label = this.menuLabel(item);
        const module = item.module ?? item.moduleName ?? item.Module ?? inheritedModule ?? null;
        const children = this.menuChildren(item);
        if (this.moduleKey(label) === 'process' && children.length) {
          processGroups.push({ item, module });
        } else if (children.length) {
          findGroups(children, module);
        }
      }
    };
    findGroups(this.menuItems);

    const shortcuts: ProcessShortcut[] = [];
    const seen = new Set<string>();
    for (const group of processGroups) {
      this.addPageShortcuts(this.menuChildren(group.item), group.module, selectedModule, shortcuts, seen);
    }

    this.setShortcuts(shortcuts);
  }

  private setShortcuts(shortcuts: ProcessShortcut[]): void {
    this.processShortcuts = shortcuts;
    this.setVisibleCount(Math.min(shortcuts.length, this.initialVisibleCount));
    this.moreMenuOpen = false;
    this.scheduleShortcutLayout();
  }

  private setVisibleCount(count: number): void {
    this.visibleShortcuts = this.processShortcuts.slice(0, count);
    this.overflowShortcuts = this.processShortcuts.slice(count);
  }

  private scheduleShortcutLayout(): void {
    if (this.layoutFrame !== undefined) cancelAnimationFrame(this.layoutFrame);
    this.layoutFrame = requestAnimationFrame(() => {
      this.layoutFrame = undefined;
      this.fitShortcutsToRow();
    });
  }

  private fitShortcutsToRow(): void {
    if (!this.processShortcuts.length) return;

    const host = this.elementRef.nativeElement;
    const row = host.querySelector<HTMLElement>('.process-shortcuts');
    const list = host.querySelector<HTMLElement>('.process-shortcuts-list');
    const items = Array.from(host.querySelectorAll<HTMLElement>('.process-shortcuts-item'));
    const moreButton = host.querySelector<HTMLElement>('.process-shortcuts-more-button');
    if (!row || !list || items.length !== this.processShortcuts.length || !moreButton) return;

    const rowStyle = getComputedStyle(row);
    const availableWidth = row.clientWidth -
      parseFloat(rowStyle.paddingLeft) - parseFloat(rowStyle.paddingRight);
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
    const rowGap = parseFloat(rowStyle.columnGap) || 0;
    const widths = items.map(item => item.getBoundingClientRect().width);
    const totalWidth = widths.reduce((total, width) => total + width, 0) +
      gap * Math.max(0, widths.length - 1);
    let visibleCount = widths.length;

    if (totalWidth > availableWidth) {
      const availableForItems = availableWidth - moreButton.getBoundingClientRect().width - rowGap;
      let usedWidth = 0;
      visibleCount = 0;
      for (const width of widths) {
        const nextWidth = usedWidth + width + (visibleCount ? gap : 0);
        if (nextWidth > availableForItems) break;
        usedWidth = nextWidth;
        visibleCount++;
      }
    }

    if (visibleCount !== this.visibleShortcuts.length) {
      this.setVisibleCount(visibleCount);
      this.scheduleShortcutLayout();
    }
  }

  private addPageShortcuts(
    items: any[],
    inheritedModule: string | null,
    selectedModule: string,
    shortcuts: ProcessShortcut[],
    seen: Set<string>
  ): void {
    for (const item of items ?? []) {
      const module = item.module ?? item.moduleName ?? item.Module ?? inheritedModule ?? null;
      const children = this.menuChildren(item);
      const label = this.menuLabel(item);
      const link = this.menuLink(item);
      if (link && !item.isTitle && this.moduleMatches(module, selectedModule)) {
        const normalizedLink = this.normalizeMenuLink(link);
        const key = `${normalizedLink}|${label}`.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          shortcuts.push({
            key,
            label,
            link: normalizedLink,
            listLink: this.findListRoute(item, normalizedLink),
            module
          });
        }
      }

      if (children.length) {
        this.addPageShortcuts(children, module, selectedModule, shortcuts, seen);
      }
    }
  }

  private findListRoute(menuItem: any, currentLink: string): string | null {
    const menuId = Number(menuItem?.id ?? menuItem?.menuId ?? menuItem?.Id);
    if (!Number.isSafeInteger(menuId) || menuId < 1) return null;

    const listRoutes: string[] = [];
    const collect = (routes: Route[], parentPath = ''): void => {
      for (const route of routes) {
        const path = route.path ?? '';
        const fullPath = `/${[parentPath, path].filter(Boolean).join('/')}`.replace(/\/+/g, '/');
        const routeData = route.data;
        const routeMenuId = Number(Array.isArray(routeData)
          ? routeData[0]
          : (routeData as any)?.menuId ?? (routeData as any)?.pageMenuId);
        const hasComponent = route.component !== undefined || route.loadComponent !== undefined;
        const isListRoute = /(?:list|listing)(?:$|\/)/i.test(fullPath);

        if (routeMenuId === menuId && hasComponent && !route.redirectTo &&
            !path.includes(':') && isListRoute && fullPath !== currentLink) {
          listRoutes.push(fullPath);
        }

        if (route.children?.length) collect(route.children, fullPath.replace(/^\/+/, ''));
      }
    };
    collect(this.router.config);

    return listRoutes.sort((left, right) => left.length - right.length)[0] ?? null;
  }

  private menuChildren(item: any): any[] {
    const children = item?.subItems ?? item?.subMenus ?? item?.subMenu ?? item?.children ?? item?.SubItems;
    return Array.isArray(children) ? children : [];
  }

  private menuLabel(item: any): string {
    return (item?.label ?? item?.menuName ?? item?.name ?? item?.title ?? '').toString().trim();
  }

  private menuLink(item: any): string | null {
    const link = item?.link ?? item?.url ?? item?.route ?? item?.path ?? item?.pathName ?? item?.Link;
    return typeof link === 'string' && link.trim() ? link.trim() : null;
  }

  private moduleKey(value: string | null | undefined): string {
    return (value ?? '').toLowerCase().replace(/[\s_-]/g, '');
  }

  private moduleMatches(module: string | null, selectedModule: string): boolean {
    return !module || this.moduleKey(module) === selectedModule;
  }

  private normalizeMenuLink(link: string): string {
    return link.startsWith('/') ? link : `/${link}`;
  }

  isActiveLink(link: string): boolean {
    const activeTabId = this.pageTabs.activeTabId();
    const activeUrl = this.pageTabs.tabs().find(tab => tab.id === activeTabId)?.url ?? this.router.url;
    return this.normalizeRoute(activeUrl) === this.normalizeRoute(link);
  }

  hasActiveOverflowShortcut(): boolean {
    return this.overflowShortcuts.some(shortcut =>
      this.isActiveLink(shortcut.link) || (!!shortcut.listLink && this.isActiveLink(shortcut.listLink))
    );
  }

  toggleMoreMenu(): void {
    this.moreMenuOpen = !this.moreMenuOpen;
  }

  private normalizeRoute(url: string): string {
    const route = url.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return route.toLowerCase();
  }

  private navigate(link: string, label: string, module: string | null): void {
    this.moreMenuOpen = false;
    if (module) this.menuService.filterMenu(module);
    void this.router.navigateByUrl(link).catch(error => {
      console.error(`Unable to open process shortcut "${label}".`, error);
    });
  }

  openShortcut(shortcut: ProcessShortcut): void {
    this.navigate(shortcut.link, shortcut.label, shortcut.module);
  }

  openListShortcut(shortcut: ProcessShortcut): void {
    if (shortcut.listLink) {
      this.navigate(shortcut.listLink, `${shortcut.label} List`, shortcut.module);
    }
  }
}
