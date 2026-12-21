import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { of, throwError } from 'rxjs';
import { ItemMasterService } from '../../../core/services/item-master-service';
import { LoaderService } from '../../../core/services/loader';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { StorageService } from '../../../core/services/storage';
import { ToastService } from '../../../shared/toaster/toast-service';
import { LedgerMasterService } from '../../../core/services/ledger-master';
import { ItemMaster } from './item-master';

describe('ItemMaster', () => {
  let component: ItemMaster;
  let itemService: jasmine.SpyObj<ItemMasterService>;
  let loader: jasmine.SpyObj<LoaderService>;
  let modalService: jasmine.SpyObj<NgbModal>;
  let toaster: jasmine.SpyObj<ToastService>;
  let ledgerService: jasmine.SpyObj<LedgerMasterService>;
  let storageService: jasmine.SpyObj<StorageService>;
  let menuAccess: jasmine.SpyObj<MenuAccessService>;

  const createItem = () => ({
    id: 1,
    itemtype: 2,
    itemname: 'Part number',
    itemcode: 'PART-001',
    itemdesc: 'Part description',
    status: false,
    iselectric: true,
    createdBy: 'user-1'
  });

  beforeEach(() => {
    itemService = jasmine.createSpyObj<ItemMasterService>(
      'ItemMasterService',
      ['getItems', 'updateItem', 'downloadItemMasterExcel', 'importItemMasterExcel']
    );
    loader = jasmine.createSpyObj<LoaderService>('LoaderService', ['show', 'hide']);
    modalService = jasmine.createSpyObj<NgbModal>('NgbModal', ['open', 'dismissAll']);
    toaster = jasmine.createSpyObj<ToastService>('ToastService', ['show']);
    ledgerService = jasmine.createSpyObj<LedgerMasterService>(
      'LedgerMasterService',
      ['getSupplierLedgers']
    );
    storageService = jasmine.createSpyObj<StorageService>(
      'StorageService',
      ['getRole', 'getUserId', 'getDealerCode']
    );
    menuAccess = jasmine.createSpyObj<MenuAccessService>(
      'MenuAccessService',
      ['canCreate', 'canEdit', 'canDownload']
    );

    itemService.getItems.and.returnValue(of([createItem()]));
    itemService.updateItem.and.returnValue(of(createItem()));
    ledgerService.getSupplierLedgers.and.returnValue(of([]));
    storageService.getRole.and.returnValue('admin');
    storageService.getUserId.and.returnValue('user-1');
    storageService.getDealerCode.and.returnValue('DLR-001');
    menuAccess.canCreate.and.returnValue(false);
    menuAccess.canEdit.and.returnValue(true);
    menuAccess.canDownload.and.returnValue(false);

    component = new ItemMaster(
      itemService,
      loader,
      modalService,
      toaster,
      ledgerService,
      storageService,
      menuAccess
    );
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('toggles and saves the OEM part flag', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(of({ ...item, iselectric: false }));

    component.toggleItemFlag(item, 'iselectric');

    expect(itemService.updateItem).toHaveBeenCalledWith(
      jasmine.objectContaining({ id: item.id, iselectric: false })
    );
    expect(component.pagedData[0].iselectric).toBeFalse();
  });

  it('toggles and saves status', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(of({ ...item, status: true }));

    component.toggleItemFlag(item, 'status');

    expect(itemService.updateItem).toHaveBeenCalledWith(
      jasmine.objectContaining({ id: item.id, status: true })
    );
    expect(component.pagedData[0].status).toBeTrue();
  });

  it('reverts the field when the save fails', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(throwError(() => new Error('Save failed')));

    component.toggleItemFlag(item, 'iselectric');

    expect(component.pagedData[0].iselectric).toBeTrue();
    expect(component.isItemUpdating(item)).toBeFalse();
    expect(toaster.show).toHaveBeenCalledWith('Save failed', jasmine.any(Object));
  });
});
