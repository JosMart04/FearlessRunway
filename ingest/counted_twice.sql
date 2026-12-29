WITH RECURSIVE
-- ---------------------------------------------------------------- shared base
params AS (
    SELECT '2953534' AS series_s,
           '54198'   AS lyon,
           TIMESTAMP '2026-01-23 00:00:00' AS year_from,
           TIMESTAMP '2027-01-23 00:00:00' AS year_to,
           DATE '2026-05-24' AS night_day,
           '21565' AS two_player,
           'eaea6b00-a13f-3241-a356-04d7882fb128' AS two_champion,
           '7889d995-c5bd-3d3a-a142-cbec510a328e' AS ban_champion
),
g AS (  -- "Game": session 1 only, valid or not
    SELECT series_id, session, game_id, game_number, started_at, session_valid,
           blue_team_id, red_team_id
    FROM games
    WHERE session = 1
),
series_day AS (
    SELECT g.series_id, CAST(min(coalesce(s.scheduled_start, g.started_at)) AS DATE) AS day
    FROM g JOIN series s USING (series_id)
    GROUP BY g.series_id
),
played AS (
    SELECT g.series_id, g.game_id, g.game_number, g.started_at, d.day, r.player_id, r.champion_id
    FROM roster_entries r
    JOIN g USING (series_id, session, game_id)
    JOIN series_day d USING (series_id)
),
drafts AS (
    SELECT g.series_id, g.game_id, g.game_number, a.sequence, a.kind, a.team_id, a.champion_id
    FROM draft_actions a
    JOIN g USING (series_id, session, game_id)
),

-- ---------------------------------------------------------------- A. the walk
our_players AS (
    SELECT player_id,
           CASE role WHEN 'top' THEN 1 WHEN 'jungle' THEN 2 WHEN 'mid' THEN 3
                     WHEN 'bot' THEN 4 WHEN 'support' THEN 5 END AS role_order
    FROM lineups_2027
    WHERE team = 'Cloud9' AND player_id IS NOT NULL
),
our_counts AS (  -- games of each of our players on each champion, before the year and in it
    SELECT p.player_id, o.role_order, p.champion_id,
           count(*) FILTER (WHERE p.started_at < x.year_from) AS n_before,
           count(*) FILTER (WHERE p.started_at >= x.year_from AND p.started_at < x.year_to) AS n_year,
           max(p.started_at) FILTER (WHERE p.started_at >= x.year_from AND p.started_at < x.year_to) AS last_in_year,
           arg_max(p.day, p.started_at) FILTER (WHERE p.started_at < x.year_from) AS day_before
    FROM played p
    JOIN our_players o USING (player_id)
    CROSS JOIN params x
    GROUP BY p.player_id, o.role_order, p.champion_id
),
comfort_lists AS (  -- comfort picks in the order of A.7, so the first open one is the pick
    SELECT player_id, role_order,
           list(champion_id ORDER BY n_year DESC, last_in_year DESC) AS champions
    FROM our_counts
    WHERE n_year >= 2
    GROUP BY player_id, role_order
),
squad AS (  -- the same, as one row
    SELECT list({'player_id': player_id, 'role_order': role_order, 'champions': champions}) AS members
    FROM comfort_lists
),
turns AS (
    SELECT row_number() OVER (ORDER BY d.game_number, d.sequence) AS turn,
           d.game_number, d.kind, d.champion_id, d.team_id = x.lyon AS is_lyon
    FROM drafts d CROSS JOIN params x
    WHERE d.series_id = x.series_s
),
walk AS (
    -- spent: gone for the series. banned: LYON's bans of this game. done: ours who picked in this game.
    -- closed: what was not open just before this turn. choice: our pick at this turn, if any.
    SELECT CAST(0 AS BIGINT) AS turn, 0 AS game_number,
           CAST([] AS VARCHAR[]) AS spent, CAST([] AS VARCHAR[]) AS banned, CAST([] AS VARCHAR[]) AS done,
           CAST([] AS VARCHAR[]) AS closed,
           CAST(NULL AS STRUCT(n_open BIGINT, role_order INTEGER, player_id VARCHAR, champion_id VARCHAR)) AS choice
    UNION ALL
    SELECT turn, game_number,
           CASE WHEN is_lyon AND kind = 'pick' THEN list_append(spent, champion_id)
                WHEN choice IS NOT NULL THEN list_append(spent, choice.champion_id)
                ELSE spent END,
           CASE WHEN is_lyon AND kind = 'ban' THEN list_append(banned, champion_id) ELSE banned END,
           CASE WHEN choice IS NOT NULL THEN list_append(done, choice.player_id) ELSE done END,
           closed, choice
    FROM (
        SELECT s.*,
               CASE WHEN NOT s.is_lyon AND s.kind = 'pick' THEN
                   -- smallest struct = fewest open picks (A.6), then role order
                   CAST(list_min(list_filter(
                       list_transform(
                           list_filter(q.members, lambda m: NOT list_contains(s.done, m.player_id)),
                           lambda m: {
                               'n_open': len(list_filter(m.champions, lambda c: NOT list_contains(s.closed, c))),
                               'role_order': m.role_order,
                               'player_id': m.player_id,
                               'champion_id': list_filter(m.champions, lambda c: NOT list_contains(s.closed, c))[1]
                           }),
                       lambda o: o.n_open > 0))
                   AS STRUCT(n_open BIGINT, role_order INTEGER, player_id VARCHAR, champion_id VARCHAR))
               END AS choice
        FROM (
            SELECT t.turn, t.game_number, t.kind, t.champion_id, t.is_lyon, w.spent,
                   CASE WHEN t.game_number = w.game_number THEN w.banned ELSE CAST([] AS VARCHAR[]) END AS banned,
                   CASE WHEN t.game_number = w.game_number THEN w.done ELSE CAST([] AS VARCHAR[]) END AS done,
                   CASE WHEN t.game_number = w.game_number THEN list_concat(w.spent, w.banned) ELSE w.spent END AS closed
            FROM walk w
            JOIN turns t ON t.turn = w.turn + 1
        ) s
        CROSS JOIN squad q
    )
),
our_picks AS (
    SELECT choice.player_id AS player_id, choice.champion_id AS champion_id,
           game_number AS game, choice.n_open AS n_open, closed
    FROM walk
    WHERE choice IS NOT NULL
),

