import { HttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { EstimateService } from '../../core/services/estimate.service';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { MenuAccessService } from '../../core/services/menu-access.service';
import { ReportService } from '../../core/services/report.service';
import Swal from 'sweetalert2';
import { Estimate } from './estimate';

describe('Estimate', () => {
  let component: Estimate;
  let fixture: ComponentFixture<Estimate>;
  let estimateService: jasmine.SpyObj<EstimateService>;
  let httpGet: jasmine.Spy;
  let router: jasmine.SpyObj<Router>;
  let routeId: jasmine.Spy;

  beforeEach(async () => {
    estimateService = jasmine.createSpyObj<EstimateService>('EstimateService', [
      'getNextEstimationNo',
      'getJobTypes',
      'getById',
      'create',
      'update',
      'searchParts',
      'searchLabour',
      'downloadPdf',
      'emailEstimate'
    ]);
    estimateService.getNextEstimationNo.and.returnValue(of('EST003'));
    estimateService.getJobTypes.and.returnValue(of([]));
    estimateService.create.and.returnValue(of(42));
    estimateService.emailEstimate.and.returnValue(of(new Blob(['estimate'], { type: 'application/pdf' })));

    const reportService = jasmine.createSpyObj<ReportService>('ReportService', ['getChassisList']);
    reportService.getChassisList.and.returnValue(of([]));
    const ledgerMasterService = jasmine.createSpyObj<LedgerMasterService>(
      'LedgerMasterService',
      ['getInsuranceLedgers']
    );
    ledgerMasterService.getInsuranceLedgers.and.returnValue(of([]));
    const menuAccess = jasmine.createSpyObj<MenuAccessService>(
      'MenuAccessService',
      ['canCreate', 'canEdit', 'canDownload']
    );
    menuAccess.canCreate.and.returnValue(true);
    menuAccess.canEdit.and.returnValue(true);
    menuAccess.canDownload.and.returnValue(true);
    const httpClient = { get: jasmine.createSpy('get').and.returnValue(of({})) };
    httpGet = httpClient.get;
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    routeId = jasmine.createSpy('get').and.returnValue(null);

    await TestBed.configureTestingModule({
      imports: [Estimate],
      providers: [
        { provide: EstimateService, useValue: estimateService },
        { provide: ReportService, useValue: reportService },
        { provide: LedgerMasterService, useValue: ledgerMasterService },
        { provide: MenuAccessService, useValue: menuAccess },
        { provide: HttpClient, useValue: httpClient },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: routeId } } }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Estimate);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('binds customer and vehicle details after chassis search', () => {
    httpGet.and.returnValue(of({
      partyDetails: {
        partyName: 'Asha Customer',
        partyMobile: '9876543210',
        address1: 'Main Road',
        address2: 'Near Park',
        pin: '400001',
        email: 'asha@example.com',
        city: 'Mumbai',
        state: 'Maharashtra'
      },
      vehicleDetails: {
        chassisNo: 'CHASSIS-42',
        batteries: [],
        motors: [],
        chargers: []
      }
    }));
    component.form.get('searchNo')?.setValue('CHASSIS-42');

    component.searchVehicle();

    expect(component.customerFound).toBeTrue();
    expect(component.form.get('customerName')?.value).toBe('Asha Customer');
    expect(component.form.get('customerEmail')?.value).toBe('asha@example.com');
    expect(component.form.get('chassisNo')?.value).toBe('CHASSIS-42');
  });

  it('keeps a newly saved estimate open for emailing', () => {
    component.customerFound = true;
    component.form.patchValue({
      chassisNo: 'CHASSIS-42',
      customerName: 'Asha Customer',
      customerEmail: 'asha@example.com'
    });

    it('binds a saved estimate and its detail lines in edit mode', () => {
      routeId.and.returnValue('7');
      estimateService.getById.and.returnValue(of({
        id: 7,
        estimationNo: 'EST007',
        estimateDate: '2026-11-28T00:00:00',
        chassisNo: 'CHASSIS-7',
        customerName: 'Asha Customer',
        customerMobile: '9876543210',
        customerAddress: 'Main Road',
        customerPin: '400001',
        customerEmail: 'asha@example.com',
        customerCity: 'Mumbai',
        customerState: 'Maharashtra',
        kms: 1250,
        jobTypeId: 2,
        jobTypeName: 'Repair',
        dealerCode: 'CUS0347',
        status: 'Open',
        createdDate: '2026-11-28T00:00:00',
        details: [{
          id: 11,
          itemType: 'Part',
          itemCode: 'PART-1',
          itemDescription: 'Replacement part',
          qty: 1,
          rate: 100,
          discountPercent: 0,
          cgstPercent: 0,
          sgstPercent: 0,
          igstPercent: 0,
          amount: 100
        }]
      }));
      fixture.destroy();
      fixture = TestBed.createComponent(Estimate);
      component = fixture.componentInstance;
      fixture.detectChanges();

      expect(component.form.get('customerName')?.value).toBe('Asha Customer');
      expect(component.form.get('kms')?.value).toBe(1250);
      expect(component.detailsArray.length).toBe(1);
      expect(component.detailsArray.at(0).get('itemCode')?.value).toBe('PART-1');
    });

    it('requires a saved estimate before opening the job-card chooser', async () => {
      spyOn(Swal, 'fire').and.returnValue(Promise.resolve({
        isConfirmed: false,
        isDenied: false,
        isDismissed: true
      }));

      await component.onCreateJobCard();

      expect(router.navigate).not.toHaveBeenCalled();
      expect(Swal.fire).toHaveBeenCalledWith(jasmine.objectContaining({ title: 'Save estimate first' }));
    });

    it('passes the estimate and customer details into the B2B job-card flow', async () => {
      component.estimateId = 42;
      component.jobTypeList = [{ id: 2, jobTypeName: 'Repair' }];
      component.form.patchValue({
        estimationNo: 'EST042',
        chassisNo: 'CHASSIS-42',
        kms: 1250,
        jobTypeId: 2,
        customerName: 'Asha Customer',
        customerMobile: '9876543210',
        customerEmail: 'asha@example.com',
        customerAddress: 'Main Road',
        customerCity: 'Mumbai',
        customerState: 'Maharashtra'
      });
      spyOn(Swal, 'fire').and.returnValue(Promise.resolve({
        isConfirmed: true,
        isDenied: false,
        isDismissed: false
      }));

      await component.onCreateJobCard();

      expect(router.navigate).toHaveBeenCalledWith(['/b2bjobcards/add'], jasmine.objectContaining({
        state: jasmine.objectContaining({
          fromEstimate: true,
          estimateId: 42,
          estimationNo: 'EST042',
          jobTypeName: 'Repair',
          customerName: 'Asha Customer',
          customerMobile: '9876543210'
        })
      }));
    });

    it('passes the estimate reference into the B2C job-card flow', async () => {
      component.estimateId = 42;
      component.form.patchValue({ estimationNo: 'EST042', chassisNo: 'CHASSIS-42' });
      spyOn(Swal, 'fire').and.returnValue(Promise.resolve({
        isConfirmed: false,
        isDenied: true,
        isDismissed: false
      }));

      await component.onCreateJobCard();

      expect(router.navigate).toHaveBeenCalledWith(['/job-card-addForm', 'new'], jasmine.objectContaining({
        state: jasmine.objectContaining({
          fromEstimate: true,
          estimateId: 42,
          estimationNo: 'EST042',
          chassisNo: 'CHASSIS-42'
        })
      }));
    });

    component.onSave();

    expect(estimateService.create).toHaveBeenCalled();
    expect(component.estimateId).toBe(42);
    expect(component.isEditMode).toBeTrue();
    expect(component.form.get('estimateEmail')?.value).toBe('asha@example.com');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('emails the saved PDF to the entered address', () => {
    const openedWindow = {
      location: { href: '' },
      close: jasmine.createSpy('close')
    } as unknown as Window;
    spyOn(window, 'open').and.returnValue(openedWindow);
    spyOn(window.URL, 'createObjectURL').and.returnValue('blob:estimate');
    component.estimateId = 42;
    component.form.get('estimateEmail')?.setValue('recipient@example.com');

    component.onEmailEstimate();

    expect(estimateService.emailEstimate).toHaveBeenCalledWith(42, 'recipient@example.com');
    expect(openedWindow.location.href).toBe('blob:estimate');
    expect(component.emailSuccess).toContain('recipient@example.com');
  });
});
