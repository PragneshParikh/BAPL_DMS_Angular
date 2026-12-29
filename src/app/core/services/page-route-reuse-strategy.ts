import { ComponentRef, Injectable } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  DetachedRouteHandle,
  RouteReuseStrategy
} from '@angular/router';

interface StoredRouteHandle extends DetachedRouteHandle {
  componentRef?: ComponentRef<unknown>;
}

interface StoredRoute {
  handle: DetachedRouteHandle;
  menuId: number | null;
}

@Injectable()
export class PageRouteReuseStrategy implements RouteReuseStrategy {
  private readonly storedRoutes = new Map<string, StoredRoute>();
  private readonly reattachingRoutes = new Set<string>();
  private routeAttachedDuringNavigation = false;

  shouldDetach(route: ActivatedRouteSnapshot): boolean {
    return this.isPageRoute(route) && !this.isListRoute(route);
  }

  store(route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
    const key = this.routeKey(route);
    if (!handle) {
      const previous = this.storedRoutes.get(key);
      const isReattaching = this.reattachingRoutes.delete(key);
      this.storedRoutes.delete(key);
      if (previous && !isReattaching) {
        this.destroyHandle(previous.handle);
      }
      return;
    }

    const previous = this.storedRoutes.get(key);
    if (previous && previous.handle !== handle) {
      this.destroyHandle(previous.handle);
    }
    this.storedRoutes.set(key, { handle, menuId: this.menuId(route) });
  }

  shouldAttach(route: ActivatedRouteSnapshot): boolean {
    return this.isPageRoute(route) && this.storedRoutes.has(this.routeKey(route));
  }

  retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle | null {
    if (!this.isPageRoute(route)) {
      return null;
    }

    const key = this.routeKey(route);
    const storedRoute = this.storedRoutes.get(key);
    if (storedRoute) {
      this.reattachingRoutes.add(key);
      this.routeAttachedDuringNavigation = true;
      return storedRoute.handle;
    }

    return null;
  }

  shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    if (this.isPageRoute(future) && this.isPageRoute(current)) {
      return future.routeConfig === current.routeConfig &&
        this.routePathKey(future) === this.routePathKey(current) &&
        this.recordQueryKey(future) === this.recordQueryKey(current);
    }

    return future.routeConfig === current.routeConfig;
  }

  isPageRoute(route: ActivatedRouteSnapshot): boolean {
    const routeConfig = route.routeConfig;
    return route.outlet === 'primary' &&
      route.parent?.routeConfig?.data?.['pageTabsWorkspace'] === true &&
      !!routeConfig &&
      !routeConfig.redirectTo &&
      (routeConfig.component !== undefined || routeConfig.loadComponent !== undefined);
  }

  routeKey(route: ActivatedRouteSnapshot): string {
    const path = this.routePathKey(route);
    const query = this.serializeQuery(Object.entries(route.queryParams));

    return `/${path}${query ? `?${query}` : ''}`;
  }

  private routePathKey(route: ActivatedRouteSnapshot): string {
    return route.pathFromRoot
      .flatMap(snapshot => snapshot.url.map(segment => segment.path))
      .join('/');
  }

  private recordQueryKey(route: ActivatedRouteSnapshot): string {
    const recordIdParams = Object.entries(route.queryParams)
      .filter(([key]) => key.toLowerCase() === 'id');
    return this.serializeQuery(recordIdParams);
  }

  private serializeQuery(entries: [string, unknown][]): string {
    return entries
      .filter(([, value]) => value !== null && value !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .flatMap(([key, value]) => (Array.isArray(value) ? value : [value])
        .map(item => `${encodeURIComponent(key)}=${encodeURIComponent(String(item))}`))
      .join('&');
  }

  menuId(route: ActivatedRouteSnapshot): number | null {
    const routeData = route.routeConfig?.data;
    const rawId = Array.isArray(routeData)
      ? routeData[0]
      : routeData?.['menuId'] ?? routeData?.['pageMenuId'];
    const id = Number(rawId);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  }

  private isListRoute(route: ActivatedRouteSnapshot): boolean {
    const routePath = this.routePathKey(route).toLowerCase();
    if (!routePath) return false;

    const routeConfigPath = String(route.routeConfig?.path ?? '').toLowerCase();
    if (routeConfigPath.includes(':')) return false;

    const segments = routePath.split('/').filter(Boolean);
    const lastSegment = segments[segments.length - 1] ?? '';
    if (!lastSegment) return false;

    if (segments.some(segment =>
      /(^|[-])(add|edit|view|details?|print|letter|form)([-]|$)/i.test(segment)) ||
      /^(add|edit|view|details?|print|letter)-/i.test(lastSegment) ||
      /(add|edit|view|details?|print|letter)$/i.test(lastSegment)) {
      return false;
    }

    return true;
  }

  tabKey(route: ActivatedRouteSnapshot): string {
    const menuId = this.menuId(route);
    return menuId === null ? `route:${this.routeKey(route)}` : `menu:${menuId}`;
  }

  beginNavigation(): void {
    this.routeAttachedDuringNavigation = false;
  }

  consumeReattachedRouteFlag(): boolean {
    const wasReattached = this.routeAttachedDuringNavigation;
    this.routeAttachedDuringNavigation = false;
    return wasReattached;
  }

  discardStoredRoute(key: string): void {
    const storedRoute = this.storedRoutes.get(key);
    this.storedRoutes.delete(key);
    if (storedRoute) {
      this.destroyHandle(storedRoute.handle);
    }
  }

  discardStoredRoutesForModule(menuId: number): void {
    for (const [key, storedRoute] of this.storedRoutes) {
      if (storedRoute.menuId === menuId) {
        this.storedRoutes.delete(key);
        this.destroyHandle(storedRoute.handle);
      }
    }
  }

  clearStoredRoutes(): void {
    for (const storedRoute of this.storedRoutes.values()) {
      this.destroyHandle(storedRoute.handle);
    }
    this.storedRoutes.clear();
    this.reattachingRoutes.clear();
    this.routeAttachedDuringNavigation = false;
  }

  private destroyHandle(handle: DetachedRouteHandle): void {
    const componentRef = (handle as StoredRouteHandle).componentRef;
    componentRef?.destroy();
  }
}
