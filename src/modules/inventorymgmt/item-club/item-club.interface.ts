/** inventorymgmt.item_club_member — master–slave product club: member items roll up to a club master (SRD 5.05-5.07). */
export interface IItemClubMember {
  business_id: string;
  id: string;
  club_master_item_id: string;
  member_item_id: string;
  conversion_qty: string;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
}

export type IItemClubMemberCreation = Partial<IItemClubMember> & Pick<IItemClubMember, 'business_id'>;
