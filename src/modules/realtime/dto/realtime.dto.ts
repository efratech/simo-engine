import { IsNotEmpty, IsString } from "class-validator";

export class EmitEventParamsDto {
  @IsString()
  @IsNotEmpty()
  event: string;
}

export type ConnectionsDto = Record<string, string | undefined>;