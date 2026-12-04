import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';

import { VehicleInfoUpdate } from './vehicle-info-update';
import { VehicleInfoService } from '../../core/services/vehicle-info-service';
import { RepoBillingService } from '../../core/services/repo-billing';
import { ChassisSearchService } from '../../core/services/chassis-search-service';
import { LedgerMasterService } from '../../core/services/ledger-master';
import { StorageService } from '../../core/services/storage';
import { LoaderService } from '../../core/services/loader';
import { ToastService } from '../../shared/toaster/toast-service';
import { MenuAccessService } from '../../core/services/menu-access.service';

describe('VehicleInfoUpdate', () => {
  let component: VehicleInfoUpdate;
  let fixture: ComponentFixture<VehicleInfoUpdate>;
  let vehicleInfoService: jasmine.SpyObj<VehicleInfoService>;
  let repoBillingService: jasmine.SpyObj<RepoBillingService>;
  let storageService: jasmine.SpyObj<StorageService>;
  let chassisSearchService: jasmine.SpyObj<ChassisSearchService>;

  beforeEach(async () => {
    vehicleInfoService = jasmine.createSpyObj('VehicleInfoService', ['getVehicleInfo', 'updateVehicleInfo']);
    repoBillingService = jasmine.createSpyObj('RepoBillingService', ['getRepoBillingData']);
    storageService = jasmine.createSpyObj('StorageService', ['getRole', 'getDealerCode']);
    chassisSearchService = jasmine.createSpyObj('ChassisSearchService', ['searchVehicleSalesChassis']);
    chassisSearchService.searchVehicleSalesChassis.and.returnValue(of({
      chassisNo: ['P6CHASSIS001'],
      regNo: [],
      hasMore: false
    }));
    const ledgerMasterService = jasmine.createSpyObj('LedgerMasterService', ['getLedgerByType']);
    ledgerMasterService.getLedgerByType.and.returnValue(of([]));
    const menuAccessService = jasmine.createSpyObj('MenuAccessService', ['canEdit']);
    menuAccessService.canEdit.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [VehicleInfoUpdate],
      providers: [
        { provide: VehicleInfoService, useValue: vehicleInfoService },
        { provide: RepoBillingService, useValue: repoBillingService },
        { provide: ChassisSearchService, useValue: chassisSearchService },
        {
          provide: LedgerMasterService,
          useValue: ledgerMasterService
        },
        { provide: StorageService, useValue: storageService },
        { provide: LoaderService, useValue: jasmine.createSpyObj('LoaderService', ['show', 'hide']) },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['show']) },
        {
          provide: MenuAccessService,
          useValue: menuAccessService
        }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(VehicleInfoUpdate);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    storageService.getRole.and.returnValue('SuperAdmin');
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it('loads live vehicle and ownership history from Repo Billing for superadmins', () => {
    storageService.getRole.and.returnValue('SuperAdmin');
    repoBillingService.getRepoBillingData.and.returnValue(of({
      vehicleDetails: {
        chassisNo: 'CHASSIS-1',
        batteries: [],
        motors: [],
        chargers: [],
        controllers: [],
        converters: []
      },
      dealerDetails: [
        { dealerOrder: 'I', dealerCode: 'OLD' },
        { dealerOrder: 'II', dealerCode: 'CURRENT' }
      ],
      partyDetails: [
        { ownerOrder: 'I', partyName: 'Previous Owner' },
        { ownerOrder: 'II', partyName: 'Current Owner' }
      ]
    }));
    fixture.detectChanges();

    component.searchValue = 'CHASSIS-1';
    component.searchVehicle();

    expect(repoBillingService.getRepoBillingData).toHaveBeenCalledWith('CHASSIS-1', null);
    expect(component.vehicle.dealerCode).toBe('CURRENT');
    expect(component.vehicle.partyName).toBe('Current Owner');
    expect(component.dealerDetailsList.length).toBe(2);
    expect(component.partyDetailsList.length).toBe(2);
  });

  it('uses the Repo Billing lookup for dealer accounts', () => {
    storageService.getRole.and.returnValue('Dealer');
    repoBillingService.getRepoBillingData.and.returnValue(of({
      vehicleDetails: { chassisNo: 'CHASSIS-2', batteries: [], motors: [], chargers: [], controllers: [], converters: [] },
      dealerDetails: [{ dealerCode: '347' }],
      partyDetails: [{ partyName: 'Dealer Customer' }]
    }));
    fixture.detectChanges();

    component.searchValue = 'CHASSIS-2';
    component.searchVehicle();

    expect(repoBillingService.getRepoBillingData).toHaveBeenCalledWith('CHASSIS-2', null);
    expect(vehicleInfoService.getVehicleInfo).not.toHaveBeenCalled();
    expect(component.dealerDetailsList.length).toBe(1);
  });

  it('shows matching chassis suggestions for dealer users', fakeAsync(() => {
    storageService.getRole.and.returnValue('Dealer');
    fixture.detectChanges();

    component.searchValue = 'P6';
    component.filterSoldChassis();
    tick(250);

    expect(chassisSearchService.searchVehicleSalesChassis).toHaveBeenCalledWith('P6', 0, 'chassis');
    expect(component.filteredSoldChassis).toEqual([{ chassisNo: 'P6CHASSIS001' }]);
  }));

  it('shows matching registration number suggestions', fakeAsync(() => {
    storageService.getRole.and.returnValue('Dealer');
    chassisSearchService.searchVehicleSalesChassis.and.returnValue(of({
      chassisNo: [],
      regNo: ['KA01AB1234'],
      hasMore: false
    }));
    fixture.detectChanges();

    component.searchCriteria = 'regNo';
    component.searchValue = 'KA';
    component.filterSoldChassis();
    tick(250);

    expect(chassisSearchService.searchVehicleSalesChassis).toHaveBeenCalledWith('KA', 0, 'regNo');
    expect(component.filteredSoldChassis).toEqual([{ chassisNo: 'KA01AB1234' }]);
  }));
});
