import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NgbCarouselModule } from '@ng-bootstrap/ng-bootstrap';
import { defineElement } from "@lordicon/element";
import lottie from 'lottie-web';
import { FormsModule, ReactiveFormsModule, UntypedFormBuilder, UntypedFormGroup, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthenticationService } from '../../../core/services/auth.service';
import { Router } from '@angular/router';

@Component({
  selector: 'app-forgot-password',
  imports: [NgbCarouselModule, CommonModule, ReactiveFormsModule, FormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './forgot-password.html',
  styleUrl: '../login/login.scss',
})
export class ForgotPassword {
  passresetForm!: UntypedFormGroup;
  // set the current year
  year: number = new Date().getFullYear();
  showNavigationArrows: any;
  submitted = false;

  isLoading = false;
  feedbackMessage = '';
  feedbackType: 'success' | 'danger' = 'danger';
  accountIdentifierLocked = false;

  constructor(
    private formBuilder: UntypedFormBuilder,
    private authservice: AuthenticationService,
    private router: Router
  ) {
    defineElement(lottie.loadAnimation);

    this.passresetForm = this.formBuilder.group({
      accountIdentifier: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]]
    });

    const accountIdentifier = this.router.parseUrl(this.router.url).queryParams['accountIdentifier'];
    if (typeof accountIdentifier === 'string' && accountIdentifier.trim()) {
      this.passresetForm.patchValue({ accountIdentifier: accountIdentifier.trim() });
      this.accountIdentifierLocked = true;
    }
  }
  // convenience getter for easy access to form fields
  get f() { return this.passresetForm.controls; }

  /**
   * Form submit
   */
  onSubmit() {
    this.submitted = true;
    this.feedbackMessage = '';

    // stop here if form is invalid
    if (this.isLoading || this.passresetForm.invalid) {
      return;
    }

    this.isLoading = true;
    const accountIdentifier = this.passresetForm.value.accountIdentifier.trim();
    const email = this.passresetForm.value.email.trim();

    this.authservice.forgotPassword(accountIdentifier, email).subscribe({
      next: (response: { success: boolean; message: string }) => {
        this.isLoading = false;
        this.feedbackMessage = response.message;
        this.feedbackType = response.success ? 'success' : 'danger';
      },
      error: (error: unknown) => {
        this.isLoading = false;
        const message = error instanceof HttpErrorResponse &&
          typeof error.error?.message === 'string'
          ? error.error.message
          : 'An error occurred while sending the password reset email. Please try again.';
        this.feedbackMessage = message;
        this.feedbackType = 'danger';
        console.error('Error sending password reset email:', error);
      }
    });

  }

  clearFeedback(): void {
    this.feedbackMessage = '';
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }

}
