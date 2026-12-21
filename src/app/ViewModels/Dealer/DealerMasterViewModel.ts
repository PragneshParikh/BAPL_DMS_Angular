export interface DealerMasterViewModel {
  id: number;
  compname: string;
  compcode: string;
  adress1: string;
  adress2: string;
  city: string;
  state: string;
  pin: string;
  pan: string;
  phoneOff?: string;
  mobile: string;
  email: string;
  contactperson: string;
  regDate: string;
  tradCert?: string;
  compgstinNo?: string;
  tradeCert: string;
  brandName?: string;
  compImage?: string;
  dealercode: string;
  erpPartyCode?: string | null;
  areaofficeid: number;
  cinNo?: string;
  vatNo?: string;
  isTcs: boolean;
  tcsPercent: number;
  fameiiCode?: string;
  ceditLimit: number;
  regAddress?: string;
  b2b: boolean;
  isActive: boolean;
  slNo?: number;
  selected?: boolean;
}


