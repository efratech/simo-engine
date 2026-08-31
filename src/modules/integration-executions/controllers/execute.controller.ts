import { Body, Controller, Post, Req } from '@nestjs/common';
import { ExecuteService } from '../services/execute.service';
import { ExecuteDto } from '../dto/execute.dto';

@Controller('execute')
export class ExecuteController {
  constructor(private readonly executeService: ExecuteService) {}

  @Post()
  async runAction(@Body() dto: ExecuteDto, @Req() req: any) {
    const userId = req.user?.id || 1;
    return this.executeService.execute(dto, userId);
  }
}
