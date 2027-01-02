import { Injectable, OnDestroy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApplicationListEnhancementsService implements OnDestroy {
  private observer?: MutationObserver;
  private routerSubscription?: Subscription;
  private applying = false;

  constructor(private router: Router) {}

  start(): void {
    this.apply();
    this.routerSubscription = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => setTimeout(() => this.apply(), 100));

    this.observer = new MutationObserver(() => this.apply());
    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.routerSubscription?.unsubscribe();
  }

  private apply(): void {
    if (this.applying) return;
    this.applying = true;
    try {
      this.applyDefaultDateRange();
      this.addSearchButtons();
    } finally {
      this.applying = false;
    }
  }

  private applyDefaultDateRange(): void {
    const now = new Date();
    const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    document.querySelectorAll<HTMLInputElement>('input[type="date"], input[type="datetime-local"]').forEach(input => {
      const key = `${input.id} ${input.name} ${input.getAttribute('placeholder') ?? ''}`.toLowerCase();
      if (!this.isListDateFilter(key)) return;

      const value = key.includes('from') || key.includes('start') || key.includes('datefrom') || key.includes('date_from')
        ? firstDay
        : today;
      if (input.value === value) return;

      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  private isListDateFilter(key: string): boolean {
    return (
      key.includes('from') ||
      key.includes('to') ||
      key.includes('start') ||
      key.includes('end')
    ) && (
      key.includes('date') ||
      key.includes('from') ||
      key.includes('to')
    );
  }

  private addSearchButtons(): void {
    const path = window.location.pathname.toLowerCase();
    const skipSearchInjection = [
      '/repair-bill',
      '/material-transfer/add',
      '/bgemployee-master/add',
      '/bgemployee-master/edit',
      '/warranty-job-card-claim',
      '/warranty-invoice',
      '/warranty-dispatch'
    ].some(route => path === route || path.startsWith(`${route}/`));
    if (skipSearchInjection) {
      document.querySelectorAll<HTMLButtonElement>('button[data-app-search]').forEach(button => button.remove());
      return;
    }

    document.querySelectorAll<HTMLInputElement>('input[type="date"]').forEach(input => {
      const card = input.closest('.card') ?? input.closest('form')?.closest('.card');
      if (!card) return;

      const table = card.querySelector('table');
      if (!table || table.dataset['searchEnhancement'] === 'true') return;

      const existingSearch = Array.from(card.querySelectorAll<HTMLButtonElement>('button')).some(button => {
        const text = `${button.textContent ?? ''} ${button.getAttribute('title') ?? ''}`.toLowerCase();
        return text.includes('search') || !!button.querySelector('[class*="search"]');
      });
      if (existingSearch) {
        table.dataset['searchEnhancement'] = 'true';
        return;
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-primary btn-sm';
      button.dataset['appSearch'] = 'true';
      button.textContent = 'Search';
      button.addEventListener('click', () => {
        const form = input.closest('form');
        if (form) {
          form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
        } else {
          input.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter',
            code: 'Enter',
            bubbles: true
          }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });

      const toolbar = input.closest('.card-header') ?? input.closest('.row') ?? input.parentElement;
      toolbar?.appendChild(button);
      table.dataset['searchEnhancement'] = 'true';
    });
  }

}
