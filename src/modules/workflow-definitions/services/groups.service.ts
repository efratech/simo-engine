import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Group } from '../types/group.types';

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAllGroups() {
    return this.prisma.workflowGroup.findMany({
      include: {
        workflowAction: true,
        workflowRef: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async getGroupByCode(groupCode: string) {
    return this.prisma.workflowGroup.findUnique({
      where: { code: groupCode },
    });
  }

  //   async syncGroups(workflowGroups: Group[]) {
  //     await this.prisma.$transaction(
  //       workflowGroups.map((group) =>
  //         this.prisma.workflowGroup.upsert({
  //           where: { code: group.code },
  //           update: group,
  //           create: group,
  //         }),
  //       ),
  //     );

  //     return { succes: true, message: 'workflow groups created succesfully' };
  //   }
}
