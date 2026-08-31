import { PrismaClient } from '@prisma/client';

export async function executeSeedFn(
  callback: Function,
  prisma: PrismaClient,
  executionType?: 'single' | 'multiple',
) {
  console.log(`🚀 Running ${callback.name}`);

  const seed = await prisma.seed.findFirst({
    where: { seed_name: callback.name },
  });

  if (executionType === 'single' && seed) {
    console.log(`⏩ Skipping ${seed.seed_name}\n`);
    return;
  }

  await callback(prisma);

  if (seed)
    await prisma.seed.updateMany({
      where: { seed_name: callback.name },
      data: { last_execution: new Date() },
    });
  else
    await prisma.seed.create({
      data: { seed_name: callback.name, last_execution: new Date() },
    });

  console.log(`✅ Completed ${callback.name}\n`);
}
