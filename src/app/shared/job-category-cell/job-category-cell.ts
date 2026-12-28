// src\app\shared\job-category-cell\job-category-cell.ts
// 28.12.2026 "Job Category" cell of the Job Type / Service Head / Service Type / Job Source master lists:
// B2B / B2C / Both, saved as soon as it is changed (only for users with Edit on the page).
import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';
import { JobCategory, JobCategoryService, JobMaster } from '../../core/services/job-category.service';

@Component({
  selector: 'app-job-category-cell',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (canEdit) {
      <select class="form-select form-select-sm jc-select" [ngClass]="'jc-' + (value || 'B2C').toLowerCase()" [(ngModel)]="value"
              (ngModelChange)="save($event)" (click)="$event.stopPropagation()" [disabled]="saving" data-rights-skip>
        <option value="B2C">B2C</option><option value="B2B">B2B</option><option value="Both">Both</option>
      </select>
    } @else {
      <span class="badge" [ngClass]="'jc-badge-' + (value || 'B2C').toLowerCase()">{{ value || 'B2C' }}</span>
    }`,
  styles: [`
    .jc-select { min-width: 90px; font-size: .75rem; font-weight: 600; }
    .jc-b2b { color: #405189; } .jc-both { color: #0a9e8a; }
    .badge { font-size: .7rem; } .jc-badge-b2c { background: #eef0f4; color: #495057; }
    .jc-badge-b2b { background: rgba(64,81,137,.12); color: #405189; } .jc-badge-both { background: rgba(10,179,156,.12); color: #0a9e8a; }
  `]
})
export class JobCategoryCell implements OnChanges {
  @Input({ required: true }) master!: JobMaster;
  @Input({ required: true }) id!: number;
  @Input() canEdit = false;
  value: JobCategory = 'B2C';
  saving = false;
  private previous: JobCategory = 'B2C';

  constructor(private svc: JobCategoryService) {}

  ngOnChanges(): void {
    if (!this.master || !this.id) return;
    this.svc.categories(this.master).subscribe(m => { this.value = m.get(Number(this.id)) ?? 'B2C'; this.previous = this.value; });
  }

  save(v: JobCategory): void {
    this.saving = true;
    this.svc.setCategory(this.master, Number(this.id), v).subscribe({
      next: r => {
        this.saving = false; this.previous = v;
        Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: r?.message || 'Saved.', showConfirmButton: false, timer: 2500 });
      },
      error: e => {
        this.saving = false; this.value = this.previous;
        Swal.fire('Not saved', e?.error?.message || 'Job Category could not be saved.', 'error');
      }
    });
  }
}
