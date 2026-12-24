export interface DcInfoDealerOption {
  dealerCode: string;
  dealerName: string;
}

export interface DcInfoPartOption {
  partGroupId: number;
  partCode: string;
  description?: string | null;
  rate: number;
  mrp: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
}

export interface DcInfoBattery {
  position?: number | null;
  serialNumber?: string | null;
  make?: string | null;
  capacity?: string | null;
  chemicalType?: string | null;
}

export interface DcInfoComponent {
  position?: number | null;
  componentNumber?: string | null;
}

export interface DcInfoVehicle {
  chassisNo: string;
  registrationNo?: string | null;
  engineNo?: string | null;
  saleDate?: string | null;
  customerName?: string | null;
  customerMobile?: string | null;
  customerAddress?: string | null;
  modelName?: string | null;
  colorName?: string | null;
  batteries: DcInfoBattery[];
  motors: DcInfoComponent[];
  controllers: DcInfoComponent[];
  chargers: DcInfoComponent[];
  converters: DcInfoComponent[];
  soldDealerCode?: string | null;
  soldDealerName?: string | null;
  soldCustomerName?: string | null;
}

export interface DcInfoPartLine extends DcInfoPartOption {
  id: number;
  partDescription: string;
  quantity: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  amount: number;
}

export interface DcInfoHistory {
  id: number;
  partId?: number | null;
  action: string;
  partCode?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
  remarks?: string | null;
  actorName: string;
  createdAt: string;
}

export interface DcInfoSuperAdminOption {
  userId: string;
  email: string;
  displayName: string;
}

export interface DcInfoGlobalVehicle {
  chassisNo?: string | null;
  customerName?: string | null;
  partyName?: string | null;
  mobileNo?: string | null;
  address?: string | null;
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  pin?: string | null;
  registrationNo?: string | null;
  registerNo?: string | null;
  saleDate?: string | null;
  modelName?: string | null;
  colorName?: string | null;
  colourName?: string | null;
  batteryNumber?: string | null;
  battery?: string | null;
  batteryMake?: string | null;
  batteryCapacity?: string | null;
  batteryChemestry?: string | null;
  chargerNumber?: string | null;
  chargerNo?: string | null;
  controllerNo?: string | null;
  converterNo?: string | null;
  converterNumber?: string | null;
  motorNo?: string | null;
}

export function mergeDcInfoGlobalVehicle(
  vehicle: DcInfoVehicle,
  global: DcInfoGlobalVehicle | null,
  fallbackVehicle?: DcInfoVehicle
): DcInfoVehicle {
  const globalData = global ?? {};
  const globalAddress = [
    globalData.address1 || globalData.address,
    globalData.address2,
    globalData.city,
    globalData.state,
    globalData.pin
  ].filter(value => !!value?.trim()).join(', ');
  const batteries = vehicle.batteries?.length
    ? vehicle.batteries
    : (globalData.batteryNumber || globalData.battery)
      ? [{
          position: 1,
          serialNumber: globalData.batteryNumber || globalData.battery,
          make: globalData.batteryMake,
          capacity: globalData.batteryCapacity,
          chemicalType: globalData.batteryChemestry
        }]
      : [];
  const componentList = (current: DcInfoVehicle['chargers'], number?: string | null) =>
    current?.length ? current : number ? [{ position: 1, componentNumber: number }] : [];

  const merged: DcInfoVehicle = {
    ...vehicle,
    chassisNo: globalData.chassisNo || vehicle.chassisNo,
    customerName: vehicle.soldCustomerName || globalData.partyName || globalData.customerName || vehicle.customerName,
    customerMobile: globalData.mobileNo || vehicle.customerMobile,
    customerAddress: globalAddress || globalData.address || vehicle.customerAddress,
    registrationNo: globalData.registerNo || globalData.registrationNo || vehicle.registrationNo,
    saleDate: vehicle.soldDealerName ? vehicle.saleDate : globalData.saleDate || vehicle.saleDate,
    modelName: globalData.modelName || vehicle.modelName,
    colorName: globalData.colourName || globalData.colorName || vehicle.colorName,
    batteries,
    chargers: componentList(vehicle.chargers, globalData.chargerNumber || globalData.chargerNo),
    controllers: componentList(vehicle.controllers, globalData.controllerNo),
    converters: componentList(vehicle.converters, globalData.converterNo || globalData.converterNumber),
    motors: componentList(vehicle.motors, globalData.motorNo)
  };
  return fallbackVehicle ? mergeVehicleFallback(merged, fallbackVehicle) : merged;
}

