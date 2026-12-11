import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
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
  @ApiOperation({
    summary: 'Owner Registration (step 1 of 2): creates an unverified account and emails an OTP',
    description:
      'Next: POST /auth/verify-email with the OTP returns tokens; then POST /business-masters (Business Details). ' +
      'Retrying with the same email while still unverified replaces the earlier details and sends a new code.',
  })
  @ApiDataResponse(201, 'Account created; verification code sent by email', {
    owner_id: '2601e732-3ba6-41ca-ad13-553fbbd7694c',
    email: 'vikram@company.com',
    username: 'vikram',
    verification: { channel: 'email', expires_in_min: 10 },
  })
  @ApiErrorResponse(400, ['MOBILE_INVALID', 'WHATSAPP_INVALID'], {
    message: 'Invalid mobile number',
    details: { code: 'MOBILE_INVALID', field: 'mobile' },
  })
  @ApiErrorResponse(409, ['EMAIL_TAKEN', 'MOBILE_TAKEN', 'USERNAME_TAKEN'], {
    message: 'This username is already taken',
    details: { code: 'USERNAME_TAKEN', field: 'username' },
  })
  signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Public()
  @Throttle(NORMAL)
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify the sign-up OTP; activates the account and returns tokens',
    description: 'Sits between Owner Registration and Business Details: the returned access token is used for POST /business-masters.',
  })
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
  @ApiOperation({ summary: 'Login with email, mobile or username + password. Returns tokens, or mfa_token if 2FA is on' })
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
  @ApiOperation({ summary: 'Send a password reset code by email, or to a mobile over WhatsApp / SMS' })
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
