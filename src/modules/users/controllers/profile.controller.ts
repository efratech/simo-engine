import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ProfileService } from '../services/profile.service';
import { FindProfileDto } from '../dto/profile.dto';

@Controller('profile')
export class ProfileController {
  constructor(private readonly service: ProfileService) {}

  @Post('api')
  findProfile(@Body() dto: FindProfileDto) {
    return this.service.findProfile(dto);
  }
}
