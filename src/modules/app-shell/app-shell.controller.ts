import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { CurrentUser, EmployeeAllowed, RequireBusiness } from '../../common/auth/decorators';
import { PostingContextService } from '../inventorymgmt/stock-register/posting-context.service';
import { PosService } from '../salesmgmt/sales-register/pos.service';

export class AppShellQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Location picked in the header ("Connaught Place Main Warehouse")' })
  @IsUUID()
  location_master_id!: string;
}

/** The strip every screen shows around its content (header + footer), for screens with no entry context of their own (registers). */
@ApiTags('App shell')
@Controller('app-shell')
export class AppShellController {
  constructor(
    private readonly pos: PosService,
    private readonly posting: PostingContextService,
  ) {}

  @Get('header')
  @EmployeeAllowed()
  @RequireBusiness()
  @ApiOperation({
    summary: 'Header / footer strip: location + GSTIN, FY + quarter, GSTN Active, e-way / e-invoice flags and IRP link ("E-Way Bill & E-Invoice Synced"), operator + role',
  })
  async header(@CurrentUser() user: BusinessAuthUser, @Query() query: AppShellQueryDto) {
    const location = await this.posting.location(user.businessId, query.location_master_id);

    return {
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, gstin: location.gstin },
      ...(await this.pos.screenHeader(user, location)),
    };
  }
}
