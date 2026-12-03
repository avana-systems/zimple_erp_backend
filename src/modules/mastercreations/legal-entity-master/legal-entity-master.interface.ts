/** mastercreations.legal_entity_master row — a company with its own books and PAN. */
export interface ILegalEntityMaster {
  business_id: string;
  id: string;
  legal_entity_master_code: number;
  legal_name: string;
  trade_name: string | null;
  pan: string | null;
  cin: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ILegalEntityMasterCreation = Pick<ILegalEntityMaster, 'business_id' | 'legal_entity_master_code' | 'legal_name'> &
  Partial<Pick<ILegalEntityMaster, 'trade_name' | 'pan' | 'cin' | 'is_active' | 'created_by'>>;
