import { PrismaClient, SpaceType } from '@prisma/client';
import { GroupCode } from '../../common/constants/workflow';

export async function createIntegrationSpace(prisma: PrismaClient) {
  await prisma.space.upsert({
    where: { code: GroupCode.Integration },
    update: {
      name: 'Integrations',
      type: SpaceType.SYSTEM,
    },
    create: {
      name: 'Integrations',
      type: SpaceType.SYSTEM,
      code: GroupCode.Integration,
      createdByUserId: 1,
    },
  });
}
