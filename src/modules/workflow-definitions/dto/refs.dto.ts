import { IsString } from 'class-validator';

export class GetRefsByGroupCodeDto {
  @IsString()
  groupCode: string;
}
