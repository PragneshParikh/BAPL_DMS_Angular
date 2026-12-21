import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { of, throwError } from 'rxjs';
import { ItemMasterService } from '../../../core/services/item-master-service';
import { MenuAccessService } from '../../../core/services/menu-access.service';
import { StorageService } from '../../../core/services/storage';
import { LoaderService } from '../../../core/services/loader';
import { ToastService } from '../../../shared/toaster/toast-service';
import { ItemmasterFG } from './itemmaster-fg';

describe('ItemmasterFG', () => {
  let component: ItemmasterFG;
  let itemService: jasmine.SpyObj<ItemMasterService>;
  let storageService: jasmine.SpyObj<StorageService>;
  let toaster: jasmine.SpyObj<ToastService>;
  let loader: jasmine.SpyObj<LoaderService>;
  let modalService: jasmine.SpyObj<NgbModal>;
  let menuAccess: jasmine.SpyObj<MenuAccessService>;

  const createItem = () => ({
    id: 1,
    itemtype: 2,
    itemname: 'Vehicle model',
    itemcode: 'VEH-001',
    itemdesc: 'Vehicle description',
    status: false,
    uom: 42,
    fame2amount: 150
  });

  beforeEach(() => {
    itemService = jasmine.createSpyObj<ItemMasterService>(
      'ItemMasterService',
      ['getItems', 'updateItem', 'downloadItemMasterExcel']
    );
    storageService = jasmine.createSpyObj<StorageService>(
      'StorageService',
      ['getRole', 'getUserId']
    );
    toaster = jasmine.createSpyObj<ToastService>('ToastService', ['show']);
    loader = jasmine.createSpyObj<LoaderService>('LoaderService', ['show', 'hide']);
    modalService = jasmine.createSpyObj<NgbModal>('NgbModal', ['open', 'dismissAll']);
    menuAccess = jasmine.createSpyObj<MenuAccessService>(
      'MenuAccessService',
      ['canEdit', 'canDownload']
    );

    itemService.getItems.and.returnValue(of([createItem()]));
    itemService.updateItem.and.returnValue(of(createItem()));
    storageService.getRole.and.returnValue('superadmin');
    storageService.getUserId.and.returnValue('user-1');
    menuAccess.canEdit.and.returnValue(false);
    menuAccess.canDownload.and.returnValue(false);

    component = new ItemmasterFG(
      itemService,
      storageService,
      toaster,
      loader,
      modalService,
      menuAccess
    );
    component.ngOnInit();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('toggles status and saves it from the list', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(of({ ...item, status: true }));

    component.toggleItemStatus(item);

    expect(itemService.updateItem).toHaveBeenCalledWith(
      jasmine.objectContaining({ id: item.id, status: true })
    );
    expect(component.pagedData[0].status).toBeTrue();
    expect(toaster.show).toHaveBeenCalledWith(
      'Item status updated successfully.',
      jasmine.any(Object)
    );
  });

  it('reverts the list status when the save fails', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(throwError(() => new Error('Save failed')));

    component.toggleItemStatus(item);

    expect(component.pagedData[0].status).toBeFalse();
    expect(component.isStatusUpdating(item)).toBeFalse();
    expect(toaster.show).toHaveBeenCalledWith(
      'Save failed',
      jasmine.any(Object)
    );
  });

  it('keeps existing UOM and incentive values when saving modal edits', () => {
    const item = component.pagedData[0];
    itemService.updateItem.and.returnValue(of({ ...item, status: true }));
    component.openDetails({}, item);
    component.selectedItem.status = true;

    component.updateItem();

    expect(itemService.updateItem).toHaveBeenCalledWith(
      jasmine.objectContaining({
        id: item.id,
        status: true,
        uom: item.uom,
        fame2amount: item.fame2amount
      })
    );
    expect(item.status).toBeFalse();
  });
});
