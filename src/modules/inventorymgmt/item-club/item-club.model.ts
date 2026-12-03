import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IItemClubMember, IItemClubMemberCreation } from './item-club.interface';

/** inventorymgmt.item_club_member — master–slave product club: member items roll up to a club master (SRD 5.05-5.07). */
@Table({ schema: 'inventorymgmt', tableName: 'item_club_member' })
export class ItemClubMemberModel extends BusinessLineModel<IItemClubMember, IItemClubMemberCreation> implements IItemClubMember {
  @Column({ type: DataType.UUID, allowNull: false })
  declare club_master_item_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare member_item_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare conversion_qty: string;

  @Column({ type: DataType.SMALLINT, allowNull: true })
  declare sort_order: number;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}
