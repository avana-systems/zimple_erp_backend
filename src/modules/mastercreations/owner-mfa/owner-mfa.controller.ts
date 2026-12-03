import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser } from '../../../common/auth/decorators';
import { ConfirmMfaActionDto, EnableMfaDto } from './owner-mfa.dto';
import { OwnerMfaService } from './owner-mfa.service';

@ApiTags('Auth · Two-factor')
@ApiBearerAuth()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('auth/2fa')
export class OwnerMfaController {
  constructor(private readonly mfa: OwnerMfaService) {}

  @Get()
  @ApiOperation({ summary: '2FA status for the signed-in user' })
  status(@CurrentUser() user: OwnerAuthUser) {
    return this.mfa.status(user.ownerId);
  }

  @Post('setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start TOTP setup — returns secret + QR code (data URL)' })
  setup(@CurrentUser() user: OwnerAuthUser) {
    return this.mfa.beginSetup(user.ownerId);
  }

  @Post('enable')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm the first authenticator code; returns recovery codes (shown once)' })
  enable(@CurrentUser() user: OwnerAuthUser, @Body() dto: EnableMfaDto) {
    return this.mfa.enable(user.ownerId, dto.code);
  }

  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Turn 2FA off (password + authenticator/recovery code)' })
  disable(@CurrentUser() user: OwnerAuthUser, @Body() dto: ConfirmMfaActionDto) {
    return this.mfa.disable(user.ownerId, dto.password, dto.code);
  }

  @Post('recovery-codes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Replace all recovery codes (password + code)' })
  regenerate(@CurrentUser() user: OwnerAuthUser, @Body() dto: ConfirmMfaActionDto) {
    return this.mfa.regenerateRecoveryCodes(user.ownerId, dto.password, dto.code);
  }
}
