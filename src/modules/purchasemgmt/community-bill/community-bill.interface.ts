/** purchasemgmt.community_bill_share — a sales bill shared by code / QR so the buyer can import it as a purchase (Community Bill Sharing). */
export interface ICommunityBillShare {
  business_id: string;
  id: string;
  share_code: string;
  sales_register_id: string;
  seller_gstin: string | null;
  buyer_gstin: string | null;
  payload: Record<string, unknown>;
  expires_at: Date | null;
  status: string;
  imported_by_business_id: string | null;
  imported_purchase_invoice_id: string | null;
  imported_at: Date | null;
  created_at: Date;
  created_by: string | null;
}

export type ICommunityBillShareCreation = Partial<ICommunityBillShare> & Pick<ICommunityBillShare, 'business_id'>;

/** purchasemgmt.community_item_mapping — remembers which of our items a supplier's product maps to. */
export interface ICommunityItemMapping {
  business_id: string;
  id: string;
  supplier_gstin: string;
  supplier_item_key: string;
  item_master_id: string;
  created_at: Date;
  updated_at: Date;
}

export type ICommunityItemMappingCreation = Partial<ICommunityItemMapping> & Pick<ICommunityItemMapping, 'business_id'>;
