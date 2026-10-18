-- Also supports databases where the post-migration SQL was applied manually.
CREATE UNIQUE INDEX IF NOT EXISTS "game_genres_one_primary_genre_per_game"
ON "game_genres" ("game_id") WHERE "is_primary" = true;
