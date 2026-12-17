import { TestBed } from '@angular/core/testing';
import { provideRouter, RouteReuseStrategy, Router } from '@angular/router';
import { MenuService } from './menu-service';
import { PageRouteReuseStrategy } from './page-route-reuse-strategy';
import { OpenPageTab, PageTabsService } from './page-tabs.service';

describe('PageTabsService', () => {
  let router: Router;
  let menuService: jasmine.SpyObj<MenuService>;

  beforeEach(() => {
    menuService = jasmine.createSpyObj<MenuService>('MenuService', ['filterMenu']);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        PageRouteReuseStrategy,
        { provide: RouteReuseStrategy, useExisting: PageRouteReuseStrategy },
        { provide: MenuService, useValue: menuService }
      ]
    });

    router = TestBed.inject(Router);
  });

  it('switches the sidebar module to match the selected footer tab', () => {
    const pageTabs = TestBed.inject(PageTabsService);
    const tab: OpenPageTab = {
      id: 'menu:42',
      title: 'Workshop report',
      url: '/workshop-report',
      menuId: 42,
      routeKey: '/workshop-report',
      dirty: false
    };
    spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
    pageTabs.setMenuLabels(new Map(), new Map([[42, 'Workshop']]));

    pageTabs.activateTab(tab);

    expect(menuService.filterMenu).toHaveBeenCalledOnceWith('Workshop');
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/workshop-report',
      { state: { pageTabSwitch: true } }
    );
  });

  it('switches to the Support module when activating a support page tab', () => {
    const pageTabs = TestBed.inject(PageTabsService);
    const tab: OpenPageTab = {
      id: 'route:/support/tickets',
      title: 'Tickets',
      url: '/support/tickets',
      menuId: null,
      routeKey: '/support/tickets',
      dirty: false
    };
    spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));

    pageTabs.activateTab(tab);

    expect(menuService.filterMenu).toHaveBeenCalledOnceWith('Support');
  });
});