-- ---------------------------------------------------------------- B. champions of before the year
last_year AS (
    SELECT player_id, champion_id, n_before, n_year, day_before
    FROM our_counts
    WHERE n_before >= 2 AND n_year < 2
),
last_year_open AS (  -- open or not at that player's own turn
    SELECT l.player_id, l.champion_id, p.game, p.n_open,
           CAST(NOT list_contains(p.closed, l.champion_id) AS INTEGER) AS is_open
    FROM last_year l
    JOIN our_picks p USING (player_id)
),

-- ---------------------------------------------------------------- C. the ten players of Series S
night_games AS (
    SELECT p.game_number, p.player_id, p.champion_id
    FROM played p CROSS JOIN params x
    WHERE p.series_id = x.series_s
),
night_start AS (
    SELECT g.started_at AS start_at
    FROM g CROSS JOIN params x
    WHERE g.series_id = x.series_s AND g.game_number = 1
),
ten AS (SELECT DISTINCT player_id FROM night_games),
left_pool AS (
    SELECT p.player_id, p.champion_id
    FROM played p
    JOIN ten USING (player_id)
    CROSS JOIN night_start n
    CROSS JOIN params x
    WHERE p.started_at >= n.start_at - INTERVAL 365 DAY
      AND p.started_at < n.start_at
      AND p.series_id <> x.series_s
    GROUP BY p.player_id, p.champion_id
    HAVING count(*) >= 2
),
night_first AS (  -- first game of the series in which each champion was played
    SELECT champion_id, min(game_number) AS first_game FROM night_games GROUP BY champion_id
),
night_left AS (
    SELECT n.game, count(*) FILTER (WHERE f.first_game IS NULL OR f.first_game >= n.game) AS n_left
    FROM (SELECT DISTINCT game_number AS game FROM night_games) n
    CROSS JOIN left_pool p
    LEFT JOIN night_first f USING (champion_id)
    GROUP BY n.game
),
said_pool AS (
    SELECT p.player_id, p.champion_id
    FROM played p
    JOIN ten USING (player_id)
    CROSS JOIN params x
    WHERE p.day < x.night_day AND p.day >= x.night_day - 365
    GROUP BY p.player_id, p.champion_id
    HAVING count(*) >= 2
),
reference AS (
    SELECT g.series_id, g.game_id, g.game_number
    FROM g
    JOIN series_day d USING (series_id)
    CROSS JOIN params x
    WHERE g.session_valid AND g.started_at IS NOT NULL AND d.day < x.night_day
    ORDER BY g.started_at DESC, g.game_id DESC
    LIMIT 100
),
reference_gone AS (
    SELECT DISTINCT r.game_id, p.champion_id
    FROM reference r
    JOIN played p ON p.series_id = r.series_id AND p.game_number < r.game_number
),
reference_hit AS (  -- played while open
    SELECT DISTINCT r.game_id, p.champion_id
    FROM reference r
    JOIN played p ON p.game_id = r.game_id
    ANTI JOIN reference_gone x ON x.game_id = r.game_id AND x.champion_id = p.champion_id
),
all_rate AS (
    SELECT (SELECT count(*) FROM reference_hit) / (173 * 100 - (SELECT count(*) FROM reference_gone))::DOUBLE AS rate
),
said_rate AS (
    SELECT c.champion_id,
           CASE WHEN 100 - coalesce(x.n, 0) < 20 THEN a.rate
                ELSE coalesce(h.n, 0) / (100 - coalesce(x.n, 0))::DOUBLE END AS rate
    FROM (SELECT DISTINCT champion_id FROM said_pool) c
    LEFT JOIN (SELECT champion_id, count(*) AS n FROM reference_gone GROUP BY champion_id) x USING (champion_id)
    LEFT JOIN (SELECT champion_id, count(*) AS n FROM reference_hit GROUP BY champion_id) h USING (champion_id)
    CROSS JOIN all_rate a
),
night_said AS (  -- each player is rounded first, a half goes up, and then the ten are added
    SELECT game, sum(floor(expected + 0.5)) AS n_said
    FROM (
        SELECT n.game, p.player_id, sum(pow(1 - r.rate, n.game - 1)) AS expected
        FROM said_pool p
        JOIN said_rate r USING (champion_id)
        CROSS JOIN (SELECT unnest([2, 3, 4, 5]) AS game) n
        GROUP BY n.game, p.player_id
    )
    GROUP BY game
),

