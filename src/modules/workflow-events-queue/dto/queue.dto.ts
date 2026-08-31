import { Type } from 'class-transformer';
import { IsInt, IsPositive } from 'class-validator';

export class GetQueueEventByIdDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  eventId: number;
}

export class DeleteQueueEventDto {
  @IsInt()
  @IsPositive()
  @Type(() => Number)
  eventId: number;
}
