import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { BaseSessionService } from '../../../common/auth/base-session.service';
import { CurrentUser, EmployeeAllowed, Public } from '../../../common/auth/decorators';
import { ReqMeta, RequestMeta } from '../../../common/auth/request-meta';
import { EmployeeSessionService } from '../employee-session/employee-session.service';
import { RefreshTokenDto } from './owner-session.dto';
import { OwnerSessionService } from './owner-session.service';

/** Token refresh and sign-out for owners and employees; device management for owners. */
@ApiTags('Auth · Sessions')
@Controller()
export class OwnerSessionController {
  constructor(
    private readonly ownerSessions: OwnerSessionService,
    private readonly employeeSessions: EmployeeSessionService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('auth/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange a refresh token (owner or employee) for a new token pair (rotating)' })
  refresh(@Body() dto: RefreshTokenDto, @ReqMeta() meta: RequestMeta) {
    const store = this.employeeSessions.ownsRefreshToken(dto.refresh_token) ? this.employeeSessions : this.ownerSessions;

    return store.refresh(dto.refresh_token, meta);
  }

  @ApiBearerAuth()
  @EmployeeAllowed()
  @Post('auth/logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out this device' })
  logout(@CurrentUser() user: AuthUser) {
    return this.storeFor(user).logout(user);
  }

  @ApiBearerAuth()
  @EmployeeAllowed()
  @Post('auth/logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign out every device' })
  logoutAll(@CurrentUser() user: AuthUser) {
    return this.storeFor(user).logoutAll(user);
  }

  @ApiBearerAuth()
  @Get('me/sessions')
  @ApiOperation({ summary: 'Active sessions / devices of the owner' })
  list(@CurrentUser() user: OwnerAuthUser) {
    return this.ownerSessions.listFor(user.ownerId, user.sessionId);
  }

  @ApiBearerAuth()
  @Delete('me/sessions/:id')
  @ApiOperation({ summary: 'Sign out one device' })
  revoke(@CurrentUser() user: OwnerAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ownerSessions.revokeOwn(user.ownerId, id);
  }

  private storeFor(user: AuthUser): BaseSessionService {
    return user.principal === 'employee' ? this.employeeSessions : this.ownerSessions;
  }
}
