import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Transaction } from 'sequelize';

export type BusinessSeeder = (businessId: string, actorId: string, transaction: Transaction) => Promise<void>;

/**
 * Feature modules register here (in onModuleInit) how to fill their per-business masters from central data.
 * Business registration runs every seeder inside its own transaction, in registration order.
 */
@Injectable()
export class BusinessSeedRegistry {
  private readonly logger = new Logger(BusinessSeedRegistry.name);
  private readonly seeders: { name: string; run: BusinessSeeder }[] = [];

  register(name: string, run: BusinessSeeder): void {
    this.seeders.push({ name, run });
  }

  async seedAll(businessId: string, actorId: string, transaction: Transaction): Promise<string[]> {
    for (const seeder of this.seeders) await seeder.run(businessId, actorId, transaction);

    this.logger.log(`Seeded business ${businessId}: ${this.seeders.map((s) => s.name).join(', ')}`);

    return this.seeders.map((s) => s.name);
  }
}

@Global()
@Module({ providers: [BusinessSeedRegistry], exports: [BusinessSeedRegistry] })
export class BusinessSeedModule {}
