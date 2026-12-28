// src\app\shared\multi-check-filter\multi-check-filter.ts
// 28.12.2026 dropdown with checkboxes (multi-selection) for list filters, e.g. Job Category B2B / B2C / Both.
// Nothing ticked = all rows. Usage: <app-multi-check-filter label="Job Category" [options]="['B2B','B2C','Both']"
//                                     [(selected)]="jobCats" (selectedChange)="applySearch()">
import { Component, ElementRef, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-multi-check-filter',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="mcf" [class.open]="open">
      <button type="button" class="form-select form-select-sm mcf-toggle" (click)="open = !open" data-rights-skip>
        <span class="mcf-label">{{ label }}:</span>
        <span class="mcf-value">{{ selected.length ? selected.join(', ') : 'All' }}</span>
      </button>
      @if (open) {
        <div class="mcf-menu">
          @for (o of options; track o) {
            <label class="mcf-item">
              <input type="checkbox" class="form-check-input" [checked]="selected.includes(o)" (change)="toggle(o)"> <span>{{ o }}</span>
            </label>
          }
          <div class="mcf-foot">
            <button type="button" class="btn btn-link btn-sm p-0" (click)="setAll()" data-rights-skip>All</button>
            <button type="button" class="btn btn-link btn-sm p-0" (click)="clear()" data-rights-skip>Clear</button>
          </div>
        </div>
      }
    </div>`,
  styles: [`
    :host { display: inline-block; }
    .mcf { position: relative; }
    .mcf-toggle { min-width: 170px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; height: 31px; padding-top: .25rem; }
    .mcf-label { color: #878a99; margin-right: .25rem; } .mcf-value { font-weight: 600; }
    .mcf-menu { position: absolute; z-index: 1060; top: calc(100% + 4px); left: 0; min-width: 100%; background: #fff; border: 1px solid #e9ebec;
      border-radius: 8px; box-shadow: 0 6px 18px rgba(56,65,74,.15); padding: .4rem .6rem; }
    .mcf-item { display: flex; align-items: center; gap: .45rem; padding: .3rem .1rem; margin: 0; cursor: pointer; font-size: .8125rem; white-space: nowrap; }
    .mcf-item .form-check-input { margin: 0; }
    .mcf-foot { display: flex; justify-content: space-between; border-top: 1px solid #f1f3f5; margin-top: .3rem; padding-top: .3rem; }
  `]
})
export class MultiCheckFilter {
  @Input() label = 'Filter';
  @Input() options: string[] = [];
  @Input() selected: string[] = [];
  @Output() selectedChange = new EventEmitter<string[]>();
  open = false;

  constructor(private el: ElementRef<HTMLElement>) {}

  @HostListener('document:click', ['$event'])
  onDoc(e: MouseEvent) { if (this.open && !this.el.nativeElement.contains(e.target as Node)) this.open = false; }

  private emit(v: string[]) { this.selected = v; this.selectedChange.emit(v); }
  toggle(o: string) { this.emit(this.selected.includes(o) ? this.selected.filter(x => x !== o) : [...this.selected, o]); }
  setAll() { this.emit([...this.options]); }
  clear() { this.emit([]); }
}
