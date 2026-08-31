import { PrismaClient } from '@prisma/client';

export async function initLanguages(prisma: PrismaClient) {
  if ((await prisma.language.count()) === 0) {
    await prisma.language.createMany({
      data: [
        {
          name: 'English',
          code: 'en',
        },
        {
          name: 'Romanian',
          code: 'ro',
        },
      ],
    });
  }
  // if ((await prisma.user.count()) === 0) {
  //   const password = process.env.FIRST_USER_PASSWORD!;
  //   const hasedPassword = await bcrypt.hash(password, 10);

  //   await prisma.user.create({
  //     data: {
  //       firstName: process.env.FIRST_USER_FIRST_NAME!,
  //       lastName: process.env.FIRST_USER_LAST_NAME!,
  //       email: process.env.FIRST_USER_EMAIL!,
  //       password: hasedPassword,
  //       userLanguage: {
  //         connect: {
  //           id: 1,
  //         },
  //       },
  //     },
  //   });
  // }
}
