import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  DEFAULT_ANNIVERSARY_MESSAGE,
  DEFAULT_BIRTHDAY_MESSAGE,
  ICustomerCampaignSetting,
  ICustomerCampaignSettingCreation,
} from './customer-campaign.interface';

/** customermgmt.customer_campaign_setting — which automatic WhatsApp messages go out, and their wording (one row per business). */
@Table({ schema: 'customermgmt', tableName: 'customer_campaign_setting', version: true })
export class CustomerCampaignSettingModel
  extends BusinessBaseModel<ICustomerCampaignSetting, ICustomerCampaignSettingCreation>
  implements ICustomerCampaignSetting
{
  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare birthday_enabled: boolean;

  @Default(DEFAULT_BIRTHDAY_MESSAGE)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare birthday_message: string;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare anniversary_enabled: boolean;

  @Default(3)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare anniversary_days_before: number;

  @Default(DEFAULT_ANNIVERSARY_MESSAGE)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare anniversary_message: string;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare monthly_statement_enabled: boolean;

  declare version: number;
}
