import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EmployeeAllowed } from '../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../common/decorators/api-envelope.decorator';
import { ExternalLookupService } from './external-lookup.service';

@ApiTags('Lookups · Pincode')
@ApiBearerAuth()
@Controller('pincodes')
export class ExternalLookupController {
  constructor(private readonly lookups: ExternalLookupService) {}

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @EmployeeAllowed()
  @Get(':pincode')
  @ApiOperation({
    summary: 'Pincode → postal area, city and state, to auto-fill address forms',
    description: 'configured=false means no pincode provider is connected yet: the form should let the user type the fields.',
  })
  @ApiParam({ name: 'pincode', example: '110001' })
  @ApiDataResponse(200, 'Lookup result', {
    configured: true,
    provider: 'india-post',
    details: { pincode: '110001', district: 'Delhi - Central', city: 'New Delhi', state_name: 'Delhi', state_code: '07', post_offices: ['Connaught Place'] },
  })
  @ApiErrorResponse(400, ['PINCODE_INVALID'], { message: 'Pincode must be 6 digits', details: { code: 'PINCODE_INVALID', field: 'pincode' } })
  pincode(@Param('pincode') pincode: string) {
    return this.lookups.pincode(pincode);
  }
}