-- ---------------------------------------------------------------- D. comfort picks in series of five games
five AS (
    SELECT series_id, min(started_at) FILTER (WHERE game_number = 1) AS start_at
    FROM g
    GROUP BY series_id
    HAVING max(game_number) = 5
),
five_players AS (
    SELECT p.series_id, p.player_id
    FROM played p
    JOIN five USING (series_id)
    GROUP BY p.series_id, p.player_id
    HAVING count(DISTINCT p.game_number) = 5
),
five_before AS (
    SELECT f.series_id, p.player_id, p.champion_id, count(*) AS n
    FROM five f
    JOIN played p ON p.started_at >= f.start_at - INTERVAL 365 DAY
                 AND p.started_at < f.start_at
                 AND p.series_id <> f.series_id
    GROUP BY f.series_id, p.player_id, p.champion_id
),
five_counted AS (
    SELECT series_id, player_id
    FROM five_before
    SEMI JOIN five_players USING (series_id, player_id)
    GROUP BY series_id, player_id
    HAVING sum(n) >= 40
),
comfort AS (
    SELECT p.game_number AS game, count(*) AS n_picks, count(*) FILTER (WHERE b.n >= 2) AS n_comfort
    FROM played p
    JOIN five_counted USING (series_id, player_id)
    LEFT JOIN five_before b USING (series_id, player_id, champion_id)
    GROUP BY p.game_number
),

