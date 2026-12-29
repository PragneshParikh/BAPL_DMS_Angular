//BAPL_DMS_Angular\src\app\app.routes.ts
import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { LayoutComponent } from './layouts/layout.component';
import { DealerMaster } from './components/dealer-master/dealer-master';
import { DealerAccountMaster } from './components/dealer-account-master/dealer-account-master';
import { DealerMasterBulkDataDipatch } from './components/department-master/dealer-master-bulk-data-dipatch/dealer-master-bulk-data-dipatch';
import { LocationMasterComponent } from './components/location-master/location-master';
import { BatteryCapacityMaster } from './components/battery-capacity-master/battery-capacity-master';
import { Form22master } from './components/Showroom/form22master/form22master';
import { ItemMaster } from './components/Workshop/item-master/item-master';
import { ItemmasterFG } from './components/Showroom/itemmaster-fg/itemmaster-fg';
import { OemmodelMasterComponent } from './components/oemmodel-master/oemmodel-master';
import { AuthGuard } from './core/guards/auth.guard';
import { StorageService } from './core/services/storage';
import { TaxCodeMasterComponent } from './components/taxcode-master/taxcode-master';
import { HsnCodeMaster } from './components/hsn-code-master/hsn-code-master';
import { Hsnwisetaxcode } from './components/hsnwisetaxcode/hsnwisetaxcode';
import { AgreegateTaxCodeMaster } from './components/agreegate-tax-code-master/agreegate-tax-code-master';
import { Lotinspection } from './components/lotinspection/lotinspection';
import { LotInspectionDetails } from './components/lotinspection/lot-inspection-details/lot-inspection-details/lot-inspection-details';
import { ReceiptEntry } from './components/receipt-entry/receipt-entry';
import { AddReceiptEntry } from './components/receipt-entry/add-receipt-entry/add-receipt-entry';
import { JobCard } from './components/job-card/job-card';
import { VehiclePO } from './components/vehicle-po/vehicle-po';
import { VehiclePoList } from './components/vehicle-po-list/vehicle-po-list';
import { JobCardAddForm } from './components/job-card/job-card-addForm/job-card-add-form/job-card-add-form';
import { AddVehicleSaleBill } from './components/vehicle-sale-bill/add-vehicle-sale-bill/add-vehicle-sale-bill';
import { PartsPoList } from './components/parts-po-list/parts-po-list';
import { PartsPo } from './components/parts-po/parts-po';
import { PartsPoApproval } from './components/parts-po-approval/parts-po-approval';
import { VehicleSaleBill } from './components/vehicle-sale-bill/vehicle-sale-bill';
import { OemmodelWarranty } from './components/oemmodel-warranty/oemmodel-warranty';
import { AddOemmodelWarranty } from './components/oemmodel-warranty/add-oemmodel-warranty/add-oemmodel-warranty';
import { CityMaster } from './components/city-master/city-master';
import { AddCityMaster } from './components/city-master/add-city-master/add-city-master';
import { ModelwiseServiceSchedule } from './components/modelwise-service-schedule/modelwise-service-schedule';
import { PdiChecklistmaster } from './components/pdi-checklistmaster/pdi-checklistmaster';
import { PerformaInvoice } from './components/Reports/performa-invoice/performa-invoice';
import { ProformaInvoice } from './components/proforma-invoice/proforma-invoice';
import { Form22Certificate } from './components/Reports/form22-certificate/form22-certificate';
import { DeliveryChecklist } from './components/Reports/delivery-checklist/delivery-checklist';
import { DeliverySlip } from './components/Reports/delivery-slip/delivery-slip';
import { SaleLetter } from './components/Reports/sale-letter/sale-letter';
import { WorkInProgress } from './components/work-in-progress/work-in-progress';
import { EmployeeMasterComponent } from './components/employee-master/employee-master';
import { FFIR } from './components/ffir/ffir';
import { Ffirlisting } from './components/ffir/ffirlisting/ffirlisting';
import { RepairBill } from './components/repair-bill/repair-bill';
import { LabourMaster } from './components/labour-master-import/labour-master-import';
import { LabourRateMaster } from './components/labour-rate-master/labour-rate-master';
import { RepairBillList } from './components/repair-bill/repair-bill-list/repair-bill-list';
import { HsrpInward } from './components/hsrp-order/hsrp-inward/hsrp-inward';
import { HSRPOrderList } from './components/hsrp-order/hsrporder-list/hsrporder-list';
import { HSRPOrder } from './components/hsrp-order/hsrp-order';
import { EmployeeMasterList } from './components/employee-master/employee-master-list/employee-master-list';
import { RepairBillPerforma } from './components/Reports/repair-bill-performa/repair-bill-performa';
import { ComplaintMaster } from './components/complaint-master/complaint-master';
import { AddVehicleStockTransfer } from './components/vehicle-stock-transfer/add-vehicle-stock-transfer';
import { VehicleStockTransferList } from './components/vehicle-stock-transfer/vehicle-stock-transfer-list/vehicle-stock-transfer-list';
import { GroupMaster } from './components/group-master/group-master';
import { TermConditionMaster } from './components/term-condition-master/term-condition-master';
import { OccupationMaster } from './components/occupation-master/occupation-master';
import { VehicleInfoUpdate } from './components/vehicle-info-update/vehicle-info-update';
import { DepartmentMasterList } from './components/department-master/department-master-list/department-master-list';
import { DepartmentMaster } from './components/department-master/department-master';
import { DesignationMasterList } from './components/designation-master/designation-master-list/designation-master-list';
import { DesignationMaster } from './components/designation-master/designation-master';
import { JobTypeMaster } from './components/job-type-master/job-type-master';
import { ServiceHeadMaster } from './components/service-head-master/service-head-master';
import { ServiceTypeMaster } from './components/service-type-master/service-type-master';
import { JobSourceMaster } from './components/job-source-master/job-source-master';
import { RoleMasterList } from './components/role-master/role-list-master/role-list-master';
import { RoleMaster } from './components/role-master/role-master';
import { BgemployeeMaster } from './components/bgemployee-master/bgemployee-master';
import { BgemployeeMasterList } from './components/bgemployee-master/bgemployee-master-list/bgemployee-master-list';
import { WarrantyJobCardClaim } from './components/warranty-job-card-claim/warranty-job-card-claim';
import { CounterBill } from './components/counter-bill/counter-bill';
import { AddCounterBill } from './components/counter-bill/add-counter-bill/add-counter-bill';
import { CounterBillPrint } from './components/Reports/counter-bill-print/counter-bill-print';
import { RepoBilling } from './components/repo-billing/repo-billing';
import { VehicleOpenStock } from './components/vehicle-open-stock/vehicle-open-stock';
import { VehicleQuotation } from './components/vehicle-quotation/vehicle-quotation';
import { VehicleQuotationListComponent } from './components/vehicle-quotation/vehicle-quotation-list/vehicle-quotation-list';
import { EstimateList } from './components/estimate/estimate-list/estimate-list';
import { Estimate } from './components/estimate/estimate';
import { PartInward } from './components/part-inward/part-inward';
import { PartInwardList } from './components/part-inward/part-inward-list/part-inward-list';
import { BgRoleMasterList } from './components/bg-role-master/bg-role-master-list/bg-role-master-list';
import { BgRoleMaster } from './components/bg-role-master/bg-role-master';
import { DealerCreationManagerList } from './components/dealer-creation/dealer-creation-manager-list/dealer-creation-manager-list';
import { WhoAmI } from './components/who-am-i/who-am-i';
import { WarrantyOrder } from './components/warranty-order/warranty-order';
import { WarrantyOrderList } from './components/warranty-order/warranty-order-list/warranty-order-list';
import { WarrantyInvoice } from './components/warranty-invoice/warranty-invoice';
import { WarrantyInvoiceList } from './components/warranty-invoice/warranty-invoice-list/warranty-invoice-list';
import { UwLineItem } from './components/uw-line-items/uw-line-items';
import { WarrantyClaimList } from './components/warranty-job-card-claim/warranty-claim-list/warranty-claim-list';
import { WarrantyPackaging } from './components/warranty-packaging/warranty-packaging';
import { WarrantyDispatch } from './components/warranty-dispatch/warranty-dispatch';
import { WarrantyDispatchList } from './components/warranty-dispatch/warranty-dispatch-list/warranty-dispatch-list';
import { WarrantyPackagingList } from './components/warranty-packaging/warranty-packaging-list/warranty-packaging-list';
import { DispatchMaster } from './components/dispatch-master/dispatch-master';
import { PartInvoiceDispatch } from './components/part-invoice-dispatch/part-invoice-dispatch';
import { VehicleInvoiceDispatch } from './components/vehicle-invoice-dispatch/vehicle-invoice-dispatch';
import { DealerMenuAccessPage } from './components/dealer-creation/dealer-menu-access-page/dealer-menu-access-page';
import { LocationEditPage } from './components/dealer-creation/dealer-location-edit/dealer-location-edit';
import { WarrantyRegister } from './components/Reports/warranty-register/warranty-register';
import { MenuRight } from './components/menu-right/menu-right';
import { RoleMenuRights } from './components/role-menu-rights/role-menu-rights';
import { StockBillListComponent } from './components/Reports/stock-bill-list/stock-bill-list';
import { StockAdjustment } from './components/stock-adjustment/stock-adjustment';
import { StockAdjustmentReport } from './components/Reports/stock-adjustment-report/stock-adjustment-report';
import { B2BJobcard } from './components/b2b-jobcard/b2b-jobcard';
import { AddB2BJobcard } from './components/b2b-jobcard/add-b2b-jobcard/add-b2b-jobcard';
import {PartsD2D} from './components/parts-d2d/parts-d2d';
import { PartsD2DTransactions } from './components/parts-d2d/parts-d2d-transactions';
const partsPoApprovalGuard: CanActivateFn = () => {
  const storage = inject(StorageService);
  return storage.canViewPartsPoApproval() || inject(Router).createUrlTree(['/']);
};

