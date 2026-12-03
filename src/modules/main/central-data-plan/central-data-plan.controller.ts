import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/auth/decorators';
import { CentralDataPlanService } from './central-data-plan.service';

/** Subscription Plan Selection page. */
@ApiTags('Main · Central data')
@Public()
@Controller('central-data/plans')
export class CentralDataPlanController {
  constructor(private readonly plans: CentralDataPlanService) {}

  @Get()
  @ApiOperation({ summary: 'Public plans, in display order' })
  list() {
    return this.plans.listPublic();
  }

  @Get(':planCode')
  @ApiOperation({ summary: 'One plan by plan_code' })
  get(@Param('planCode') planCode: string) {
    return this.plans.getActiveByCode(planCode);
  }
}
