-- Game cover images and trigram name search for developers and publishers.
-- pg_trgm is enabled by 20261130120000_listing_stats_and_votes.

ALTER TABLE "games" ADD COLUMN "cover_url" VARCHAR(500);

CREATE INDEX "developers_name_trgm_idx" ON "developers" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "publishers_name_trgm_idx" ON "publishers" USING GIN ("name" gin_trgm_ops);
