-- Listing support for the frontend: denormalized game rating stats (sortable and indexed),
-- trigger-maintained review vote scores, and indexes for sorting and title search.

BEGIN;

-- Title search uses trigram indexes. Needs a role allowed to create extensions.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keep concurrent review/vote writes out until the backfill and triggers are in place.
LOCK TABLE "reviews", "user_review_points" IN SHARE ROW EXCLUSIVE MODE;

-- ---- Game rating stats ----
ALTER TABLE "games"
  ADD COLUMN "review_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "rating_sum" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "average_rating" DOUBLE PRECISION NOT NULL DEFAULT 0;

UPDATE "games" g
SET "review_count" = s.review_count,
    "rating_sum" = s.rating_sum,
    "average_rating" = s.rating_sum::double precision / s.review_count
FROM (
  SELECT "game_id", count(*)::integer AS review_count, sum("rating")::integer AS rating_sum
  FROM "reviews"
  GROUP BY "game_id"
) s
WHERE g."id" = s."game_id";

CREATE OR REPLACE FUNCTION "game_rate_apply_review_stats"(p_game_id integer, p_count integer, p_sum integer)
RETURNS void AS $$
BEGIN
  UPDATE "games"
  SET "review_count" = "review_count" + p_count,
      "rating_sum" = "rating_sum" + p_sum,
      "average_rating" = CASE
        WHEN "review_count" + p_count > 0
          THEN ("rating_sum" + p_sum)::double precision / ("review_count" + p_count)
        ELSE 0
      END
  WHERE "id" = p_game_id;
END;
$$ LANGUAGE plpgsql;

-- Runs for every write path, including cascades (deleting a user or a game).
CREATE OR REPLACE FUNCTION "reviews_maintain_game_stats"()
RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM "game_rate_apply_review_stats"(OLD."game_id", -1, -OLD."rating");
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM "game_rate_apply_review_stats"(NEW."game_id", 1, NEW."rating");
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "reviews_game_stats"
AFTER INSERT OR DELETE OR UPDATE OF "rating", "game_id" ON "reviews"
FOR EACH ROW EXECUTE FUNCTION "reviews_maintain_game_stats"();

-- ---- Review vote scores ----
UPDATE "reviews" r
SET "vote_score" = COALESCE((
  SELECT sum(CASE p."vote_type" WHEN 'LIKE' THEN 1 ELSE -1 END)::integer
  FROM "user_review_points" p
  WHERE p."review_id" = r."id"
), 0);

CREATE OR REPLACE FUNCTION "user_review_points_maintain_vote_score"()
RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE "reviews"
    SET "vote_score" = "vote_score" - CASE OLD."vote_type" WHEN 'LIKE' THEN 1 ELSE -1 END
    WHERE "id" = OLD."review_id";
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE "reviews"
    SET "vote_score" = "vote_score" + CASE NEW."vote_type" WHEN 'LIKE' THEN 1 ELSE -1 END
    WHERE "id" = NEW."review_id";
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "user_review_points_vote_score"
AFTER INSERT OR DELETE OR UPDATE OF "vote_type", "review_id" ON "user_review_points"
FOR EACH ROW EXECUTE FUNCTION "user_review_points_maintain_vote_score"();

-- ---- Indexes ----
CREATE INDEX "games_title_idx" ON "games"("title");
CREATE INDEX "games_average_rating_review_count_id_idx" ON "games"("average_rating" DESC, "review_count" DESC, "id" DESC);
CREATE INDEX "games_review_count_id_idx" ON "games"("review_count" DESC, "id" DESC);
CREATE INDEX "games_title_trgm_idx" ON "games" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "reviews_game_id_vote_score_id_idx" ON "reviews"("game_id", "vote_score" DESC, "id" DESC);
CREATE INDEX "reviews_created_at_id_idx" ON "reviews"("created_at" DESC, "id" DESC);

COMMIT;
