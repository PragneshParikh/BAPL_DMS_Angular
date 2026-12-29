import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';

import { DesignationMaster } from './designation-master';
import { DesignationApplicability } from '../../ViewModels/models/DesignationModel';
import { DepartmentService } from '../../core/services/department';
import { DesignationService } from '../../core/services/designation';
import { LoaderService } from '../../core/services/loader';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { ToastService } from '../../shared/toaster/toast-service';

describe('DesignationMaster', () => {
  let component: DesignationMaster;
  let fixture: ComponentFixture<DesignationMaster>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DesignationMaster],
      providers: [
        { provide: DesignationService, useValue: { get: () => of([]) } },
        { provide: DepartmentService, useValue: { get: () => of([]) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
        { provide: LoaderService, useValue: { show: () => {}, hide: () => {} } },
        { provide: ToastService, useValue: { show: () => {} } },
        { provide: MenuAccessService, useValue: { canCreate: () => true, canEdit: () => true } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DesignationMaster);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('allows a designation name to be reused in another department', () => {
    component.designationList = [{
      designationId: 12,
      designationName: 'VP',
      departmentId: 2,
      applicableTo: DesignationApplicability.BGEmployee,
      isActive: true
    }];
    component.formData.designationName = 'VP';
    component.formData.departmentId = 1;

    component.checkDuplicateDesignation();

    expect(component.designationExists).toBeFalse();
  });

  it('rejects a duplicate designation name in the same department', () => {
    component.designationList = [{
      designationId: 12,
      designationName: 'VP',
      departmentId: 1,
      applicableTo: DesignationApplicability.BGEmployee,
      isActive: true
    }];
    component.formData.designationName = 'VP';
    component.formData.departmentId = 1;

    component.checkDuplicateDesignation();

    expect(component.designationExists).toBeTrue();
  });
});
