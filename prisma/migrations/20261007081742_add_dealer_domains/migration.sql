-- CreateEnum
CREATE TYPE "DealerDomainKind" AS ENUM ('PRIMARY', 'ALIAS', 'REDIRECT');

-- CreateEnum
CREATE TYPE "DealerDomainStatus" AS ENUM ('PENDING_DNS', 'VERIFIED', 'ACTIVE', 'FAILED', 'DISABLED');

-- CreateTable
CREATE TABLE "dealer_domains" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "profile_id" UUID NOT NULL,
    "hostname" VARCHAR(253) NOT NULL,
    "kind" "DealerDomainKind" NOT NULL DEFAULT 'PRIMARY',
    "status" "DealerDomainStatus" NOT NULL DEFAULT 'PENDING_DNS',
    "verification_token" VARCHAR(64) NOT NULL,
    "verified_at" TIMESTAMPTZ(3),
    "activated_at" TIMESTAMPTZ(3),
    "last_verification_error" TEXT,
    "last_checked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "dealer_domains_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dealer_domains_hostname_key" ON "dealer_domains"("hostname");

-- CreateIndex
CREATE INDEX "dealer_domains_profile_id_idx" ON "dealer_domains"("profile_id");

-- AddForeignKey
ALTER TABLE "dealer_domains" ADD CONSTRAINT "dealer_domains_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "user_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
