-- AlterTable
ALTER TABLE "weddings" ADD COLUMN     "customDomain" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "weddings_customDomain_key" ON "weddings"("customDomain");

