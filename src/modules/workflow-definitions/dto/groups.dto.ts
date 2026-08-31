import { IsString } from 'class-validator';

export class GetGroupByCodeDto {
  @IsString()
  groupCode: string;
}
