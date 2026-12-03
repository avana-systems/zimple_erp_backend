export const GST_REGISTRATION_TYPES = ['regular', 'composition', 'sez_unit', 'sez_developer', 'casual', 'non_resident'] as const;

export type GstRegistrationType = (typeof GST_REGISTRATION_TYPES)[number];

/** mastercreations.gst_registration row — one GSTIN per state for a legal entity. */
export interface IGstRegistration {
  business_id: string;
  id: string;
  gst_registration_code: number;
  legal_entity_master_id: string;
  gstin: string;
  state_code: string;
  registration_type: GstRegistrationType;
  einvoice_enabled: boolean;
  ewaybill_enabled: boolean;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IGstRegistrationCreation = Pick<
  IGstRegistration,
  'business_id' | 'gst_registration_code' | 'legal_entity_master_id' | 'gstin' | 'state_code' | 'effective_from'
> &
  Partial<Pick<IGstRegistration, 'registration_type' | 'einvoice_enabled' | 'ewaybill_enabled' | 'effective_to' | 'created_by'>>;
