import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NewFreeServiceClaimReport } from './new-free-service-claim-report';

describe('NewFreeServiceClaimReport', () => {
  let component: NewFreeServiceClaimReport;
  let fixture: ComponentFixture<NewFreeServiceClaimReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NewFreeServiceClaimReport]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NewFreeServiceClaimReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