-- ---------------------------------------------------------------- E. the ban on one champion
lcs AS (
    SELECT g.*
    FROM g JOIN series s USING (series_id)
    WHERE s.league = 'LCS' AND s.season = 2026
),
sides AS (
    SELECT series_id, game_id, game_number, blue_team_id AS team_id, red_team_id AS other_id FROM lcs
    UNION ALL
    SELECT series_id, game_id, game_number, red_team_id, blue_team_id FROM lcs
),
counted_sides AS (
    SELECT s.team_id, s.other_id,
           EXISTS (SELECT 1 FROM drafts d
                   WHERE d.game_id = s.game_id AND d.kind = 'ban'
                     AND d.team_id = s.team_id AND d.champion_id = x.ban_champion) AS banned_it
    FROM sides s CROSS JOIN params x
    WHERE EXISTS (SELECT 1 FROM drafts d
                  WHERE d.game_id = s.game_id AND d.kind = 'ban' AND d.team_id = s.team_id)
      AND NOT EXISTS (SELECT 1 FROM drafts d
                      WHERE d.series_id = s.series_id AND d.game_number < s.game_number
                        AND d.kind = 'pick' AND d.champion_id = x.ban_champion)
      AND NOT EXISTS (SELECT 1 FROM drafts d
                      WHERE d.game_id = s.game_id AND d.kind = 'ban'
                        AND d.team_id = s.other_id AND d.champion_id = x.ban_champion)
),

-- ---------------------------------------------------------------- all the figures
figures (figure, player_id, champion_id, game, value, out_of, day) AS (
    SELECT 'left', player_id, champion_id, game, n_open, NULL::BIGINT, NULL::DATE
    FROM our_picks
    UNION ALL
    SELECT 'last_year', player_id, champion_id, 0, n_before, n_year, day_before
    FROM last_year
    UNION ALL
    SELECT 'last_year_open', player_id, champion_id, game, is_open, NULL, NULL
    FROM last_year_open
    UNION ALL
    SELECT 'left_with', player_id, champion_id, game, n_open + is_open, NULL, NULL
    FROM last_year_open
    UNION ALL
    SELECT 'left_with_two', o.player_id, o.champion_id, o.game, o.n_open + o.is_open + t.is_open, NULL, NULL
    FROM last_year_open o
    JOIN last_year_open t USING (player_id, game)
    CROSS JOIN params x
    WHERE o.player_id = x.two_player AND t.champion_id = x.two_champion AND o.champion_id <> x.two_champion
    UNION ALL
    SELECT 'night_left', NULL, NULL, game, n_left, NULL, NULL
    FROM night_left
    UNION ALL
    SELECT 'night_said', NULL, NULL, game, n_said, NULL, NULL
    FROM night_said
    UNION ALL
    SELECT 'comfort', NULL, NULL, game, n_comfort, n_picks, NULL
    FROM comfort
    UNION ALL
    SELECT 'comfort_series', NULL, NULL, 0, count(DISTINCT series_id), NULL, NULL
    FROM five_counted
    UNION ALL
    SELECT 'ban_lyon', NULL, x.ban_champion, 0, count(*) FILTER (WHERE s.banned_it), count(*), NULL
    FROM counted_sides s CROSS JOIN params x
    WHERE s.team_id = x.lyon
    GROUP BY x.ban_champion
    UNION ALL
    SELECT 'ban_league', NULL, x.ban_champion, 0, count(*) FILTER (WHERE s.banned_it), count(*), NULL
    FROM counted_sides s CROSS JOIN params x
    WHERE s.team_id <> x.lyon AND s.other_id <> x.lyon
    GROUP BY x.ban_champion
)
SELECT f.figure, f.player_id, f.champion_id,
       CAST(f.game AS INTEGER) AS game,
       CAST(f.value AS BIGINT) AS value,
       CAST(f.out_of AS BIGINT) AS out_of,
       f.day,
       p.name AS player,
       c.name AS champion
FROM figures f
LEFT JOIN players p ON p.player_id = f.player_id
LEFT JOIN champions c ON c.champion_id = f.champion_id
ORDER BY f.figure, f.player_id, f.champion_id, f.game