export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./components/account/login/login').then(m => m.Login) },
  { path: 'forgot-password', loadComponent: () => import('./components/account/forgot-password/forgot-password').then(m => m.ForgotPassword) },
  { path: 'reset-password', loadComponent: () => import('./components/account/reset-password/reset-password').then(m => m.ResetPassword) },
  {
    path: 'employee/tickets',
    redirectTo: 'support/tickets',
    pathMatch: 'full'
  },
  {
    path: '', component: LayoutComponent,
    canActivateChild: [AuthGuard],
    data: { pageTabsWorkspace: true },
    children: [
      // Landing dashboard after login (AuthGuard always allows '/')
      { path: '', pathMatch: 'full', loadComponent: () => import('./components/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'showroom/itemmaster-fg', component: ItemmasterFG, data: [6] },
      { path: 'showroom/form22master', component: Form22master, data: [10] },
      { path: 'workshop/item-master', component: ItemMaster, data: [5] },
      { path: 'dealer-master', component: DealerMaster, data: [4] },
      { path: 'dealer-account-master', component: DealerAccountMaster, data: [128] },
      { path: 'upload', component: DealerMasterBulkDataDipatch, data: [127] },
      { path: 'location-master', component: LocationMasterComponent, data: [3] },
      { path: 'color', data: [2], loadComponent: () => import('./components/color/color').then(m => m.Color) },
      { path: 'api-tracking', data: [7], loadComponent: () => import('./components/api-tracking/api-tracking').then(m => m.ApiTracking) },
      { path: 'battery-capacity-master', data: [8], component: BatteryCapacityMaster },
      { path: 'oemmodel-master', data: [11], component: OemmodelMasterComponent },
      { path: 'kit-creation', data: [24], loadComponent: () => import('./components/kit-creation/kit-creation').then(m => m.KitCreation) },
      { path: 'kit-creation/:id', data: [24], loadComponent: () => import('./components/kit-creation/kit-creation-details/kit-creation-details').then(m => m.KitCreationDetails) },
      { path: 'hsnCode-master', component: HsnCodeMaster, data: [13] },
      { path: 'taxcode-master', component: TaxCodeMasterComponent, data: [14] },
      { path: 'access-control', data: [9], loadComponent: () => import('./components/access-control/access-control').then(m => m.AccessControl) },
      { path: 'agreegate-tax-code-master', component: AgreegateTaxCodeMaster, data: [12] },
      { path: 'hsnwisetaxcode', component: Hsnwisetaxcode, data: [16] },
      { path: 'lotinspection', component: Lotinspection, data: [18] },
      { path: 'lot-inspection-details/:invoiceNo', component: LotInspectionDetails, data: [18] },
      { path: 'receipt-entry', component: ReceiptEntry, data: [19] },
      { path: 'receipt-entry/add', component: AddReceiptEntry, data: [19] },
      { path: 'receipt-entry/edit/:id', component: AddReceiptEntry, data: [19] },
      { path: 'vehicle-sale-bill/edit/:id', component: AddVehicleSaleBill, data: [27] },
      { path: 'vehicle-sale-bill/add', component: AddVehicleSaleBill, data: [27] },
      { path: 'vehicle-sale-bill', component: VehicleSaleBill, data: [27] },
      { path: 'new-vehicles-warranty', data: [165], loadComponent: () => import('./components/vehicles/new-vehicles-warranty/new-vehicles-warranty').then(m => m.NewVehiclesWarrantyComponent) },
      // B2B Job Card (JobCardScanner database) - MenuMaster 160
      { path: 'b2bjobcards', component: B2BJobcard, data: [160] },
      { path: 'b2bjobcards/add', component: AddB2BJobcard, data: [160] },
      { path: 'b2bjobcards/:id', component: AddB2BJobcard, data: [160] },
      { path: 'b2b-jobcard', redirectTo: 'b2bjobcards', pathMatch: 'full' },
      // 19.12.2026 B2B Repair Bills / Material Transfers (JobCardScanner, read-only) - MenuMaster 180 / 181
      { path: 'b2b-repair-bill-list', data: [180], loadComponent: () => import('./components/b2b-docs/b2b-repair-bill-list').then(m => m.B2BRepairBillList) },
      { path: 'b2b-material-transfer', data: [181], loadComponent: () => import('./components/b2b-docs/b2b-material-transfer-list').then(m => m.B2BMaterialTransferList) },
      { path: 'add-vehicle-sale-bill/delivery-certificate/:id', data: [22], loadComponent: () => import('./components/Reports/delivery-certificate/delivery-certificate').then(m => m.DeliveryCertificate) },
      { path: 'add-vehicle-sale-bill/performaInvoice/:saleBillNo', component: PerformaInvoice, data: [27] },
      { path: 'chassis-search', data: [39], loadComponent: () => import('../app/components/chassis-search/chassis-search').then(m => m.ChassisSearch) },
      { path: 'proforma-invoice', component: ProformaInvoice, data: [22] },
      { path: 'form22-certificate/:saleBillId/:chassisNo', component: Form22Certificate, data: [22] },
      { path: 'delivery-checkList/:saleBillId', component: DeliveryChecklist, data: [22] },
      { path: 'delivery-slip', component: DeliverySlip, data: [22] },
      { path: 'sale-Letter/:saleBillNo', component: SaleLetter, data: [22] },

      { path: 'oemmodel-warranty', component: OemmodelWarranty, data: [34] },
      { path: 'oemmodel-warranty/add', component: AddOemmodelWarranty, data: [34] },
      { path: 'oemmodel-warranty/edit/:id', component: AddOemmodelWarranty, data: [34] },
      { path: 'customer-ledger', data: [20], loadComponent: () => import('./components/customer-ledger/customer-ledger-list/customer-ledger-list').then(m => m.CustomerLedgerList) },
      { path: 'customer-ledger/:id', data: [20], loadComponent: () => import('./components/customer-ledger/customer-ledger').then(m => m.CustomerLedger) },
      { path: 'dealer-ledger', data: [0], loadComponent: () => import('./components/dealer-ledger/dealer-ledger').then(m => m.DealerLedger) },
      { path: 'delivery-certificate', data: [22], loadComponent: () => import('./components/Reports/delivery-certificate/delivery-certificate').then(m => m.DeliveryCertificate) },
      { path: 'stock-report', data: [41], loadComponent: () => import('./components/stock-reports/stock-report').then(m => m.StockReportComponent) },
      { path: 'add-local-parts', data: [153], loadComponent: () => import('./components/local-parts/add-local-parts').then(m => m.AddLocalParts) },
      { path: 'workshop/add-local-parts', data: [153], loadComponent: () => import('./components/local-parts/add-local-parts').then(m => m.AddLocalParts) },
      { path: 'add-local-parts-transactions', data: [153], loadComponent: () => import('./components/local-parts/local-parts-transactions').then(m => m.LocalPartsTransactions) },
      { path: 'job-card-report', data: [42], loadComponent: () => import('./components/Reports/job-report/job-report').then(m => m.JobReportComponent) },
      { path: 'job-card', component: JobCard, data: [23] },
      // 29.12.2026 B2B job card made in DMS (same form, InwardType B2B, B2B Job Card rights 160)
      { path: 'job-card-addForm/b2b', component: JobCardAddForm, data: [160] },
      { path: 'job-card-addForm/:test', component: JobCardAddForm, data: [23] },
      { path: 'vehicle-po', component: VehiclePO, data: [17] },
      { path: 'vehicle-po/:ponumber', component: VehiclePO, data: [17] },
      { path: 'vehicle-po-list', component: VehiclePoList, data: [17] },
      { path: 'parts-po-list', component: PartsPoList, data: [33] },
      { path: 'parts-po', component: PartsPo, data: [33] },
      { path: 'parts-po/:ponumber', component: PartsPo, data: [33] },
      {
        path: 'parts-po-approval/:ponumber',
        component: PartsPo,
        data: { menuId: 193, approvalMode: true },
        canActivate: [partsPoApprovalGuard]
      },
      {
        path: 'parts-po-approval',
        component: PartsPoApproval,
        data: [193],
        canActivate: [partsPoApprovalGuard]
      },
      { path: 'prefix', data: [26], loadComponent: () => import('./components/prefix-master/prefix-master').then(m => m.PrefixMaster) },
      { path: 'prefix/:id', data: [26], loadComponent: () => import('./components/prefix-master/prefix-master-details/prefix-master-details').then(m => m.PrefixMasterDetails) },
      { path: 'material-transfer', data: [29], loadComponent: () => import('./components/material-transfer/material-transfer').then(m => m.MaterialTransfer) },
      { path: 'material-transfer/add', data: [29], loadComponent: () => import('./components/material-transfer/material-transfer-detail/material-transfer-detail').then(m => m.MaterialTransferDetail) },
      { path: 'material-transfer/:id', data: [29], loadComponent: () => import('./components/material-transfer/material-transfer-detail/material-transfer-detail').then(m => m.MaterialTransferDetail) },
      { path: 'city-master', component: CityMaster, data: [35] },
      { path: 'city-master/add', component: AddCityMaster, data: [35] },
      { path: 'city-master/edit/:id', component: AddCityMaster, data: [35] },
      { path: 'pdiChecklistmaster', component: PdiChecklistmaster, data: [38] },
      { path: 'extended-battery-warranty', data: [37], loadComponent: () => import('../app/components/extended-battery-warranty/extended-battery-warranty-list/extended-battery-warranty-list').then(m => m.ExtendedBatteryWarrantyList) },
      { path: 'extended-battery-warranty/:id', data: [37], loadComponent: () => import('../app/components/extended-battery-warranty/extended-battery-warranty').then(m => m.ExtendedBatteryWarranty) },
      { path: 'modelwise-service-schedule', component: ModelwiseServiceSchedule, data: [36] },
      { path: 'ffir', component: FFIR, data: [40] },
      { path: 'ffir/:id', component: FFIR, data: [40] },
      { path: 'ffir-b2b/:id', component: FFIR, data: [160] },
      { path: 'ffirlisting', component: Ffirlisting, data: [40] },
      { path: 'ffir-print/:id', data: [40], loadComponent: () => import('./components/ffir/ffir-print/ffir-print').then(m => m.FFIRPrint) },
      { path: 'ffir-verification', data: [161], loadComponent: () => import('./components/ffir/ffir-verification/ffir-verification').then(m => m.FFIRVerification) },
      { path: 'ffir-report', data: [162], loadComponent: () => import('./components/Reports/ffir-report/ffir-report').then(m => m.FFIRReport) },
      { path: 'repair-bill', component: RepairBill, data: [51] },
      { path: 'repair-bill-list', component: RepairBillList, data: [51] },
      { path: 'repair-bill/:id', component: RepairBill, data: [51] },
      { path: 'labour-master-import', component: LabourMaster, data: [54] },
      { path: 'labour-rate-master', component: LabourRateMaster, data: [55] },

      { path: 'employee', data: [49], component: EmployeeMasterList },
      { path: 'employee/add', component: EmployeeMasterComponent, data: [49] },
      { path: 'employee/edit/:id', component: EmployeeMasterComponent, data: [49] },

      { path: 'bgemployee-master', component: BgemployeeMasterList, data: [76] },
      { path: 'bgemployee-master/add', component: BgemployeeMaster, data: [76] },
      { path: 'bgemployee-master/edit/:id', component: BgemployeeMaster, data: [76] },

      { path: 'hsrp-order', component: HSRPOrder, data: [48] },
      { path: 'hsrp-order/:id', component: HSRPOrder, data: [48] },
      { path: 'hsrp-order-list', component: HSRPOrderList, data: [48] },
      { path: 'hsrp-inward', component: HsrpInward, data: [48] },



      { path: 'vehicle-sale-report', data: [43], loadComponent: () => import('./components/Reports/vehicle-sale-report/vehicle-sale-report').then(m => m.VehicleSaleReportComponent) },
      { path: 'vehicle-transfer-report', data: [174], loadComponent: () => import('./components/Reports/vehicle-transfer-report/vehicle-transfer-report').then(m => m.VehicleTransferReportComponent) },
      { path: 'vehicle-stocks-report', data: [46], loadComponent: () => import('./components/Reports/vehicle-stock-report/vehicle-stock-report').then(m => m.VehicleStockReportComponent) },
      { path: 'po-tracking-report', data: [47], loadComponent: () => import('./components/Reports/po-tracking-report/po-tracking-report').then(m => m.POTrackingReportComponent) },
      { path: 'parts-dispatch-report', data: [50], loadComponent: () => import('./components/Reports/parts-dispatch-report/parts-dispatch-report').then(m => m.PartsDispatchReport) },
      { path: 'part-dispatch-kit-report', data: [52], loadComponent: () => import('./components/Reports/part-dispatch-kit-report/part-dispatch-kit-report').then(m => m.PartDispatchKitReport) },
      { path: 'vehicle-sale-d2d-report', data: [61], loadComponent: () => import('./components/Reports/vehicle-sale-d2d-report/vehicle-sale-d2d-report').then(m => m.VehicleSaleD2dReport) },
      { path: 'total-sale-dealer-wise', data: [81], loadComponent: () => import('./components/Reports/total-sale-report/total-sale-report').then(m => m.TotalSaleDealerWiseComponent) },

      { path: 'model-wise-variant-stock', data: [86], loadComponent: () => import('./components/Reports/model-wise-variant-report/model-wise-variant-report').then(m => m.ModelWiseVariantStockComponent) },
      { path: 'comparison-report', data: [90], loadComponent: () => import('./components/Reports/comparision-report/comparision-report').then(m => m.ComparisonReportComponent) },
      { path: 'material-transfer-report', data: [91], loadComponent: () => import('./components/Reports/material-transfer-report/material-transfer-report').then(m => m.MaterialTransferReportComponent) },
      { path: 'repair-bill-report', data: [92], loadComponent: () => import('./components/Reports/repair-bill-report/repair-bill-report').then(m => m.RepairBillReportComponent) },
      { path: 'circular', data: [53], loadComponent: () => import('./components/circular/circular').then(m => m.Circular) },

      { path: 'repair-bill-performa/:repairBillId', component: RepairBillPerforma, data: [51] },

      { path: 'repair-bill-invoice/:id', loadComponent: () => import('./components/repair-bill-invoice/repair-bill-invoice').then(m => m.RepairBillInvoiceComponent), data: [51] },

      { path: 'complaint-master', component: ComplaintMaster, data: [56] },

      { path: 'add-vehicle-stock-transfer', component: AddVehicleStockTransfer, data: [57] },
      { path: 'vehicle-stock-transfer', component: VehicleStockTransferList, data: [57] },
      { path: 'vehicle-stock-transfer/edit/:id', component: AddVehicleStockTransfer, data: [57] },

      { path: 'stock-summary-detail', data: [58], loadComponent: () => import('./components/stock-summary-detail/stock-summary-detail').then(m => m.StockSummaryDetail) },
      { path: 'group-master', component: GroupMaster, data: [59] },
      { path: 'term-condition-master', component: TermConditionMaster, data: [60] },
      { path: 'vehicle-sale-d2d-report', data: [61], loadComponent: () => import('./components/Reports/vehicle-sale-d2d-report/vehicle-sale-d2d-report').then(m => m.VehicleSaleD2dReport) },
      // { path: 'vehicle-sale-bill-report', data: [61], loadComponent: () => import('./components/Reports/vehicle-sale-bill-report/vehicle-sale-bill-report').then(m => m.VehicleSaleBillReport) },
      { path: 'vehicle-inward-report', data: [78], loadComponent: () => import('./components/Reports/vehicle-inward-report/vehicle-inward-report').then(m => m.VehicleInwardReport) },
      { path: 'model-wise-sale-report', data: [79], loadComponent: () => import('./components/Reports/model-wise-sale-report/model-wise-sale-report').then(m => m.ModelWiseSaleReportComponent) },
      { path: 'model-wise-current-stock', data: [80], loadComponent: () => import('./components/Reports/model-wise-current-stock/model-wise-current-stock').then(m => m.ModelWiseCurrentStockComponent) },
      { path: 'occupation-master', component: OccupationMaster, data: [62] },
      { path: 'department-master', component: DepartmentMasterList, data: [63] },
      { path: 'department-master/add', component: DepartmentMaster, data: [63] },
      { path: 'department-master/edit/:id', component: DepartmentMaster, data: [63] },
      { path: 'designation-master', component: DesignationMasterList, data: [64] },
      { path: 'designation-master/add', component: DesignationMaster, data: [64] },
      { path: 'designation-master/edit/:id', component: DesignationMaster, data: [64] },
      { path: 'role-master', component: RoleMasterList, data: [75] },
      { path: 'role-master/add', component: RoleMaster, data: [75] },
      { path: 'role-master/edit/:id', component: RoleMaster, data: [75] },
      { path: 'bg-role-master', component: BgRoleMasterList, data: [100] },
      { path: 'bg-role-master/add', component: BgRoleMaster, data: [100] },
      { path: 'bg-role-master/edit/:id', component: BgRoleMaster, data: [100] },
      { path: 'dealer-creation-manager', component: DealerCreationManagerList, data: [101]},
      { path: 'dealer-menu-access/:dealerId', component: DealerMenuAccessPage, data: [101]},
      { path: 'location-edit/:locationId', component: LocationEditPage, data: [101]},
      { path:  'who-am-i', component:WhoAmI, data:[122]},
      { path: 'free-service-claim', data: [66], loadComponent: () => import('./components/free-service-claim/free-service-claim-list/free-service-claim-list').then(m => m.FreeServiceClaimList) },
      { path: 'free-service-claim/:id', data: [66], loadComponent: () => import('./components/free-service-claim/free-service-claim').then(m => m.FreeServiceClaim) },

      { path: 'free-service-rate', data: [67], loadComponent: () => import('./components/free-service-rate/free-service-rate-list/free-service-rate-list').then(m => m.FreeServiceRateList) },
      { path: 'free-service-rate/:id', data: [67], loadComponent: () => import('./components/free-service-rate/free-service-rate').then(m => m.FreeServiceRate) },

      { path: 'job-type-master', component: JobTypeMaster, data: [68] },
      { path: 'service-head-master', component: ServiceHeadMaster, data: [69] },
      { path: 'service-type-master', component: ServiceTypeMaster, data: [70] },
      { path: 'job-source-master', component: JobSourceMaster, data: [71] },
      { path: 'warranty-job-card-claim', component: WarrantyJobCardClaim, data: [74] },
      { path: 'warranty-claim-list', component: WarrantyClaimList, data: [74] },
      { path: 'vehicle-info', component: VehicleInfoUpdate, data: [73] },

      { path: 'counter-bill', component: CounterBill, data: [77] },
      { path: 'counter-bill/edit', component: AddCounterBill, data: [77] },
      { path: 'add-counter-bill', component: AddCounterBill, data: [77] },
      { path: 'print-counter-bill/:id', component: CounterBillPrint, data: [77] },
      { path: 'vehicle-open-stock', component: VehicleOpenStock, data: [89] },
      { path: 'repo-billing', component: RepoBilling, data: [88] },
      { path: 'vehicle-open-stock', component: VehicleOpenStock, data: [89] },
      { path: 'vehicle-quotation', component: VehicleQuotationListComponent, data: [87] },
      { path: 'vehicle-quotation/add', component: VehicleQuotation, data: [87] },
      { path: 'vehicle-quotation/edit/:id', component: VehicleQuotation, data: [87] },
      { path: 'parts-inward', data: [99], component: PartInwardList },
      { path: 'parts-inward/:invoiceNo', data: [99], component: PartInward },
      { path: 'parts-stock-details', data: [93], loadComponent: () => import('./components/Reports/parts-stock-details/parts-stock-details').then(m => m.PartsStockDetails) },
      { path: 'item-ledger', data: [172], loadComponent: () => import('./components/item-ledger/item-ledger').then(m => m.ItemLedger) },
      { path: 'estimate', component: EstimateList, data: [98] },
      { path: 'estimate/add', component: Estimate, data: [98] },
      { path: 'estimate/edit/:id', component: Estimate, data: [98] },
      { path: 'ebw-invoice/:id', data: [106], loadComponent: () => import('./components/ebw-invoice/ebw-invoice').then(m => m.EBWInvoice) },
      { path: 'ebw-invoice', data: [106], loadComponent: () => import('./components/ebw-invoice/ebw-invoice').then(m => m.EBWInvoice) },
      { path: 'ebw-report', data: [111], loadComponent: () => import('./components/ebw-reports/ebw-reports').then(m => m.EBWReports) },
      { path: 'ebw-invoice-list', data: [111], loadComponent: () => import('./components/ebw-invoice-list/ebw-invoice-list').then(m => m.EbwInvoiceList) },
      { path: 'warranty-order', component: WarrantyOrder, data: [112] },
      { path: 'warranty-order-list', component: WarrantyOrderList, data: [112] },
      { path: 'warranty-invoice', component: WarrantyInvoice, data: [113] }, 
      { path: 'warranty-invoice-list', component: WarrantyInvoiceList, data: [113] },
      { path: 'uw-line-item', component: UwLineItem, data: [115] },
      { path: 'warranty-packaging', component: WarrantyPackaging, data: [116] },
      { path: 'warranty-dispatch', component: WarrantyDispatch, data: [129] },
      { path: 'warranty-dispatch/:id', component: WarrantyDispatch, data: [129] },
      { path: 'warranty-dispatch-list', component: WarrantyDispatchList, data: [129] },
      { path: 'warranty-packaging-list', component: WarrantyPackagingList, data: [116]},
      { path: 'dispatch-master', component : DispatchMaster, data: [117]},
      { path: 'part-dispatch-invoice', component : PartInvoiceDispatch, data: [118]},
      { path: 'vehicle-dispatch-invoice', component: VehicleInvoiceDispatch, data:[119]},
      { path: 'warranty-register', component: WarrantyRegister, data:[123] },
      { path: 'menu-right', component: MenuRight, data:[124]},
      // Role-wise Menu Rights (RoleWiseMenuRights) - data:[15] = MenuMaster 'Role Menu Rights'
      { path: 'role-menu-rights', component: RoleMenuRights, data: [15] },
      // 25.12.2026 Employee Rights: SuperAdmin / dealer give each dealer employee his pages and buttons (API checks who may)
      { path: 'employee-rights', data: [189], loadComponent: () => import('./components/employee-rights/employee-rights').then(m => m.EmployeeRights) },
      //{ path: 'role-menu-rights', data: [15], loadComponent: () => import('./components/role-menu-rights/role-menu-rights').then(m => m.RoleMenuRights) }
      { path: 'dealer-analytics', data: [133], loadComponent: () => import('./components/dashboard/dealer-analytics/dealer-analytics').then(m => m.DealerAnalytics) },
      { path: 'sales-analytics', data: [134], loadComponent: () => import('./components/dashboard/sales-analytics/sales-analytics').then(m => m.SalesAnalytics) },
      { path: 'stock-analytics', data: [135], loadComponent: () => import('./components/dashboard/stock-analytics/stock-analytics').then(m => m.StockAnalytics) },
      // Job Card Dashboard (MenuMaster 138, WorkShop) and Account Dashboard (MenuMaster 144, Account) - both under Dashboard (131)
      { path: 'workshop-analytics', data: [138], loadComponent: () => import('./components/dashboard/workshop-analytics/workshop-analytics').then(m => m.WorkshopAnalytics) },
      // 19.12.2026 separate B2C / B2B Job Card dashboards (job cards + Material Transfer + Repair Bill) - MenuMaster 178 / 179
      { path: 'b2c-jobcard-dashboard', data: [178], loadComponent: () => import('./components/dashboard/jobcard-type-dashboard/jobcard-type-dashboard').then(m => m.B2cJobCardDashboard) },
      { path: 'b2b-jobcard-dashboard', data: [179], loadComponent: () => import('./components/dashboard/jobcard-type-dashboard/jobcard-type-dashboard').then(m => m.B2bJobCardDashboard) },
      { path: 'account-dashboard', data: [144], loadComponent: () => import('./components/dashboard/account-analytics/account-analytics').then(m => m.AccountAnalytics) },
      // Cogxim (old DMS) sale register Excel import - MenuMaster 137 (Utility). API allows Admin/SuperAdmin only.
      { path: 'vehicle-sale-import', data: [137], loadComponent: () => import('./components/vehicle-sale-import/vehicle-sale-import').then(m => m.VehicleSaleImport) },
      // Vehicle Dispatch (MenuMaster 139 parent): Cogxim dispatch import (140) + dispatch report (141). SuperAdmin only.
      { path: 'vehicle-dispatch-import', data: [140], loadComponent: () => import('./components/vehicle-dispatch-import/vehicle-dispatch-import').then(m => m.VehicleDispatchImport) },
      { path: 'vehicle-dispatch-report', data: [141], loadComponent: () => import('./components/Reports/vehicle-dispatch-report/vehicle-dispatch-report').then(m => m.VehicleDispatchReportComponent) },
      // Jobcard Servicehistory Excel import -> BAPLDMSvad.dbo.JobCardServiceHistory - MenuMaster 146 (Utility). API allows Admin/SuperAdmin only.
      // Service History 147 follows dealer menu rights (dealer data is API-scoped); Job Data 148 remains Admin/SuperAdmin only.      { path: 'service-history', data: [147], loadComponent: () => import('./components/Reports/service-history/service-history').then(m => m.ServiceHistory) },
      { path: 'line-order-report',data: [149],loadComponent: () => import('./components/Reports/line-order-report/line-order-report').then(m => m.LineOrderReport)},
      { path: 'historical-repair-bill', data: [151], loadComponent: () => import('./components/Historical/historical-repair-bill/historical-repair-bill').then(m => m.HistoricalRepairBill) },
      { path: 'historical-b2b-material-transfer', data: [191], loadComponent: () => import('./components/Historical/historical-b2b-material-transfer/historical-b2b-material-transfer') .then(m => m.HistoricalB2bMaterialTransfer)},
      { path: 'historical-b2b-repair-bill', data: [192], loadComponent: () => import('./components/Historical/historical-b2b-repair-bill/historical-b2b-repair-bill').then(m => m.HistoricalB2bRepairBill)},
      { path: 'historical-b2b-job-report', data: [190], loadComponent: () => import('./components/Historical/historical-b2b-job-report/historical-b2b-job-report').then(m => m.HistoricalB2bJobReport) },
      { path: 'historical-material-transfer', data: [152], loadComponent: () => import('./components/Historical/historical-material-transfer/historical-material-transfer').then(m => m.HistoricalMaterialTransfer) },
      { path: 'stock-aging-movement', data: [182], loadComponent: () => import('./components/Reports/stock-aging-movement/stock-aging-movement').then((m) => m.StockAgingMovement)},
      { path: 'fast-slow-moving-parts',data: [183], loadComponent: () => import('./components/Reports/fast-slow-moving-parts/fast-slow-moving-parts').then((m) => m.FastSlowMovingParts)},
      { path: 'part-dispatch-report', data: [175],  loadComponent: () => import('./components/Reports/part-dispatch-report/part-dispatch-report').then(m => m.PartDispatchReportComponent)},
      { path: 'invoices-deleted', data: [177],  loadComponent: () => import('./components/Reports/deleted-invoices-report/deleted-invoices-report').then(m => m.DeletedInvoicesReportComponent)},
      { path: 'historical-job-report', data: [154], loadComponent: () => import('./components/Historical/historical-job-report/historical-job-report').then(m => m.HistoricalJobReport) },
      { path: 'historical-free-service-claim-report',data: [166],loadComponent: () => import('./components/Historical/historical-free-service-claim-report/historical-free-service-claim-report').then(m => m.HistoricalFreeServiceClaimReportComponent)},     
      { path: 'historical-ebw-report', data: [173], loadComponent: () => import('./components/Historical/historical-ebw-report/historical-ebw-report').then(m => m.HistoricalEbwReport) },
      { path: 'historical-vehicle-warranty', data: [155], loadComponent: () => import('./components/Historical/vehicle-warranty/vehicle-warranty').then(m => m.VehicleWarrantyComponent) },
      { path: 'new-free-service-claim-report',data: [169],loadComponent: () =>import('./components/Reports/new-free-service-claim-report/new-free-service-claim-report').then(m => m.NewFreeServiceClaimReport)},
      { path: 'historical-dealer-invoice-report',data: [171],loadComponent: () =>import('./components/Historical/historical-dealer-invoice-report/historical-dealer-invoice-report').then(m => m.HistoricalDealerInvoiceReportComponent)},
      { path: 'old-service-reminder', data: [167], loadComponent: () => import('./components/Historical/service-reminder/service-reminder').then(m => m.ServiceReminder) },
      { path: 'service-reminder', data: [170], loadComponent: () => import('./components/Historical/service-reminder/service-reminder').then(m => m.ServiceReminder) },
      // 30.11.2026 - Historical > Vehicle Sale (dbo.DMS_VehicleSales). data [0] = any logged-in user can open it (the API
      // limits the data to the user's own dealers). After adding the page in Menu Master, put its SubMenuId here instead of 0.
      { path: 'Historical_Vehicle_Sale_Report', data: [163], loadComponent: () => import('./components/Historical/historical-vehicle-sale/historical-vehicle-sale').then(m => m.HistoricalVehicleSale) },
      {path: 'historical-zero-hours-job-data',data: [157],loadComponent: () =>import('./components/Historical/zero-hours-job-data/zero-hours-job-data').then((m) => m.ZeroHoursJobDataComponent)},
      {path: 'new-zero-hours',data: [159],loadComponent: () =>import('./components/Reports/new-zero-hours/new-zero-hours').then(m => m.NewZeroHoursComponent)},
      { path: 'job-data', data: [148], loadComponent: () => import('./components/Reports/job-data/job-data').then(m => m.JobData) },
      { path: 'jobcard-servicehistory-import', data: [146], loadComponent: () => import('./components/jobcard-servicehistory-import/jobcard-servicehistory-import').then(m => m.JobcardServicehistoryImport) },
      { path: 'stock-adjustment', component: StockAdjustment, data: [85] },   // 25.12.2026 MenuMaster id 85 (136 is Stock Adjustment Report)
      { path: 'stock-bill-list', component: StockBillListComponent, data: [136] },
      { path: 'stock-adjustment-report', component: StockAdjustmentReport, data: [136] },
      { path: 'parts-d2d', data: [156], loadComponent: () => import('./components/parts-d2d/parts-d2d').then(m => m.PartsD2D) },
      { path: 'parts-d2d-transactions', data: [156], loadComponent: () => import('./components/parts-d2d/parts-d2d-transactions').then(m => m.PartsD2DTransactions) },
     { path: 'parts-d2d-report', data: [158], loadComponent: () => import('./components/Reports/parts-d2d-report/parts-d2d-report').then(m => m.PartsD2DReport) },
      { path: 'bg-free-service', data: [145], loadComponent: () => import('./components/bg-free-service/bg-free-service').then(m => m.BgFreeService) },
      { path: 'dc-info', data: [184], loadComponent: () => import('./components/dc-info/dc-info').then(m => m.DcInfo) },
      { path: 'dealer-challan-approval', data: [188], loadComponent: () => import('./components/dealer-challan-approval/dealer-challan-approval').then(m => m.DealerChallanApproval) },
      { path: 'support/tickets', data: [186], loadComponent: () => import('./components/support-tickets/support-tickets').then(m => m.SupportTickets) },
      { path: 'masters/support-category-master', data: [187], loadComponent: () => import('./components/support-ticket-category-master/support-ticket-category-master').then(m => m.SupportTicketCategoryMasterComponent) },
      // 28.12.2026 B2B Priority Master (MenuMaster row from docs/05_job_category_b2b_priority.sql)
      { path: 'b2b-priority-master', data: [194], loadComponent: () => import('./components/b2b-priority-master/b2b-priority-master').then(m => m.B2bPriorityMaster) },
      { path: 'support/category-master', redirectTo: 'masters/support-category-master', pathMatch: 'full' },
    ]
  },
  { path: '**', component: WorkInProgress }
];