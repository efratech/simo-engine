import { IsDefined, IsString } from 'class-validator';

export class CreateReceiveTaskDto {
  @IsString()
  @IsDefined()
  code: string;

  @IsString()
  @IsDefined()
  workflowGroupCode: string;
}
