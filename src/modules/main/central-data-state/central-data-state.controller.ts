import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/auth/decorators';
import { CentralDataStateService } from './central-data-state.service';

@ApiTags('Main · Central data')
@Public()
@Controller('central-data/states')
export class CentralDataStateController {
  constructor(private readonly states: CentralDataStateService) {}

  @Get()
  @ApiOperation({ summary: 'GST states and union territories with their 2-digit codes' })
  list() {
    return this.states.list();
  }
}
