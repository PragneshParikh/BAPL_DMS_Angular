import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ApiTracking } from './api-tracking';
import { ApiTrackingService } from '../../core/services/api-tracking.Service';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';

describe('ApiTracking', () => {
  let component: ApiTracking;
  let fixture: ComponentFixture<ApiTracking>;
  let apiTrackingService: jasmine.SpyObj<ApiTrackingService>;
  let loader: jasmine.SpyObj<LoaderService>;

  beforeEach(async () => {
    apiTrackingService = jasmine.createSpyObj<ApiTrackingService>('ApiTrackingService', ['getDataByFilter']);
    loader = jasmine.createSpyObj<LoaderService>('LoaderService', ['show', 'hide']);

    await TestBed.configureTestingModule({
      imports: [ApiTracking],
      providers: [
        { provide: ApiTrackingService, useValue: apiTrackingService },
        { provide: NgbModal, useValue: {} },
        { provide: LoaderService, useValue: loader },
        { provide: ToastService, useValue: { show: jasmine.createSpy('show') } },
        { provide: MenuAccessService, useValue: { canDownload: () => false } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ApiTracking);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('requires API Unique before starting a search', () => {
    component.filterdRecords();

    expect(component.apiUniqueRequired).toBeTrue();
    expect(apiTrackingService.getDataByFilter).not.toHaveBeenCalled();
    expect(loader.show).not.toHaveBeenCalled();
  });
});
