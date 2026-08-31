import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { GroupsService } from '../services/groups.service';
import { GetGroupByCodeDto } from '../dto/groups.dto';
import { Group } from '../types/group.types';

@Controller('groups')
export class GroupsController {
  constructor(private readonly groupService: GroupsService) {}

  // @Post('sync')
  // syncGroups(@Body() body: Group[]) {
  //   return this.groupService.syncGroups(body);
  // }

  @Get()
  getAllGroups() {
    return this.groupService.getAllGroups();
  }

  @Get(':groupCode')
  getGroupByCode(@Param() params: GetGroupByCodeDto) {
    return this.groupService.getGroupByCode(params.groupCode);
  }
}
