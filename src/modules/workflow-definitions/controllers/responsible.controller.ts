import { Controller, Get, Query } from '@nestjs/common';
import { ResponsibleService } from '../services/responsible.service';

@Controller('responsible')
export class ResponsibleController {
  constructor(private readonly responsibleService: ResponsibleService) {}

  // @Get()
  // async getByType(@Query('type') type: string) {
  //   return this.responsibleService.getByType(type);
  // }
}
