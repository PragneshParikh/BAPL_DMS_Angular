import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalEbwReport } from './historical-ebw-report';

describe('HistoricalEbwReport', () => {
  let component: HistoricalEbwReport;
  let fixture: ComponentFixture<HistoricalEbwReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalEbwReport]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalEbwReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
