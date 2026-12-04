import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalDealerInvoiceReport } from './historical-dealer-invoice-report';

describe('HistoricalDealerInvoiceReport', () => {
  let component: HistoricalDealerInvoiceReport;
  let fixture: ComponentFixture<HistoricalDealerInvoiceReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalDealerInvoiceReport]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalDealerInvoiceReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
