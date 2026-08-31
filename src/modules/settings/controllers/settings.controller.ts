import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { SettingsService } from '../services/settings.service';

@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Post('/checkSetupComplete')
  async checkSetupComplete() {
    try {
      return this.settingsService.checkSetupComplete();
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post('/checkStartToken')
  async checkStartToken(@Query('token') token: string) {
    try {
      return this.settingsService.checkStartToken(token);
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('/getStartToken')
  async getStartToken() {
    try {
      return this.settingsService.getStartToken();
    } catch (error: any) {
      throw new HttpException(
        { message: error.message ?? 'Internal server error' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
