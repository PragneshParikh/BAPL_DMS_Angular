import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalB2bJobReport } from './historical-b2b-job-report';

describe('HistoricalB2bJobReport', () => {
  let component: HistoricalB2bJobReport;
  let fixture: ComponentFixture<HistoricalB2bJobReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalB2bJobReport]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalB2bJobReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
