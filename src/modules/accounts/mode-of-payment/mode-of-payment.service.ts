import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { ModeOfPaymentModel } from './mode-of-payment.model';

@Injectable()
export class ModeOfPaymentService extends BusinessMasterCrudService {
  protected readonly table = 'accounts.mode_of_payment' as const;
  protected readonly codeColumn = 'mop_code';
  protected readonly nameColumn = 'mop_name';
  protected readonly label = 'Mode of payment';

  constructor(@InjectModel(ModeOfPaymentModel) model: typeof ModeOfPaymentModel, sequelize: Sequelize) {
    super(model, sequelize);
  }
}
