//src\app\shared\search-select\search-select.ts
// 26.11.2026 - small searchable dropdown (Dealer / City / State filters).
// Usage: <app-search-select [options]="opts" [(value)]="x" allLabel="All Dealers" (valueChange)="reload()"></app-search-select>
// Type in the box to search the label and the sub text (e.g. dealer name + dealer code).
import { Component, ElementRef, EventEmitter, forwardRef, Input, Output, ViewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdown, NgbDropdownModule } from '@ng-bootstrap/ng-bootstrap';

export interface SearchSelectOption {
  value: string;
  label: string;
  /** shown small next to the label and searched too, e.g. the dealer code */
  sub?: string | null;
}

@Component({
  selector: 'app-search-select',
  standalone: true,
  imports: [CommonModule, FormsModule, NgbDropdownModule],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SearchSelect),
    multi: true
  }],
  templateUrl: './search-select.html',
  styleUrl: './search-select.scss'
})
export class SearchSelect implements ControlValueAccessor {
  @Input() options: readonly unknown[] = [];
  @Input() value: string | null = null;
  @Output() valueChange = new EventEmitter<string | null>();
  /** first row, value = null */
  @Input() allLabel = 'All';
  @Input() allowAll = true;
  @Input() placeholder = 'Type to search...';
  @Input()
  set disabled(value: boolean) {
    this.isDisabled = value;
  }
  /** list is cut to this many rows while nothing is typed (keeps the popup fast) */
  @Input() maxRows = 300;

  @ViewChild('dd') dd!: NgbDropdown;
  @ViewChild('searchBox') searchBox?: ElementRef<HTMLInputElement>;

  search = '';
  active = -1;
  private normalizedOptionsCache: SearchSelectOption[] | null = null;
  private normalizedOptionsSource: readonly unknown[] | null = null;
  private isDisabled = false;
  private onChange: (value: string | null) => void = () => {};
  private onTouched: () => void = () => {};

  get selectedText(): string {
    if (!this.value) return this.allLabel;
    const o = this.normalizedOptions.find(x => x.value === this.value);
    return o ? (o.sub ? `${o.label} (${o.sub})` : o.label) : this.value;
  }

  get filtered(): SearchSelectOption[] {
    const q = this.search.trim().toLowerCase();
    if (!q) return this.normalizedOptions.slice(0, this.maxRows);
    return this.normalizedOptions
      .filter(o => `${o.label} ${o.sub || ''}`.toLowerCase().includes(q))
      .slice(0, this.maxRows);
  }

  get hiddenCount(): number {
    return this.search.trim() ? 0 : Math.max(0, this.normalizedOptions.length - this.maxRows);
  }

  private get normalizedOptions(): SearchSelectOption[] {
    if (this.normalizedOptionsSource === this.options && this.normalizedOptionsCache) {
      return this.normalizedOptionsCache;
    }
    this.normalizedOptionsSource = this.options;
    this.normalizedOptionsCache = this.options.flatMap(option => {
      if (typeof option === 'string' || typeof option === 'number') {
        const value = String(option);
        return [{ value, label: value }];
      }
      if (!option || typeof option !== 'object') return [];

      const row = option as Record<string, unknown>;
      const read = (...keys: string[]): string | null => {
        for (const key of keys) {
          const value = row[key];
          if (typeof value === 'string' || typeof value === 'number') {
            const text = String(value).trim();
            if (text) return text;
          }
        }
        return null;
      };
      const value = read('value', 'dealerCode', 'dealercode', 'DealerCode', 'dmsDealerCode', 'id', 'Id');
      const label = read(
        'label', 'dealerName', 'DealerName', 'compname', 'Compname', 'compName', 'CompName',
        'companyName', 'CompanyName', 'name', 'Name'
      );
      if (!value || !label) return [];
      const sub = read('sub') || read('dealerCode', 'dealercode', 'DealerCode', 'dmsDealerCode');
      return [{ value, label, sub }];
    });
    return this.normalizedOptionsCache;
  }

  onOpen(open: boolean): void {
    if (!open) return;
    this.search = '';
    this.active = -1;
    setTimeout(() => this.searchBox?.nativeElement.focus(), 0);
  }

  pick(v: string | null): void {
    if (this.disabled) return;
    if (v !== this.value) {
      this.value = v;
      this.valueChange.emit(v);
      this.onChange(v);
    }
    this.onTouched();
    this.dd?.close();
  }

  get disabled(): boolean {
    return this.isDisabled;
  }

  writeValue(value: unknown): void {
    this.value = value === null || value === undefined || value === '' ? null : String(value);
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.isDisabled = disabled;
  }

  onKey(e: KeyboardEvent): void {
    const list = this.filtered;
    if (e.key === 'ArrowDown') { this.active = Math.min(this.active + 1, list.length - 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { this.active = Math.max(this.active - 1, -1); e.preventDefault(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.active >= 0 && list[this.active]) this.pick(list[this.active].value);
      else if (list.length === 1) this.pick(list[0].value);
    }
  }
}
