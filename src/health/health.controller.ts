import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Sequelize } from 'sequelize-typescript';
import { Public } from '../common/auth/decorators';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly sequelize: Sequelize) {}

  @Get()
  @ApiOperation({ summary: 'Liveness + database connectivity' })
  async check() {
    try {
      await this.sequelize.authenticate();
    } catch {
      throw new ServiceUnavailableException('Database unreachable');
    }

    return { status: 'ok', database: 'up', uptime: process.uptime() };
  }
}
