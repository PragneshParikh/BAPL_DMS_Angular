import { CommonModule } from '@angular/common';
import { Component, Signal } from '@angular/core';
import { OpenPageTab, PageTabsService } from '../../core/services/page-tabs.service';

@Component({
    selector: 'app-footer',
    templateUrl: './footer.component.html',
    styleUrls: ['./footer.component.scss'],
    imports: [CommonModule],
    standalone: true
})
export class FooterComponent {

  readonly tabs: Signal<OpenPageTab[]>;
  readonly activeTabId: Signal<string | null>;

  constructor(private readonly pageTabs: PageTabsService) {
    this.tabs = pageTabs.tabs;
    this.activeTabId = pageTabs.activeTabId;
  }

  activateTab(tab: OpenPageTab): void {
    this.pageTabs.activateTab(tab);
  }

  canCloseTab(tab: OpenPageTab): boolean {
    return this.tabs().length > 1 || tab.url !== '/';
  }

  closeTab(tab: OpenPageTab): void {
    this.pageTabs.closeTab(tab);
  }

  trackById(_index: number, tab: OpenPageTab): string {
    return tab.id;
  }
}
