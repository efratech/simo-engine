import { PrismaClient, SpaceType } from '@prisma/client';
import { GroupCode } from '../../common/constants/workflow';

export async function createHookSpace(prisma: PrismaClient) {
  await prisma.space.upsert({
    where: { code: GroupCode.Hook },
    update: {
      name: 'Hooks',
      type: SpaceType.SYSTEM,
    },
    create: {
      name: 'Hooks',
      type: SpaceType.SYSTEM,
      code: GroupCode.Hook,
      createdByUserId: 1,
    },
  });
}
