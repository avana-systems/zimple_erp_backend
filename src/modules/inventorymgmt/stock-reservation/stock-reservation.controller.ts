import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { AvailabilityQueryDto, CreateReservationDto, ReservationQueryDto } from './stock-reservation.dto';
import { StockReservationService } from './stock-reservation.service';

@ApiTags('Inventory · Reservations')
@Controller()
export class StockReservationController {
  constructor(private readonly reservations: StockReservationService) {}

  @Get('stock-availability')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'On hand, reserved, quarantined and available per item at a location (SRD 5.34)' })
  availability(@CurrentUser() user: BusinessAuthUser, @Query() query: AvailabilityQueryDto) {
    return this.reservations.availability(user.businessId, query);
  }

  @Get('stock-reservations')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List stock reservations (filter by location, item, source document, status)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ReservationQueryDto) {
    return this.reservations.list(user.businessId, query);
  }

  @Post('stock-reservations')
  @RequirePermission('inventorymgmt.reservation.manage')
  @ApiOperation({ summary: 'Reserve available stock (sales orders reserve automatically)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateReservationDto) {
    return this.reservations.create(user, dto);
  }

  @Post('stock-reservations/:id/release')
  @RequirePermission('inventorymgmt.reservation.manage')
  @ApiOperation({ summary: 'Release an active stock reservation' })
  release(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.reservations.release(user, id);
  }
}
