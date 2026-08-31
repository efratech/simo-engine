import { Injectable, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { callMainApp } from 'src/common/helpers/callMainApp';
import { checkAppConnection } from 'src/common/helpers/checkAppConnection';

const APP_HOST = process.env.APP_HOST;
const APP_AVAILABILITY_RETRY_MS = 5 * 60 * 1000;

@Injectable()
export class SyncService {
  public readonly logger = new Logger(SyncService.name);

  constructor(private httpAdapterHost: HttpAdapterHost) {}

  public async initializeSyncService() {
    try {
      await this.waitForServerReady();
      await this.waitForAppAvailable();
      await this.intializeSync();
      this.logger.debug('Sync started successfully.');
    } catch (error: any) {
      this.logger.error(`Failed to initialize sync: ${error.message}`);
    }
  }

  private async waitForServerReady(): Promise<void> {
    return new Promise((resolve) => {
      const httpServer = this.httpAdapterHost.httpAdapter.getHttpServer();

      if (httpServer.listening) {
        resolve();
      } else {
        httpServer.once('listening', () => {
          resolve();
        });
      }
    });
  }

  private async waitForAppAvailable(): Promise<void> {
    while (true) {
      try {
        await checkAppConnection();
        this.logger.debug(`App available at ${APP_HOST}`);
        return;
      } catch (error: any) {
        this.logger.error(
          `App not available at ${APP_HOST}.` +
            `Retrying in ${APP_AVAILABILITY_RETRY_MS / 60000} minutes.`,
        );
        await new Promise((resolve) =>
          setTimeout(resolve, APP_AVAILABILITY_RETRY_MS),
        );
      }
    }
  }

  private async intializeSync() {
    const response = await callMainApp({
      url: `/simo/api/sync?engine=true`,
      method: 'GET',
    });

    if (!response.ok) {
      throw new Error(`Failed to process sync: ${response.error}`);
    }
  }
}
