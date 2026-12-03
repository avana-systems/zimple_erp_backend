import { Injectable, OnModuleInit } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { BusinessSeedRegistry } from '../../common/business-seed/business-seed.registry';

/** Copies natures of group and account groups from central data into a newly registered business. */
@Injectable()
export class AccountsDefaultsSeeder implements OnModuleInit {
  constructor(
    private readonly registry: BusinessSeedRegistry,
    private readonly sequelize: Sequelize,
  ) {}

  onModuleInit() {
    this.registry.register('accounts groups', async (businessId, actorId, transaction) => {
      await this.sequelize.query(
        `INSERT INTO accounts.nature_of_group (business_id, nog_code, nog_name, nog_symbol, nog_operator, created_by)
         SELECT $1, nog_code, nog_name, nog_symbol, nog_operator, $2 FROM main.central_data_nature_of_group WHERE is_active`,
        { bind: [businessId, actorId], transaction },
      );
      await this.sequelize.query(
        `INSERT INTO accounts.accounts_group (business_id, acc_grp_code, acc_grp_name, acc_grp_key, nature_of_group_id, is_system, created_by)
         SELECT $1, g.acc_grp_code, g.acc_grp_name, g.acc_grp_key, n.id, true, $2
           FROM main.central_data_accounts_group g
           JOIN accounts.nature_of_group n ON n.business_id = $1 AND n.nog_code = g.nog_code
          WHERE g.is_active`,
        { bind: [businessId, actorId], transaction },
      );
    });
  }
}
