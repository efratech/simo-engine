-- CreateTable
CREATE TABLE "WorkflowEventReceiveTask" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "workflowGroupCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowEventReceiveTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventReceiveTask_uuid_key" ON "WorkflowEventReceiveTask"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowEventReceiveTask_code_key" ON "WorkflowEventReceiveTask"("code");

-- AddForeignKey
ALTER TABLE "WorkflowEventReceiveTask" ADD CONSTRAINT "WorkflowEventReceiveTask_workflowGroupCode_fkey" FOREIGN KEY ("workflowGroupCode") REFERENCES "WorkflowGroup"("code") ON DELETE SET NULL ON UPDATE CASCADE;
