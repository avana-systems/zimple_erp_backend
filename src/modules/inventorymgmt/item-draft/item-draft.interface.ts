/** inventorymgmt.item_draft row — an item form saved with "Save Draft" (not validated). */
export interface IItemDraft {
  business_id: string;
  id: string;
  item_master_id: string | null;
  draft_title: string | null;
  payload: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string | null;
}

export type IItemDraftCreation = Pick<IItemDraft, 'business_id' | 'payload' | 'created_by'> & Partial<Pick<IItemDraft, 'item_master_id' | 'draft_title'>>;
