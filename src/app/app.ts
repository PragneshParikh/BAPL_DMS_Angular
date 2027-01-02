import { Component, HostListener, OnInit, signal } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { AuthenticationService } from './core/services/auth.service';
import { ToastsContainer } from './shared/toaster/toasts-container.component';
import { CommonModule } from '@angular/common';
import { Loader } from './components/loader/loader';
import { LoaderService } from './core/services/loader';
import { TimeoutService } from './core/services/timeout';
import { StorageService } from './core/services/storage';
import { ActionPermissionService } from './core/services/action-permission.service';
import { PageTabsService } from './core/services/page-tabs.service';
import { MaintenanceService } from './core/services/maintenance.service';
import { MaintenanceOverlay } from './shared/maintenance-overlay/maintenance-overlay';
import { PrefixPageService } from './core/services/prefix-page.service';
import { ApplicationListEnhancementsService } from './core/services/application-list-enhancements.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastsContainer, CommonModule, Loader, MaintenanceOverlay],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  isLoggedIn = false;
  protected readonly title = signal('BAPL_DMS_Angular');

  constructor(
    private authService: AuthenticationService,
    private loader: LoaderService,
    private router: Router,
    private timeoutService: TimeoutService,
    private storageService: StorageService,
    private actionPermissions: ActionPermissionService,
    private pageTabs: PageTabsService,
    private maintenance: MaintenanceService,
    private prefixPage: PrefixPageService,
    private listEnhancements: ApplicationListEnhancementsService
  ) { }

  ngOnInit(): void {

    this.router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        if (!this.pageTabs.isPageTabNavigation()) {
          this.loader.show();
        }
      }

      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.loader.hide();
      }
    });

    this.timeoutService.startWatching(() => this.authService.logout());

    // 27.11.2026 - Role Menu Rights: hide Add / Edit / Delete / Print actions the page's rights do not allow
    this.actionPermissions.start();

    // 21.12.2026 "Site under maintenance" notice while the site or the API is being deployed
    this.maintenance.start();

    // Dealer / dealer-employee page-specific prefix validation.
    this.prefixPage.start();

    this.listEnhancements.start();

    // this.authService.initAuth();

  }

  // @HostListener('window:beforeunload')
  // handleUnload() {
  //   this.storageService.clear();
  // }

}
