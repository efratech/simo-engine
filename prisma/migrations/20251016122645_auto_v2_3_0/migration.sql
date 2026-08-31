-- AlterTable
ALTER TABLE "WorkflowAction" ADD COLUMN     "actionProperties" JSONB,
ADD COLUMN     "fieldsProperties" JSONB;

-- AlterTable
ALTER TABLE "WorkflowGroup" ADD COLUMN     "type" INTEGER NOT NULL DEFAULT 1;
