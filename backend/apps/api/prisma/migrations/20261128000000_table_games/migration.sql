-- Table games: a per-branch switch, and the results of finished matches. Live matches are kept in Redis.
ALTER TABLE "branches" ADD COLUMN "games_enabled" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TYPE "game_end_reason" AS ENUM ('COMPLETED', 'ABANDONED', 'TABLE_CLOSED');

CREATE TABLE "game_matches" (
  "id"         UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "game_key"   TEXT NOT NULL,
  "started_at" TIMESTAMPTZ(6) NOT NULL,
  "ended_at"   TIMESTAMPTZ(6) NOT NULL,
  "end_reason" "game_end_reason" NOT NULL,
  CONSTRAINT "game_matches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ck_game_matches_key" CHECK ("game_key" ~ '^[a-z0-9-]{3,40}$'),
  CONSTRAINT "ck_game_matches_times" CHECK ("ended_at" >= "started_at"),
  CONSTRAINT "game_matches_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "table_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ix_game_matches_session" ON "game_matches"("session_id");

CREATE TABLE "game_match_players" (
  "match_id"  UUID NOT NULL,
  "guest_id"  UUID NOT NULL,
  "score"     INTEGER NOT NULL,
  "placement" SMALLINT NOT NULL,
  CONSTRAINT "game_match_players_pkey" PRIMARY KEY ("match_id", "guest_id"),
  CONSTRAINT "ck_game_players_score" CHECK ("score" >= 0),
  CONSTRAINT "ck_game_players_placement" CHECK ("placement" >= 1),
  CONSTRAINT "game_match_players_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "game_matches"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "game_match_players_guest_id_fkey" FOREIGN KEY ("guest_id") REFERENCES "guests"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ix_game_players_guest" ON "game_match_players"("guest_id");

-- A player must belong to the table session the match was played at.
CREATE FUNCTION fn_game_player_same_session() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM game_matches m JOIN guests g ON g.session_id = m.session_id
    WHERE m.id = NEW.match_id AND g.id = NEW.guest_id
  ) THEN
    RAISE EXCEPTION 'guest % did not sit at the table of match %', NEW.guest_id, NEW.match_id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_game_player_same_session BEFORE INSERT OR UPDATE ON "game_match_players"
  FOR EACH ROW EXECUTE FUNCTION fn_game_player_same_session();
