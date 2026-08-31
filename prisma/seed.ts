import { PrismaClient } from '@prisma/client';
import { executeSeedFn } from '../src/common/helpers/executeSeed';
import { workflowSettings } from '../src/modules/workflow-settings/seed';
import { createS3Bucket } from '../src/modules/attachments/seed';
import { createWorkflowInstanceTokens } from '../src/modules/workflow-instances/seed';
import { createHookSpace } from '../src/modules/hooks/seed';
import { createIntegrationSpace } from '../src/modules/integration-definitions/seed';
import {initLanguages} from '../src/modules/users/seed';
import {migrateMessageStartEvent, migrateUserTask} from '../src/modules/workflow-definitions/seed';
import { add_settings_start_token } from '../src/modules/settings/seed';



const prisma = new PrismaClient();

async function main() {
  await executeSeedFn(workflowSettings, prisma);
  await executeSeedFn(createWorkflowInstanceTokens, prisma, 'single');
  await executeSeedFn(createS3Bucket, prisma);
  await executeSeedFn(createHookSpace, prisma);
  await executeSeedFn(createIntegrationSpace, prisma);
  await executeSeedFn(initLanguages, prisma);
  await executeSeedFn(add_settings_start_token, prisma);
  await executeSeedFn(migrateUserTask, prisma, "single"); 
  await executeSeedFn(migrateMessageStartEvent, prisma, "single");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
