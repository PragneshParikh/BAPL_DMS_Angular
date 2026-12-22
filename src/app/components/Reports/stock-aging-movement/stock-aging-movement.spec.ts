import { ComponentFixture, TestBed } from '@angular/core/testing';

import { StockAgingMovement } from './stock-aging-movement';

describe('StockAgingMovement', () => {
  let component: StockAgingMovement;
  let fixture: ComponentFixture<StockAgingMovement>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StockAgingMovement]
    })
    .compileComponents();

    fixture = TestBed.createComponent(StockAgingMovement);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
