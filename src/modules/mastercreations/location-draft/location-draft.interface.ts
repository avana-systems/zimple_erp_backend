/** mastercreations.location_draft row — a branch form saved with "Save as Draft" (not validated). */
export interface ILocationDraft {
  business_id: string;
  id: string;
  location_master_id: string | null;
  draft_title: string | null;
  payload: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string | null;
}

export type ILocationDraftCreation = Pick<ILocationDraft, 'business_id' | 'payload' | 'created_by'> &
  Partial<Pick<ILocationDraft, 'location_master_id' | 'draft_title'>>;
