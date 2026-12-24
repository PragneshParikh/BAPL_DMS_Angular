import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FastSlowMovingParts } from './fast-slow-moving-parts';

describe('FastSlowMovingParts', () => {
  let component: FastSlowMovingParts;
  let fixture: ComponentFixture<FastSlowMovingParts>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FastSlowMovingParts]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FastSlowMovingParts);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
