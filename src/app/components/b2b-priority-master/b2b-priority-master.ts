// src\app\components\b2b-priority-master\b2b-priority-master.ts
// 28.12.2026 B2B Priority Master (DMS dbo.B2BPriorityMaster): the Priority list of B2B job cards.
// Add / Edit / Delete follow the page rights (Role Menu Rights / Dealer Employee Rights, page 194); SuperAdmin has all.
// JobCardScanner itself keeps only Normal / High / Urgent - another name is stored there as Normal.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import Swal from 'sweetalert2';
import { B2BPriority, JobCategoryService } from '../../core/services/job-category.service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { MultiCheckFilter } from '../../shared/multi-check-filter/multi-check-filter';

@Component({
  selector: 'app-b2b-priority-master',
  standalone: true,
  imports: [CommonModule, FormsModule, MultiCheckFilter],
  templateUrl: './b2b-priority-master.html'
})
export class B2bPriorityMaster implements OnInit {
  rows: B2BPriority[] = [];
  loading = false;
  error = '';
  private readonly SUBMENU_ID = 194;
  readonly canCreate: boolean;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  get canManage(): boolean { return this.canCreate || this.canEdit || this.canDelete; }
  draft: Partial<B2BPriority> = { priorityName: '', sortOrder: 1, isActive: true };
  editId: number | null = null;
  search = '';
  /** Status filter (Active / Inactive, nothing ticked = all) */
  statuses: string[] = [];
  get view(): B2BPriority[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter(r => (!q || r.priorityName.toLowerCase().includes(q))
      && (!this.statuses.length || this.statuses.includes(r.isActive ? 'Active' : 'Inactive')));
  }
  resetFilters(): void { this.search = ''; this.statuses = []; }
  edit: Partial<B2BPriority> = {};

  constructor(private svc: JobCategoryService, menuAccess: MenuAccessService) {
    this.canCreate = menuAccess.canCreate(this.SUBMENU_ID);
    this.canEdit = menuAccess.canEdit(this.SUBMENU_ID);
    this.canDelete = menuAccess.canDelete(this.SUBMENU_ID);
  }

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading = true; this.error = '';
    this.svc.priorities().subscribe({
      next: r => { this.rows = r || []; this.loading = false; this.draft.sortOrder = (this.rows.reduce((m, x) => Math.max(m, x.sortOrder), 0) || 0) + 1; },
      error: e => { this.loading = false; this.error = e?.error?.message || 'Could not load priorities.'; }
    });
  }

  private done(msg: string) { Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: msg, showConfirmButton: false, timer: 2500 }); this.load(); }
  private fail(e: any) { Swal.fire('Not saved', e?.error?.message || 'Something went wrong.', 'error'); }

  add(): void {
    if (!(this.draft.priorityName || '').trim()) return;
    this.svc.addPriority(this.draft).subscribe({ next: r => { this.draft = { priorityName: '', sortOrder: 1, isActive: true }; this.done(r.message); }, error: e => this.fail(e) });
  }
  startEdit(r: B2BPriority): void { this.editId = r.id; this.edit = { ...r }; }
  cancelEdit(): void { this.editId = null; }
  saveEdit(): void {
    if (this.editId == null) return;
    this.svc.updatePriority(this.editId, this.edit).subscribe({ next: r => { this.editId = null; this.done(r.message); }, error: e => this.fail(e) });
  }
  remove(r: B2BPriority): void {
    Swal.fire({ title: `Delete priority ${r.priorityName}?`, text: 'Existing job cards keep their priority.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete' })
      .then(x => { if (x.isConfirmed) this.svc.deletePriority(r.id).subscribe({ next: res => this.done(res.message), error: e => this.fail(e) }); });
  }
}
