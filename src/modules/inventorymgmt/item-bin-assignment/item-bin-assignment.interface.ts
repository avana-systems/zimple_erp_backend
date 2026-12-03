/** inventorymgmt.item_bin_assignment — which bins an item is stored in at a location. */
export interface IItemBinAssignment {
  business_id: string;
  id: string;
  item_master_id: string;
  location_master_id: string;
  bin_location_id: string;
  is_default: boolean;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IItemBinAssignmentCreation = Partial<IItemBinAssignment> & Pick<IItemBinAssignment, 'business_id'>;
