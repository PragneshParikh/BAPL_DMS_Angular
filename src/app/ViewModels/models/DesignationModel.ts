export const DesignationApplicability = {
  BGEmployee: 'BGEmployee',
  DealerEmployee: 'DealerEmployee',
  Both: 'Both'
} as const;

export type DesignationApplicability =
  typeof DesignationApplicability[keyof typeof DesignationApplicability];

export interface DesignationModel {
  designationId: number;
  abbreviation?: string | null;   // was designationCode
  designationName: string;
  departmentId?: number | null;
  departmentName?: string | null;
  applicableTo: DesignationApplicability;
  isActive: boolean;
  createdBy?: string | null;
  createdDate?: string;
  modifiedBy?: string | null;
  modifiedDate?: string | null;
}