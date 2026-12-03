import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { EmployeeAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, EmployeeAllowed, Public } from '../../../common/auth/decorators';
import { ReqMeta, RequestMeta } from '../../../common/auth/request-meta';
import { EmployeeChangePasswordDto, EmployeeLoginDto } from './employee-authentication.dto';
import { EmployeeAuthenticationService } from './employee-authentication.service';

/** Staff login. Refresh and logout use the shared /auth/refresh and /auth/logout. */
@ApiTags('Auth · Employee')
@Controller('auth/employee')
export class EmployeeAuthenticationController {
  constructor(private readonly auth: EmployeeAuthenticationService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Staff login with business_master_code + username + password' })
  login(@Body() dto: EmployeeLoginDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.login(dto, meta);
  }

  @ApiBearerAuth()
  @EmployeeAllowed()
  @Get('me')
  @ApiOperation({ summary: 'Signed-in employee, their business and permission codes' })
  me(@CurrentUser() user: EmployeeAuthUser) {
    return this.auth.me(user);
  }

  @ApiBearerAuth()
  @EmployeeAllowed()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change own password (signs out other devices)' })
  changePassword(@CurrentUser() user: EmployeeAuthUser, @Body() dto: EmployeeChangePasswordDto) {
    return this.auth.changePassword(user, dto);
  }
}
