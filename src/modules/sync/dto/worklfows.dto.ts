import { IsString } from 'class-validator';

export class SyncSignalDto {
  @IsString()
  code: string;

  @IsString()
  dataStructure: any;
}
