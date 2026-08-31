import { Controller, Get, HttpException, HttpStatus } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('/health')
  async healthCheck() {
    try {
      const status = await this.appService.getStatus();
      return { ...status };
    } catch (error: any) {
      throw new HttpException(
        { error: 'Failed to check status', details: error.message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Get('info')
  async getInfo() {
    return this.appService.getInfo();
  }
}
