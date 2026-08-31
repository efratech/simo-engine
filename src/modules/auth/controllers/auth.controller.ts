import {
  Body,
  Controller,
  Post,
  HttpException,
  HttpStatus,
  Query,
  Put,
  ForbiddenException,
  Delete,
} from '@nestjs/common';
import { AuthSessionService } from '../services/auth.service';
import {
  CreateAuthSessionDto,
  DeleteAuthSessionDto,
  FindAuthSessionDto,
  FindUserByCredentialsDto,
  FindUserByUuidDto,
  UpdateAuthSessionJwtDto,
} from '../dto/auth.dto';
import { VerifyTokenDto } from '../dto/verify-token.dto';

import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  token: string;

  @IsString()
  @MinLength(8)
  password: string;
}
@Controller('auth')
export class AuthSessionController {
  constructor(private readonly service: AuthSessionService) {}

  @Post(':find-user-by-uuid')
  findUserByUuid(@Body() dto: FindUserByUuidDto) {
    return this.service.findUserByUuid(dto);
  }

  @Post(':find-user-by-credentials')
  findUserByCredentials(@Body() dto: FindUserByCredentialsDto) {
    return this.service.findUserByCredentials(dto);
  }

  @Post('/token/verify')
  verify(@Body() dto: VerifyTokenDto) {
    try {
      const result = this.service.verifyPublicToken(dto);
      // Original returns 400 when email is null (invalid/expired token)
      if (!result.email) {
        throw new HttpException({ email: null }, HttpStatus.BAD_REQUEST);
      }
      return result;
    } catch (error: any) {
      if (error instanceof HttpException) throw error;
      // Missing env var case — original returns 500
      throw new HttpException(
        { errorMessage: error.message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Put('reset-password')
  reset(
    @Query('token') token: string,
    @Body() dto: Omit<ResetPasswordDto, 'token'>,
  ) {
    if (!token) {
      throw new ForbiddenException('Access denied');
    }
    return this.service.reset(token, dto.password);
  }

  @Post('find')
  findSession(@Body() dto: FindAuthSessionDto) {
    return this.service.findSession(dto);
  }

  @Post('create')
  createSession(@Body() dto: CreateAuthSessionDto) {
    return this.service.createSession(dto);
  }

  @Post('session/update-jwt')
  updateSessionJwt(@Body() dto: UpdateAuthSessionJwtDto) {
    return this.service.updateSessionJwt(dto);
  }

  @Delete('/session/delete')
  deleteSession(@Query() dto: DeleteAuthSessionDto) {
    return this.service.deleteSession(dto);
  }
}
