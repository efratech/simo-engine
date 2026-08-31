import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowRef } from '../types/ref.types';

@Injectable()
export class RefsService {
  constructor(private readonly prisma: PrismaService) {}

  // async syncRefs(params: {
  //   workflowRefs: WorkflowRef[];
  //   workflowGroupCode: string;
  // }) {
  //   const { workflowRefs, workflowGroupCode } = params;

  //   await this.prisma.$transaction(
  //     workflowRefs.map((ref) =>
  //       this.prisma.workflowRef.upsert({
  //         where: { code: ref.code },
  //         create: { ...ref, workflowGroupCode },
  //         update: { ...ref, workflowGroupCode },
  //       }),
  //     ),
  //   );

  //   return { succes: true, message: 'workflow refs created succesfully' };
  // }

  async getAllRefs() {
    return this.prisma.workflowRef.findMany();
  }

  async getRefsByGroupCode(groupCode: string) {
    return this.prisma.workflowRef.findMany({
      where: { workflowGroupCode: groupCode },
      orderBy: { name: 'asc' },
    });
  }
}
