import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, DetachedRouteHandle, Route, UrlSegment } from '@angular/router';
import { provideRouter, RouteReuseStrategy, Router, RouterOutlet, Routes } from '@angular/router';
import { PageRouteReuseStrategy } from './page-route-reuse-strategy';

class TestPageComponent {}

@Component({
  standalone: true,
  imports: [RouterOutlet],
  selector: 'test-workspace',
  template: '<router-outlet></router-outlet>'
})
class TestWorkspaceComponent {}

@Component({
  standalone: true,
  imports: [FormsModule],
  selector: 'test-ebw-invoice',
  template: '<input [(ngModel)]="selectedScheme" name="scheme">'
})
class TestEbwInvoiceComponent {
  selectedScheme = '';
}

@Component({
  standalone: true,
  selector: 'test-free-service-claim',
  template: ''
})
class TestFreeServiceClaimComponent {}

@Component({
  standalone: true,
  imports: [RouterOutlet],
  selector: 'test-router-host',
  template: '<router-outlet></router-outlet>'
})
class TestRouterHostComponent {}

describe('PageRouteReuseStrategy', () => {
  const strategy = new PageRouteReuseStrategy();
  const pageRoute: Route = { path: 'ffir', component: TestPageComponent, data: [40] };

  function pageSnapshot(
    queryParams: Record<string, string | string[]>,
    path = 'ffir'
  ): ActivatedRouteSnapshot {
    return {
      outlet: 'primary',
      routeConfig: pageRoute,
      parent: { routeConfig: { data: { pageTabsWorkspace: true } } },
      pathFromRoot: [{ url: [new UrlSegment(path, {})] }],
      queryParams
    } as unknown as ActivatedRouteSnapshot;
  }

  beforeEach(() => strategy.clearStoredRoutes());

  it('uses sorted query parameters to keep records on the same route distinct', () => {
    const firstRecord = pageSnapshot({ id: '42' });
    const secondRecord = pageSnapshot({ id: '43' });

    expect(strategy.routeKey(firstRecord)).toBe('/ffir?id=42');
    expect(strategy.routeKey(secondRecord)).toBe('/ffir?id=43');
    expect(strategy.shouldReuseRoute(firstRecord, secondRecord)).toBeFalse();
  });

  it('reuses the same page when query parameters are equal regardless of key order', () => {
    const first = pageSnapshot({ id: '42', mode: 'edit' });
    const second = pageSnapshot({ mode: 'edit', id: '42' });

    expect(strategy.routeKey(first)).toBe(strategy.routeKey(second));
    expect(strategy.shouldReuseRoute(first, second)).toBeTrue();
  });

  it('keeps the component instance when only filter query parameters change', () => {
    const firstFilter = pageSnapshot({ page: '1', search: 'part' });
    const secondFilter = pageSnapshot({ page: '2', search: 'part' });

    expect(strategy.routeKey(firstFilter)).not.toBe(strategy.routeKey(secondFilter));
    expect(strategy.shouldReuseRoute(firstFilter, secondFilter)).toBeTrue();
  });

  it('keeps repeated query values distinct from comma-containing values', () => {
    const repeatedValues = pageSnapshot({ tag: ['a', 'b'] });
    const commaValue = pageSnapshot({ tag: 'a,b' });

    expect(strategy.routeKey(repeatedValues)).toBe('/ffir?tag=a&tag=b');
    expect(strategy.routeKey(repeatedValues)).not.toBe(strategy.routeKey(commaValue));
  });

  it('does not cache list routes so they reload when revisited', () => {
    const jobCardList = pageSnapshot({}, 'job-card');
    const jobCardForm = pageSnapshot({}, 'job-card-addForm/test');

    expect(strategy.shouldDetach(jobCardList)).toBeFalse();
    expect(strategy.shouldDetach(jobCardForm)).toBeTrue();
  });

  it('groups sibling routes under their shared menu id', () => {
    const listing = pageSnapshot({}, 'ffirlisting');
    const form = pageSnapshot({}, 'ffir');

    expect(strategy.tabKey(listing)).toBe('menu:40');
    expect(strategy.tabKey(form)).toBe('menu:40');
    expect(strategy.routeKey(listing)).not.toBe(strategy.routeKey(form));
  });

  it('uses the route identity when a page has no persisted menu id', () => {
    const routeWithoutMenuId: Route = {
      path: 'support/tickets',
      component: TestPageComponent,
      data: [0]
    };
    const snapshot = {
      ...pageSnapshot({}, 'support/tickets'),
      routeConfig: routeWithoutMenuId
    } as ActivatedRouteSnapshot;

    expect(strategy.menuId(snapshot)).toBeNull();
    expect(strategy.tabKey(snapshot)).toBe('route:/support/tickets');
  });

  it('reattaches the stored instance and destroys every cached module route on close', () => {
    const listing = pageSnapshot({}, 'ffirlisting');
    const form = pageSnapshot({}, 'ffir');
    const listingDestroy = jasmine.createSpy('destroy listing');
    const formDestroy = jasmine.createSpy('destroy form');
    const listingHandle = {
      componentRef: { destroy: listingDestroy }
    } as unknown as DetachedRouteHandle;
    const formHandle = {
      componentRef: { destroy: formDestroy }
    } as unknown as DetachedRouteHandle;

    strategy.store(listing, listingHandle);
    strategy.store(form, formHandle);

    expect(strategy.shouldAttach(listing)).toBeTrue();
    expect(strategy.retrieve(listing)).toBe(listingHandle);
    expect(listingDestroy).not.toHaveBeenCalled();

    expect(strategy.shouldAttach(listing)).toBeTrue();
    strategy.store(listing, null);
    expect(listingDestroy).not.toHaveBeenCalled();

    strategy.store(listing, listingHandle);
    strategy.discardStoredRoutesForModule(40);

    expect(listingDestroy).toHaveBeenCalledTimes(1);
    expect(formDestroy).toHaveBeenCalledTimes(1);
  });

  it('preserves EBW form selections when switching to another workspace page and back', async () => {
    const routes: Routes = [{
      path: '',
      component: TestWorkspaceComponent,
      data: { pageTabsWorkspace: true },
      children: [
        { path: 'ebw-invoice', loadComponent: () => Promise.resolve(TestEbwInvoiceComponent), data: [106] },
        { path: 'free-service-claim', loadComponent: () => Promise.resolve(TestFreeServiceClaimComponent), data: [66] }
      ]
    }];

    TestBed.configureTestingModule({
      imports: [TestRouterHostComponent],
      providers: [
        provideRouter(routes),
        PageRouteReuseStrategy,
        { provide: RouteReuseStrategy, useExisting: PageRouteReuseStrategy }
      ]
    });

    const fixture = TestBed.createComponent(TestRouterHostComponent);
    const router = TestBed.inject(Router);
    const reuseStrategy = TestBed.inject(PageRouteReuseStrategy);
    const shouldAttachSpy = spyOn(reuseStrategy, 'shouldAttach').and.callThrough();
    const retrieveSpy = spyOn(reuseStrategy, 'retrieve').and.callThrough();
    spyOn(reuseStrategy, 'store').and.callThrough();

    fixture.detectChanges();
    await router.navigateByUrl('/ebw-invoice');
    fixture.detectChanges();

    const initialRoute = router.routerState.snapshot.root.children[0].children[0];
    expect(router.routeReuseStrategy).toBe(reuseStrategy);
    expect(reuseStrategy.isPageRoute(initialRoute)).toBeTrue();

    const initialPage = fixture.debugElement.query(By.directive(TestEbwInvoiceComponent));
    const initialInstance = initialPage.componentInstance as TestEbwInvoiceComponent;
    initialInstance.selectedScheme = 'C12 MAX EBW FREE';

    await router.navigateByUrl('/free-service-claim');
    fixture.detectChanges();
    expect(reuseStrategy.shouldAttach(initialRoute)).toBeTrue();

    await router.navigateByUrl('/ebw-invoice');
    fixture.detectChanges();

    const returnedPage = fixture.debugElement.query(By.directive(TestEbwInvoiceComponent));
    const returnedInstance = returnedPage.componentInstance as TestEbwInvoiceComponent;

    expect(returnedInstance).toBe(initialInstance);
    expect(returnedInstance.selectedScheme).toBe('C12 MAX EBW FREE');

    fixture.destroy();
  });
});
