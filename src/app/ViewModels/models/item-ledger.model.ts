export interface ItemLedgerEntry {
  id: number;
  transactionDate: string;
  itemCode: string;
  itemDescription: string;
  description: string;
  type: string;
  documentNumber: string | null;
  dealerCode: string | null;
  locationCode: string | null;
  locationName: string | null;
  inwards: number;
  outwards: number;
  balance: number;
  itemRate: number;
  mrp: number;
}

export interface ItemLedgerItemOption {
  itemCode: string;
  itemDescription: string;
}

export interface ItemLedgerLocationOption {
  loccode: string;
  locname: string;
  dealercode: string;
  locareaidno: number;
}
