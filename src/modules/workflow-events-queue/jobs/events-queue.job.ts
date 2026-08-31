import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventsQueueService } from '../services/events-queue.service';
import { TimerEventsService } from '../services/timer-events.service';

@Injectable()
export class EventsQueueJob {
  private readonly logger = new Logger(EventsQueueJob.name);

  private isProcessingQueue = false;
  private isProcessingTimerCrons = false;

  constructor(
    private readonly workflowEventQueueService: EventsQueueService,
    private readonly workflowTimerEventService: TimerEventsService,
  ) {}

  @Cron(CronExpression.EVERY_SECOND, { name: 'workflowEventQueueCron' })
  async handleQueueCron() {
    if (this.isProcessingQueue) return;

    this.isProcessingQueue = true;
    try {
      await this.workflowEventQueueService.processQueue((event) =>
        this.workflowEventQueueService.processEvent(event),
      );
    } catch (error: any) {
      this.logger.error(` Error in queue cron processing: ${error.message}`);
    } finally {
      this.isProcessingQueue = false;
    }
  }

  @Cron(CronExpression.EVERY_5_SECONDS, { name: 'workflowTimerEventCron' })
  async handleTimersCron() {
    try {
      if (this.isProcessingTimerCrons) return;
      await this.workflowTimerEventService.processTimerEvents();
    } catch (error: any) {
      this.logger.error(`Error in timer cron processing: ${error.message}`);
    } finally {
      this.isProcessingTimerCrons = false;
    }
  }
}
