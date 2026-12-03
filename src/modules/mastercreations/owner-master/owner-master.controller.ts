import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser } from '../../../common/auth/decorators';
import { ChangePasswordDto, UpdateOwnerProfileDto } from './owner-master.dto';
import { OwnerMasterService } from './owner-master.service';

/** Owner profile & account security. Device/session management lives in OwnerSessionController. */
@ApiTags('Mastercreations · Owner profile')
@ApiBearerAuth()
@Controller('me')
export class OwnerMasterController {
  constructor(private readonly owners: OwnerMasterService) {}

  @Get()
  @ApiOperation({ summary: 'Signed-in owner, security summary and active business' })
  me(@CurrentUser() user: OwnerAuthUser) {
    return this.owners.me(user);
  }

  @Patch()
  @ApiOperation({ summary: 'Update owner profile (name, WhatsApp, address)' })
  update(@CurrentUser() user: OwnerAuthUser, @Body() dto: UpdateOwnerProfileDto) {
    return this.owners.updateProfile(user, dto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password (signs out other devices by default)' })
  changePassword(@CurrentUser() user: OwnerAuthUser, @Body() dto: ChangePasswordDto) {
    return this.owners.changePassword(user, dto);
  }
}
