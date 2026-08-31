-- AlterTable: Add xmlContent column to WorkflowInstance
ALTER TABLE "WorkflowInstance" ADD COLUMN "xmlContent" XML;

-- Update existing records: Populate xmlContent from related WorkflowFile content
UPDATE "WorkflowInstance" wi
SET "xmlContent" = wf.content
FROM "WorkflowVersion" wv
INNER JOIN "WorkflowFile" wf ON wv."workflowFileId" = wf.id
WHERE wi."workflowVersionId" = wv.id
  AND wv."workflowFileId" IS NOT NULL
  AND wf.content IS NOT NULL;

