import { CommonModule } from '@angular/common';
import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, Signal, effect, viewChild } from '@angular/core';
import { OpenPageTab, PageTabsService } from '../../core/services/page-tabs.service';

@Component({
    selector: 'app-footer',
    templateUrl: './footer.component.html',
    styleUrls: ['./footer.component.scss'],
    imports: [CommonModule],
    standalone: true
})
export class FooterComponent implements AfterViewInit, OnDestroy {

  readonly tabs: Signal<OpenPageTab[]>;
  readonly activeTabId: Signal<string | null>;
  private readonly tabsHost = viewChild<ElementRef<HTMLElement>>('tabsHost');
  private readonly tabsList = viewChild<ElementRef<HTMLElement>>('tabsList');
  private readonly moreButton = viewChild<ElementRef<HTMLButtonElement>>('moreButton');
  private resizeObserver?: ResizeObserver;
  private layoutFrame = 0;
  visibleTabCount = 0;
  moreMenuOpen = false;

  constructor(
    private readonly pageTabs: PageTabsService,
    private readonly changeDetector: ChangeDetectorRef
  ) {
    this.tabs = pageTabs.tabs;
    this.activeTabId = pageTabs.activeTabId;

    effect(() => {
      this.tabs();
      this.scheduleLayout();
    });
  }

  ngAfterViewInit(): void {
    const host = this.tabsHost()?.nativeElement;
    if (host && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleLayout());
      this.resizeObserver.observe(host);
    }
    this.scheduleLayout();
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    if (this.layoutFrame && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.layoutFrame);
    }
  }

  get overflowTabs(): OpenPageTab[] {
    return this.tabs().slice(this.visibleTabCount);
  }

  hasActiveOverflowTab(): boolean {
    const activeId = this.activeTabId();
    return !!activeId && this.overflowTabs.some(tab => tab.id === activeId);
  }

  toggleMoreMenu(): void {
    this.moreMenuOpen = !this.moreMenuOpen;
  }

  activateTab(tab: OpenPageTab): void {
    this.moreMenuOpen = false;
    this.pageTabs.activateTab(tab);
  }

  canCloseTab(tab: OpenPageTab): boolean {
    return this.tabs().length > 1 || tab.url !== '/';
  }

  closeTab(tab: OpenPageTab): void {
    this.pageTabs.closeTab(tab);
  }

  @HostListener('document:click', ['$event'])
  closeMoreMenuOnOutsideClick(event: MouseEvent): void {
    if (!this.moreMenuOpen) {
      return;
    }
    const host = this.tabsHost()?.nativeElement;
    if (host && !host.contains(event.target as Node)) {
      this.moreMenuOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  closeMoreMenuOnEscape(): void {
    this.moreMenuOpen = false;
  }

  trackById(_index: number, tab: OpenPageTab): string {
    return tab.id;
  }

  private scheduleLayout(): void {
    if (typeof requestAnimationFrame === 'undefined') {
      return;
    }
    if (this.layoutFrame) {
      cancelAnimationFrame(this.layoutFrame);
    }
    this.layoutFrame = requestAnimationFrame(() => {
      this.layoutFrame = 0;
      this.updateVisibleTabs();
    });
  }

  private updateVisibleTabs(): void {
    const host = this.tabsHost()?.nativeElement;
    const list = this.tabsList()?.nativeElement;
    const moreButton = this.moreButton()?.nativeElement;
    if (!host || !list || !moreButton) {
      return;
    }

    const tabs = this.tabs();
    if (!tabs.length) {
      this.visibleTabCount = 0;
      this.changeDetector.markForCheck();
      return;
    }

    const tabElements = Array.from(list.children) as HTMLElement[];
    const availableWidth = host.clientWidth;
    const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
    const moreWidth = moreButton.getBoundingClientRect().width;

    let totalWidth = 0;
    for (let i = 0; i < tabs.length; i++) {
      const tabWidth = tabElements[i]?.getBoundingClientRect().width ?? 0;
      totalWidth += tabWidth + (i > 0 ? gap : 0);
    }

    if (totalWidth <= availableWidth) {
      const changed = this.visibleTabCount !== tabs.length;
      this.visibleTabCount = tabs.length;
      this.moreMenuOpen = false;
      if (changed) {
        this.changeDetector.markForCheck();
        this.scheduleLayout();
      }
      return;
    }

    const hostGap = Number.parseFloat(getComputedStyle(host).columnGap) || 0;
    const tabsWidth = Math.max(0, availableWidth - moreWidth - hostGap);
    let usedWidth = 0;
    let fitCount = 0;
    for (let i = 0; i < tabs.length; i++) {
      const tabWidth = tabElements[i]?.getBoundingClientRect().width ?? 0;
      const nextWidth = tabWidth + (fitCount > 0 ? gap : 0);
      if (usedWidth + nextWidth > tabsWidth) {
        break;
      }
      usedWidth += nextWidth;
      fitCount++;
    }

    if (this.visibleTabCount !== fitCount) {
      this.visibleTabCount = fitCount;
      this.changeDetector.markForCheck();
      this.scheduleLayout();
    }
  }
}
