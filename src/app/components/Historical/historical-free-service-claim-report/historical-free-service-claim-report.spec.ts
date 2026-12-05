import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalFreeServiceClaimReport } from './historical-free-service-claim-report';

describe('HistoricalFreeServiceClaimReport', () => {
  let component: HistoricalFreeServiceClaimReport;
  let fixture: ComponentFixture<HistoricalFreeServiceClaimReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalFreeServiceClaimReport]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalFreeServiceClaimReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
