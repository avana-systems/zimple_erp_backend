/** mastercreations.legal_entity_master row — a company with its own books and PAN. */
export interface ILegalEntityMaster {
  business_id: string;
  id: string;
  legal_entity_master_code: number;
  legal_name: string;
  trade_name: string | null;
  pan: string | null;
  cin: string | null;
  constitution_of_business: ConstitutionOfBusiness | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ILegalEntityMasterCreation = Pick<ILegalEntityMaster, 'business_id' | 'legal_entity_master_code' | 'legal_name'> &
  Partial<Pick<ILegalEntityMaster, 'trade_name' | 'pan' | 'cin' | 'constitution_of_business' | 'is_active' | 'created_by'>>;

/** Constitution of business, as on the GST registration (Business Details screen). */
export const CONSTITUTIONS_OF_BUSINESS = [
  { value: 'sole_proprietorship', label: 'Sole Proprietorship' },
  { value: 'partnership', label: 'Partnership Firm' },
  { value: 'llp', label: 'Limited Liability Partnership (LLP)' },
  { value: 'private_limited', label: 'Private Limited Company' },
  { value: 'public_limited', label: 'Public Limited Company' },
  { value: 'opc', label: 'One Person Company (OPC)' },
  { value: 'huf', label: 'Hindu Undivided Family (HUF)' },
  { value: 'trust_society', label: 'Trust / Society' },
  { value: 'other', label: 'Other' },
] as const;

export type ConstitutionOfBusiness = (typeof CONSTITUTIONS_OF_BUSINESS)[number]['value'];
export const CONSTITUTION_VALUES = CONSTITUTIONS_OF_BUSINESS.map((c) => c.value);
