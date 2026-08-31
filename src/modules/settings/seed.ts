import { PrismaClient } from '@prisma/client';
import { SettingsCode } from './types';
import { v4 as uuidv4 } from 'uuid';

export async function add_settings_start_token(prisma: PrismaClient) {
  const alreadyHasUser = (await prisma.user.count()) > 0;
  const token = uuidv4();
  await prisma.settings.upsert({
    where: {
      code: SettingsCode.START_TOKEN,
    } as any,
    create: {
      code: SettingsCode.START_TOKEN,
      // @ts-ignore
      value: alreadyHasUser ? null : token,
    },
    update: {
      // @ts-ignore
      value: alreadyHasUser ? null : token,
    },
  });
}
