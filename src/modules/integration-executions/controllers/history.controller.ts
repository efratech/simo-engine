import { Controller, Get, Param, Query } from '@nestjs/common';
import { HistoryService } from '../services/history.service';
import { QueryHistoryDto } from '../dto/query-history.dto';

@Controller('history')
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  @Get()
  async findAll(@Query() query: QueryHistoryDto) {
    return this.historyService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.historyService.findOne(+id);
  }
}
