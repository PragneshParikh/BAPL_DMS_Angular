export interface DealerLedgerEntry {
  voucherNo: string;
  voucherDate: string | null;
  particulars: string;
  drAmt: number | null;
  crAmt: number | null;
  closingAmt: number | null;
  branchName: string;
  productGroupName: string;
}

export interface DealerLedgerDealer {
  dealerCode: string;
  dealerName: string;
}
