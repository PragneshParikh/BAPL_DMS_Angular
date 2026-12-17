import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { StorageService } from '../../core/services/storage';
import {
  SupportTicketCategoryMaster,
  SupportTicketSubcategoryMaster
} from '../support-tickets/support-ticket.model';
import { SupportTicketService } from '../support-tickets/support-ticket.service';

@Component({
  selector: 'app-support-ticket-category-master',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './support-ticket-category-master.html'
})
export class SupportTicketCategoryMasterComponent implements OnInit {
  readonly teams = ['DMS', 'SALES', 'SERVICES'];
  categories: SupportTicketCategoryMaster[] = [];
  isAdmin = false;
  isLoading = false;
  isSaving = false;
  errorMessage = '';
  successMessage = '';

  newCategoryName = '';
  newCategoryIsActive = true;
  editingCategoryId: number | null = null;
  editingCategoryName = '';
  editingCategoryIsActive = true;

  newSubcategoryNames: Record<number, string> = {};
  newSubcategoryTeams: Record<number, string> = {};
  editingSubcategoryId: number | null = null;
  editingSubcategoryName = '';
  editingSubcategoryTeam = 'DMS';
  editingSubcategoryIsActive = true;

  constructor(
    private readonly ticketsApi: SupportTicketService,
    private readonly storage: StorageService
  ) {}

  ngOnInit(): void {
    const role = (this.storage.getRole() || '').trim().toLowerCase();
    this.isAdmin = role === 'admin' || role === 'superadmin';
    if (!this.isAdmin) {
      this.errorMessage = 'Only Admin and SuperAdmin users can manage support categories.';
      return;
    }
    this.loadCategories();
  }

  loadCategories(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.ticketsApi.getCategoryMaster().subscribe({
      next: categories => {
        this.categories = categories ?? [];
        this.isLoading = false;
      },
      error: error => {
        this.errorMessage = this.errorText(error, 'Could not load support categories.');
        this.isLoading = false;
      }
    });
  }

  createCategory(): void {
    const name = this.newCategoryName.trim();
    if (!name || name.length > 40) {
      this.errorMessage = 'Enter a category name of 1 to 40 characters.';
      return;
    }
    this.save(() => this.ticketsApi.createCategory(name, this.newCategoryIsActive), category => {
      this.categories = [...this.categories, category].sort((a, b) => a.name.localeCompare(b.name));
      this.newCategoryName = '';
      this.newCategoryIsActive = true;
      this.successMessage = 'Category created.';
    }, 'Could not create the category.');
  }

  beginEditCategory(category: SupportTicketCategoryMaster): void {
    this.editingCategoryId = category.id;
    this.editingCategoryName = category.name;
    this.editingCategoryIsActive = category.isActive;
    this.errorMessage = '';
  }

  cancelEditCategory(): void {
    this.editingCategoryId = null;
  }

  saveCategory(category: SupportTicketCategoryMaster): void {
    const name = this.editingCategoryName.trim();
    if (!name || name.length > 40) {
      this.errorMessage = 'Enter a category name of 1 to 40 characters.';
      return;
    }
    this.save(() => this.ticketsApi.updateCategory(
      category.id, name, this.editingCategoryIsActive
    ), updated => {
      this.replaceCategory(updated);
      this.editingCategoryId = null;
      this.successMessage = 'Category updated.';
    }, 'Could not update the category.');
  }

  createSubcategory(category: SupportTicketCategoryMaster): void {
    const name = (this.newSubcategoryNames[category.id] ?? '').trim();
    const teamName = this.newSubcategoryTeams[category.id] ?? '';
    if (!name || name.length > 120 || !teamName) {
      this.errorMessage = 'Enter a subcategory name and select its support team.';
      return;
    }
    this.save(() => this.ticketsApi.createSubcategory(
      category.id, name, teamName, true
    ), updated => {
      this.replaceCategory(updated);
      this.newSubcategoryNames[category.id] = '';
      this.newSubcategoryTeams[category.id] = '';
      this.successMessage = 'Subcategory created.';
    }, 'Could not create the subcategory.');
  }

  beginEditSubcategory(subcategory: SupportTicketSubcategoryMaster): void {
    this.editingSubcategoryId = subcategory.id;
    this.editingSubcategoryName = subcategory.name;
    this.editingSubcategoryTeam = subcategory.teamName;
    this.editingSubcategoryIsActive = subcategory.isActive;
    this.errorMessage = '';
  }

  cancelEditSubcategory(): void {
    this.editingSubcategoryId = null;
  }

  saveSubcategory(subcategory: SupportTicketSubcategoryMaster): void {
    const name = this.editingSubcategoryName.trim();
    if (!name || name.length > 120 || !this.editingSubcategoryTeam) {
      this.errorMessage = 'Enter a subcategory name and select its support team.';
      return;
    }
    this.save(() => this.ticketsApi.updateSubcategory(
      subcategory.id,
      name,
      this.editingSubcategoryTeam,
      this.editingSubcategoryIsActive
    ), updated => {
      this.replaceCategory(updated);
      this.editingSubcategoryId = null;
      this.successMessage = 'Subcategory updated.';
    }, 'Could not update the subcategory.');
  }

  private save(
    request: () => Observable<SupportTicketCategoryMaster>,
    onSuccess: (category: SupportTicketCategoryMaster) => void,
    fallback: string
  ): void {
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    request().subscribe({
      next: category => {
        this.isSaving = false;
        onSuccess(category);
      },
      error: error => {
        this.isSaving = false;
        this.errorMessage = this.errorText(error, fallback);
      }
    });
  }

  private replaceCategory(updated: SupportTicketCategoryMaster): void {
    this.categories = this.categories
      .map(category => category.id === updated.id ? updated : category)
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  private errorText(error: any, fallback: string): string {
    const body = error?.error;
    if (typeof body === 'string' && body.trim()) return body;
    const message = body?.message || body?.detail || body?.title;
    if (message) return message;
    if (error?.status === 0) return `${fallback} The API could not be reached.`;
    if (error?.status) return `${fallback} (HTTP ${error.status}${error.statusText ? ` ${error.statusText}` : ''}).`;
    return fallback;
  }
}
