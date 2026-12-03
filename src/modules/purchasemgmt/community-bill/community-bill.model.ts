import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ICommunityBillShare, ICommunityBillShareCreation, ICommunityItemMapping, ICommunityItemMappingCreation } from './community-bill.interface';

/** purchasemgmt.community_bill_share — a sales bill shared by code / QR so the buyer can import it as a purchase (Community Bill Sharing). */
@Table({ schema: 'purchasemgmt', tableName: 'community_bill_share', updatedAt: false })
export class CommunityBillShareModel extends Model<ICommunityBillShare, ICommunityBillShareCreation> implements ICommunityBillShare {
  @PrimaryKey
  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, allowNull: true })
  declare id: string;

  @Column({ type: DataType.STRING(16), allowNull: false })
  declare share_code: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_register_id: string;

  @Column({ type: DataType.CHAR(15), allowNull: true })
  declare seller_gstin: string | null;

  @Column({ type: DataType.CHAR(15), allowNull: true })
  declare buyer_gstin: string | null;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;

  @Column({ type: DataType.DATE, allowNull: true })
  declare expires_at: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare imported_by_business_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare imported_purchase_invoice_id: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare imported_at: Date | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}

/** purchasemgmt.community_item_mapping — remembers which of our items a supplier's product maps to. */
@Table({ schema: 'purchasemgmt', tableName: 'community_item_mapping' })
export class CommunityItemMappingModel extends BusinessLineModel<ICommunityItemMapping, ICommunityItemMappingCreation> implements ICommunityItemMapping {
  @Column({ type: DataType.CHAR(15), allowNull: false })
  declare supplier_gstin: string;

  @Column({ type: DataType.STRING(120), allowNull: false })
  declare supplier_item_key: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;
}
