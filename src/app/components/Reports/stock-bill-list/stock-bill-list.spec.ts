import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LocationMasterService } from '../../../core/services/location-master-service';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { ReportService } from '../../../core/services/report.service';
import { Router } from '@angular/router';
import { StockBillListComponent } from './stock-bill-list';

describe('StockBillListComponent', () => {
  let fixture: ComponentFixture<StockBillListComponent>;
  let component: StockBillListComponent;
  let getStockAdjustmentList: jasmine.Spy;
  let getAllLocationMaster: jasmine.Spy;
  let navigate: jasmine.Spy;
  const locations = [
    { loccode: 'D1W1', locname: 'Workshop', dealerCode: 'D1', locareaidno: 2 },
    { loccode: 'D1S1', locname: 'Showroom', dealerCode: 'D1', locareaidno: 1 },
    { loccode: 'D1WS1', locname: 'Workshop showroom', dealerCode: 'D1', locareaidno: 2 },
    { loccode: 'D2W1', locname: 'Other dealer workshop', dealerCode: 'D2', locareaidno: 2 }
  ];

  beforeEach(async () => {
    getStockAdjustmentList = jasmine.createSpy('getStockAdjustmentList')
      .and.returnValue(of([{ id: 1 }]));
    getAllLocationMaster = jasmine.createSpy('getAllLocationMaster').and.returnValue(of(locations));
    navigate = jasmine.createSpy('navigate');

    await TestBed.configureTestingModule({
      imports: [StockBillListComponent],
      providers: [
        {
          provide: StorageService,
          useValue: {
            getRole: () => 'dealer',
            getDealerCode: () => 'D1',
            getLoginLocationCode: () => ''
          }
        },
        { provide: LoaderService, useValue: { show: jasmine.createSpy(), hide: jasmine.createSpy() } },
        {
          provide: LocationMasterService,
          useValue: {
            getLocationByDealerCode: () => of(locations),
            getAllLocationMaster
          }
        },
        { provide: ToastService, useValue: { show: jasmine.createSpy() } },
        { provide: ReportService, useValue: { getStockAdjustmentList } },
        { provide: Router, useValue: { navigate } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(StockBillListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('scopes locations to this dealer workshops and loads records on entry', () => {
    expect(component.locationList.map(location => location.loccode)).toEqual(['D1W1']);
    expect(component.selectedLocation).toBe('D1W1');
    expect(getStockAdjustmentList).toHaveBeenCalledWith(
      component.fromDate,
      component.toDate,
      'D1W1'
    );
    expect(component.stockBillList).toEqual([{ id: 1 }]);
  });

  it('shows workshop locations from all dealers for an admin', () => {
    component.isAdmin = true;
    component.loadLocations();

    expect(getAllLocationMaster).toHaveBeenCalled();
    expect(component.locationList.map(location => location.loccode)).toEqual(['D1W1', 'D2W1']);
  });

  it('navigates to the stock adjustment entry form', () => {
    component.goToMainPage();

    expect(navigate).toHaveBeenCalledWith(['/stock-adjustment']);
  });
});
