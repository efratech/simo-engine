import { IsUUID } from 'class-validator';

export class ReadFileParamDto {
  @IsUUID()
  uuid: string;
}

export class GetFilesByRefUuidParamDto {
  @IsUUID()
  refUuid: string;
}
