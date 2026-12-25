import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalB2bRepairBill } from './historical-b2b-repair-bill';

describe('HistoricalB2bRepairBill', () => {
  let component: HistoricalB2bRepairBill;
  let fixture: ComponentFixture<HistoricalB2bRepairBill>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalB2bRepairBill]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalB2bRepairBill);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
