import { PrismaClient, Space, SpaceType } from '@prisma/client';

export async function getSystemSpace(
  prisma: PrismaClient | any,
  groupCode: string,
): Promise<Space | null> {
  const group = await prisma.workflowGroup.findUnique({
    where: { code: groupCode },
  });

  if (!group) return null;

  const space = await prisma.space.findFirst({
    where: { code: group.code, type: SpaceType.SYSTEM },
  });

  return space ?? null;
}
