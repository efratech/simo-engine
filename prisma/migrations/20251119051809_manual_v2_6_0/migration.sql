
-- Add the new status column
ALTER TABLE "Workflow" ADD COLUMN "status" INTEGER NOT NULL DEFAULT 1;

-- Update the status based on active values
UPDATE "Workflow" 
SET "status" = CASE 
    WHEN "active" = true THEN 2
    WHEN "active" = false THEN 3
    ELSE 1
END;

-- Drop the old active column
ALTER TABLE "Workflow" DROP COLUMN "active";

-- Make sure the default is set correctly for future records
ALTER TABLE "Workflow" ALTER COLUMN "status" SET DEFAULT 1;