export interface VehicleStockTransferFilter {
  fromDate?: string;
  toDate?: string;
  issuingLocation?: string;
  receivingLocation?: string;
  dealerCode?: string;
  search?: string;
}

export interface VehicleStockTransferDetail {
  id?: number;
  chassisNo: string;
  itemCode: string;
  itemRate?: number;
  modelName?: string;
  colour?: string;
  mfgYear?: number | null;
  keyNo?: string;
  motorNo?: string;
  batteryMake?: string;
  batteryNo?: string;
  batteryCapacity?: string;
  charger?: string;
  controller?: string;
  margin?: number | null;
  itemAmount?: number | null;
  fameII?: number | null;
}

export interface VehicleStockTransferListItem {
  id?: number;
  dealerCode?: string;
  transferNo?: string;
  transferDate?: string;
  issuingLocationName?: string;
  issuingStaffName?: string;
  receivingLocationName?: string;
  receivingStaffName?: string;
  transferTotal?: number;
  remarks?: string | null;
  vehicleStockTransferDetailsViewModel?: VehicleStockTransferDetail[] | null;
}