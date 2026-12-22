-- All times are UTC. IDs are GRID IDs and are always text.

CREATE TABLE series (
    series_id VARCHAR PRIMARY KEY,
    league VARCHAR NOT NULL,
    season INTEGER NOT NULL,
    event VARCHAR NOT NULL,
    stage VARCHAR,
    scheduled_start TIMESTAMP
);

CREATE TABLE teams (team_id VARCHAR PRIMARY KEY, name VARCHAR NOT NULL);

CREATE TABLE champions (champion_id VARCHAR PRIMARY KEY, name VARCHAR NOT NULL);

CREATE TABLE players (
    player_id VARCHAR PRIMARY KEY,
    name VARCHAR NOT NULL,
    role VARCHAR  -- most frequent role across their games
);

-- One row per game listed in the official index. This table decides what is a real game:
-- the feeds also contain drafts of games that were rolled back and replayed.
CREATE TABLE games (
    series_id VARCHAR NOT NULL,
    session INTEGER NOT NULL,
    game_id VARCHAR NOT NULL,
    game_number INTEGER NOT NULL,
    patch VARCHAR,
    started_at TIMESTAMP,
    finished BOOLEAN NOT NULL,
    session_valid BOOLEAN NOT NULL,
    blue_team_id VARCHAR,
    red_team_id VARCHAR,
    winner_team_id VARCHAR,
    first_pick_team_id VARCHAR,  -- since 2026 this is not always the blue side
    PRIMARY KEY (session, game_id)
);

-- Players who actually played: listed substitutes are left out.
CREATE TABLE roster_entries (
    series_id VARCHAR NOT NULL,
    session INTEGER NOT NULL,
    game_id VARCHAR NOT NULL,
    player_id VARCHAR NOT NULL,
    team_id VARCHAR NOT NULL,
    side VARCHAR,
    champion_id VARCHAR NOT NULL,
    lane_minions INTEGER,
    jungle_minions INTEGER,
    laning_x DOUBLE,
    laning_y DOUBLE,
    game_role VARCHAR,  -- inferred for this game alone; prefer players.role
    PRIMARY KEY (session, game_id, player_id)
);

CREATE TABLE draft_actions (
    series_id VARCHAR NOT NULL,
    session INTEGER NOT NULL,
    game_id VARCHAR NOT NULL,
    sequence INTEGER NOT NULL,
    kind VARCHAR NOT NULL,  -- 'pick' or 'ban'
    team_id VARCHAR NOT NULL,
    champion_id VARCHAR NOT NULL
);

CREATE TABLE objectives (
    series_id VARCHAR NOT NULL,
    session INTEGER NOT NULL,
    game_id VARCHAR NOT NULL,
    second INTEGER,
    objective VARCHAR NOT NULL,  -- 'dragon', 'void_grub', 'rift_herald' or 'baron'
    player_id VARCHAR NOT NULL,
    team_id VARCHAR NOT NULL
);

CREATE TABLE control_wards (
    series_id VARCHAR NOT NULL,
    session INTEGER NOT NULL,
    game_id VARCHAR NOT NULL,
    second INTEGER,
    player_id VARCHAR NOT NULL,
    team_id VARCHAR NOT NULL,
    x DOUBLE,
    y DOUBLE
);

-- What each player had available when their champion was picked.
CREATE TABLE pick_context (
    series_id VARCHAR NOT NULL,
    game_id VARCHAR NOT NULL,
    player_id VARCHAR NOT NULL,
    champion_id VARCHAR NOT NULL,
    prior_games INTEGER NOT NULL,
    is_comfort BOOLEAN NOT NULL,
    lights_before_game INTEGER NOT NULL,
    lights_at_pick INTEGER  -- NULL when the draft record is incomplete
);

CREATE TABLE lineups_2027 (
    team VARCHAR NOT NULL,
    team_id VARCHAR,
    role VARCHAR NOT NULL,
    player VARCHAR,
    player_id VARCHAR,  -- NULL when the player has no games on record
    -- The player is changing roles: keep their history, but do not light the runway with it.
    manual_pool BOOLEAN NOT NULL,
    PRIMARY KEY (team, role)
);

-- The games every calculation uses. One series has a second, broken feed session.
CREATE VIEW main_games AS SELECT * FROM games WHERE session = 1;

CREATE VIEW first_objectives AS
SELECT
    game_id,
    objective,
    arg_min(team_id, second) AS team_id,
    min(second) AS second
FROM objectives
JOIN main_games USING (series_id, session, game_id)
GROUP BY game_id, objective;
