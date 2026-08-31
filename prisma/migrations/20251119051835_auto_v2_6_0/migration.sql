-- AlterTable
ALTER TABLE "WorkflowEventMessage" ADD COLUMN     "workflowRefCode" TEXT;

-- AlterTable
ALTER TABLE "WorkflowInstance" ADD COLUMN     "currentStepId" INTEGER;

-- AlterTable
ALTER TABLE "WorkflowVersion" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "publishedAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "WorkflowEventMessage" ADD CONSTRAINT "WorkflowEventMessage_workflowRefCode_fkey" FOREIGN KEY ("workflowRefCode") REFERENCES "WorkflowRef"("code") ON DELETE SET NULL ON UPDATE CASCADE;
