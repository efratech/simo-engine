import { Injectable } from '@nestjs/common';
import { EngineStatus } from './common/constants/workflow';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }

  async getStatus() {
    return {
      engineStatus: EngineStatus.ONLINE,
      message: 'simo engine is running',
      status: 'ok',
    };
  }

  async getInfo() {
    return {
      name: 'simo Engine',
      version: 'v4.3.0',
    };
  }
}
