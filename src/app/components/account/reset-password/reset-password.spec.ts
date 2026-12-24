import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { ResetPassword } from './reset-password';
import { AuthenticationService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/toaster/toast-service';

describe('ResetPassword', () => {
  let component: ResetPassword;
  let fixture: ComponentFixture<ResetPassword>;
  let authService: jasmine.SpyObj<AuthenticationService>;

  beforeEach(async () => {
    authService = jasmine.createSpyObj<AuthenticationService>('AuthenticationService', [
      'resetPassword',
      'logout'
    ]);
    authService.resetPassword.and.returnValue(of({ success: true, message: 'Password reset.' }));

    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        { provide: AuthenticationService, useValue: authService },
        provideRouter([]),
        { provide: ToastService, useValue: { show: jasmine.createSpy('show') } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ResetPassword);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('blocks submission when the confirmation does not match', () => {
    component.passresetForm.setValue({
      password: 'StrongPass1',
      cpassword: 'DifferentPass1'
    });
    component.passresetForm.get('cpassword')?.markAsDirty();

    expect(component.passresetForm.invalid).toBeTrue();
    expect(component.confirmPasswordMismatch).toBeTrue();

    component.onSubmit();

    expect(authService.resetPassword).not.toHaveBeenCalled();
  });

  it('accepts matching passwords that meet the password policy', () => {
    component.passresetForm.setValue({
      password: 'StrongPass1',
      cpassword: 'StrongPass1'
    });

    expect(component.passresetForm.valid).toBeTrue();
  });
});
