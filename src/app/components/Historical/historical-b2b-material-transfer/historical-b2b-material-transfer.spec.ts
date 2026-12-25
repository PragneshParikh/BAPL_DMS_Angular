import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HistoricalB2bMaterialTransfer } from './historical-b2b-material-transfer';

describe('HistoricalB2bMaterialTransfer', () => {
  let component: HistoricalB2bMaterialTransfer;
  let fixture: ComponentFixture<HistoricalB2bMaterialTransfer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HistoricalB2bMaterialTransfer]
    })
    .compileComponents();

    fixture = TestBed.createComponent(HistoricalB2bMaterialTransfer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
