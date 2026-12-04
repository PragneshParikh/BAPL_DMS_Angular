import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';
import { RepoBilling } from './repo-billing';
import { RepoBillingService } from '../../core/services/repo-billing';
import { ToastService } from '../../shared/toaster/toast-service';
import { LoaderService } from '../../core/services/loader';
import { ChassisDetailService } from '../../core/services/chassis-detail';
import { ChassisSearchService } from '../../core/services/chassis-search-service';
import { StorageService } from '../../core/services/storage';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';

describe('RepoBilling', () => {
  let component: RepoBilling;
  let fixture: ComponentFixture<RepoBilling>;
  let chassisSearchService: jasmine.SpyObj<ChassisSearchService>;

  beforeEach(async () => {
    chassisSearchService = jasmine.createSpyObj('ChassisSearchService', ['searchVehicleSalesChassis']);
    chassisSearchService.searchVehicleSalesChassis.and.returnValue(of({
      chassisNo: [],
      regNo: ['KA01AB1234'],
      hasMore: false
    }));

    await TestBed.configureTestingModule({
      imports: [RepoBilling],
      providers: [
        { provide: RepoBillingService, useValue: jasmine.createSpyObj('RepoBillingService', ['getRepoBillingData']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['show']) },
        { provide: LoaderService, useValue: jasmine.createSpyObj('LoaderService', ['show', 'hide']) },
        { provide: NgbModal, useValue: {} },
        { provide: ChassisDetailService, useValue: {} },
        { provide: ChassisSearchService, useValue: chassisSearchService },
        { provide: StorageService, useValue: {} },
        { provide: MenuAccessService, useValue: { canEdit: () => false } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RepoBilling);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows matching registration number suggestions', fakeAsync(() => {
    component.formData.searchCriteria = 'regNo';
    component.formData.chassisNumber = 'KA';
    component.filterSoldChassis();
    tick(250);

    expect(chassisSearchService.searchVehicleSalesChassis).toHaveBeenCalledWith('KA', 0, 'regNo');
    expect(component.filteredSoldChassis).toEqual([{ chassisNo: 'KA01AB1234' }]);
  }));
});