function mergeVehicleFallback(vehicle: DcInfoVehicle, fallback: DcInfoVehicle): DcInfoVehicle {
  return {
    ...fallback,
    ...vehicle,
    chassisNo: vehicle.chassisNo || fallback.chassisNo,
    registrationNo: vehicle.registrationNo || fallback.registrationNo,
    engineNo: vehicle.engineNo || fallback.engineNo,
    saleDate: vehicle.saleDate || fallback.saleDate,
    customerName: vehicle.customerName || fallback.customerName,
    customerMobile: vehicle.customerMobile || fallback.customerMobile,
    customerAddress: vehicle.customerAddress || fallback.customerAddress,
    modelName: vehicle.modelName || fallback.modelName,
    colorName: vehicle.colorName || fallback.colorName,
    soldDealerCode: vehicle.soldDealerCode || fallback.soldDealerCode,
    soldDealerName: vehicle.soldDealerName || fallback.soldDealerName,
    soldCustomerName: vehicle.soldCustomerName || fallback.soldCustomerName,
    batteries: vehicle.batteries?.length ? vehicle.batteries : fallback.batteries,
    motors: vehicle.motors?.length ? vehicle.motors : fallback.motors,
    controllers: vehicle.controllers?.length ? vehicle.controllers : fallback.controllers,
    chargers: vehicle.chargers?.length ? vehicle.chargers : fallback.chargers,
    converters: vehicle.converters?.length ? vehicle.converters : fallback.converters
  };
}

export interface DcInfoApprovalStep {
  approvalRound: number;
  stepOrder: number;
  approverName: string;
  approverDesignation: string;
  status: string;
  remarks?: string | null;
  decidedAt?: string | null;
}

export interface DcInfoRequest {
  id: number;
  requestNumber: string;
  status: 'PendingSuperAdmin' | 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  dealerCode: string;
  dealerName: string;
  chassisNo: string;
  vehicle: DcInfoVehicle;
  partGroupId: number;
  partCode: string;
  partDescription: string;
  remarks: string;
  createdByName: string;
  createdByDesignation: string;
  currentApproverName?: string | null;
  currentApproverDesignation?: string | null;
  canEdit: boolean;
  canDecide: boolean;
  canManage: boolean;
  canRequestChanges: boolean;
  assignedSuperAdminUserId?: string | null;
  assignedSuperAdminName?: string | null;
  superAdminRemarks?: string | null;
  currentApprovalRound: number;
  createdAt: string;
  approvalSteps: DcInfoApprovalStep[];
  parts: DcInfoPartLine[];
  history: DcInfoHistory[];
  changeRequests: DcInfoChangeRequest[];
}

export function getDcInfoRejectionRemarks(request: DcInfoRequest): string {
  if (request.status !== 'Rejected') return '—';

  const latestRejectedStep = [...(request.approvalSteps ?? [])]
    .filter(step => step.status.toLowerCase() === 'rejected')
    .sort((left, right) =>
      right.approvalRound - left.approvalRound || right.stepOrder - left.stepOrder
    )[0];

  return latestRejectedStep?.remarks?.trim() || '—';
}

export interface DcInfoChangeRequest {
  id: number;
  requestId: number;
  requestNumber: string;
  scope: 'Record' | 'Part';
  partId?: number | null;
  partCode?: string | null;
  action: 'Edit' | 'Delete';
  status: 'Pending' | 'Approved' | 'Rejected';
  reason: string;
  requestedByName: string;
  requestedByEmployeeCode?: string | null;
  requestedByDesignation: string;
  assignedSuperAdminUserId: string;
  assignedSuperAdminName: string;
  requestedAt: string;
  reviewedByName?: string | null;
  reviewRemarks?: string | null;
  reviewedAt?: string | null;
}

export interface CreateDcInfoRequest {
  dealerCode: string;
  chassisNo: string;
  parts: Array<{ id?: number; partGroupId: number; partCode: string; quantity: number }>;
  remarks: string;
}

export interface CreateDcInfoChangeRequest {
  scope: 'Record' | 'Part';
  partId?: number | null;
  action: 'Edit' | 'Delete';
  assignedSuperAdminUserId: string;
  reason: string;
}
