import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../common/auth/decorators';
import { ReqMeta, RequestMeta } from '../../../common/auth/request-meta';
import { OwnerAuthenticationService } from './owner-authentication.service';
import {
  ForgotPasswordDto,
  LoginDto,
  LoginMfaDto,
  ResendOtpDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './owner-authentication.dto';

const STRICT = { default: { limit: 5, ttl: 60_000 } };
const NORMAL = { default: { limit: 10, ttl: 60_000 } };

@ApiTags('Auth · Authentication')
@Controller('auth')
export class OwnerAuthenticationController {
  constructor(private readonly auth: OwnerAuthenticationService) {}

  @Public()
  @Throttle(STRICT)
  @Post('signup')
  @ApiOperation({ summary: 'Owner sign-up — creates an unverified account and emails an OTP' })
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Public()
  @Throttle(NORMAL)
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify the sign-up OTP; activates the account and returns tokens' })
  verifyEmail(@Body() dto: VerifyEmailDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.verifyEmail(dto, meta);
  }

  @Public()
  @Throttle(STRICT)
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend a verification or password-reset code (cooldown applies)' })
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.auth.resendOtp(dto);
  }

  @Public()
  @Throttle(NORMAL)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email/mobile + password. Returns tokens, or mfa_token if 2FA is on' })
  login(@Body() dto: LoginDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.login(dto, meta);
  }

  @Public()
  @Throttle(NORMAL)
  @Post('login/2fa')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete login with an authenticator or recovery code' })
  loginMfa(@Body() dto: LoginMfaDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.loginWithMfa(dto, meta);
  }

  @Public()
  @Throttle(STRICT)
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a password reset code by email or SMS' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Throttle(NORMAL)
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set a new password using the reset code; signs out all devices' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }
}
