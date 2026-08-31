-- AlterTable
ALTER TABLE "Workflow" ADD COLUMN     "instanceLog" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Workflow" SET "instanceLog" = true;

-- Update send-reminders default workflow
UPDATE "Workflow" SET "instanceLog" = false WHERE "code" = '1407ee61';