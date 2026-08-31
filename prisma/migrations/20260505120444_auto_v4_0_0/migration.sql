-- CreateTable
CREATE TABLE "McpInternalTool" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "description" TEXT,
    "parameters" JSONB,
    "route" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "idParam" TEXT,
    "defaultParams" JSONB,
    "linkPattern" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "McpInternalTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationFile" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/x-yaml',
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "createdByUserId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "IntegrationFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationType" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "connectionFields" JSONB,
    "integrationFields" JSONB,
    "allowMultipleConnections" BOOLEAN NOT NULL DEFAULT true,
    "allowMultipleIntegrations" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" INTEGER NOT NULL,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "code" TEXT,
    "icon" TEXT,

    CONSTRAINT "IntegrationType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "integrationTypeId" INTEGER NOT NULL,
    "integrationData" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" INTEGER NOT NULL,
    "updatedByUserId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationConnection" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "integrationId" INTEGER NOT NULL,
    "name" TEXT,
    "connectionData" JSONB NOT NULL,
    "status" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "updatedByUserId" INTEGER,

    CONSTRAINT "IntegrationConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationAction" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "integrationTypeId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "params" JSONB,
    "script" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedByUserId" INTEGER,
    "deletedAt" TIMESTAMP(3),
    "createdByUserId" INTEGER,
    "code" TEXT,

    CONSTRAINT "IntegrationAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationHistory" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "integrationName" TEXT NOT NULL,
    "connectionName" TEXT NOT NULL,
    "actionName" TEXT NOT NULL,
    "dateTime" TIMESTAMP(3) NOT NULL,
    "duration" INTEGER NOT NULL,
    "status" INTEGER NOT NULL,
    "data" JSONB,
    "integrationId" INTEGER,
    "connectionId" INTEGER,
    "integrationActionId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "IntegrationHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "McpInternalTool_uuid_key" ON "McpInternalTool"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "McpInternalTool_name_key" ON "McpInternalTool"("name");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationFile_uuid_key" ON "IntegrationFile"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationType_uuid_key" ON "IntegrationType"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "Integration_uuid_key" ON "Integration"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationConnection_uuid_key" ON "IntegrationConnection"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationAction_uuid_key" ON "IntegrationAction"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "IntegrationHistory_uuid_key" ON "IntegrationHistory"("uuid");

-- AddForeignKey
ALTER TABLE "Integration" ADD CONSTRAINT "Integration_integrationTypeId_fkey" FOREIGN KEY ("integrationTypeId") REFERENCES "IntegrationType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationConnection" ADD CONSTRAINT "IntegrationConnection_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationAction" ADD CONSTRAINT "IntegrationAction_integrationTypeId_fkey" FOREIGN KEY ("integrationTypeId") REFERENCES "IntegrationType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationHistory" ADD CONSTRAINT "IntegrationHistory_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "Integration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationHistory" ADD CONSTRAINT "IntegrationHistory_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "IntegrationConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntegrationHistory" ADD CONSTRAINT "IntegrationHistory_integrationActionId_fkey" FOREIGN KEY ("integrationActionId") REFERENCES "IntegrationAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
