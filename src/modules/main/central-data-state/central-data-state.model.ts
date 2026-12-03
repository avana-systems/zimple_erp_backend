import { Column, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { ICentralDataState } from './central-data-state.interface';

/** main.central_data_state — GST state codes (29 = Karnataka). Seeded, read-only. */
@Table({ schema: 'main', tableName: 'central_data_state', timestamps: false })
export class CentralDataStateModel extends Model<ICentralDataState> implements ICentralDataState {
  @PrimaryKey
  @Column(DataType.CHAR(2))
  declare state_code: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare state_name: string;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_union_territory: boolean;
}
