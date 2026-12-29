import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RepairBill } from './repair-bill';

describe('RepairBill', () => {
  let component: RepairBill;
  let fixture: ComponentFixture<RepairBill>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RepairBill]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RepairBill);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('defaults job search dates to the first and last day of the current month', () => {
    const today = new Date();
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    const formatDate = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    expect(component.searchModel.fromDate).toBe(formatDate(new Date(today.getFullYear(), today.getMonth(), 1)));
    expect(component.searchModel.toDate).toBe(formatDate(monthEnd));
  });

  it('searches, selects, and adds a part from the item master list', () => {
    const part = {
      id: 21,
      itemcode: 'PART-001',
      itemdesc: 'Brake pad',
      dlrprice: 125,
      custprice: 150
    };
    component.partCodeList = [part];
    component.itemcode = 'brake';
    component.onPartSearch();

    expect(component.filteredPartList).toEqual([part]);

    component.selectPart(part);
    spyOn(component, 'calculatePart');
    spyOn(component, 'autoAddLabourForPart');
    component.addPart();

    expect(component.partItems.length).toBe(1);
    expect(component.partItems[0].partCode).toBe('PART-001');
    expect(component.partItems[0].partItemId).toBe(21);
  });
});
