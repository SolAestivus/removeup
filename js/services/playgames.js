// Google Play Games — placeholder. Local statistics already work (see stats in app.js); this is where
// the same events get forwarded to the player's Play Games profile once the Android build exists.
//
// Suggested achievement / leaderboard ids to create in the Play Console:
//   ach_first_win, ach_beat_normal, ach_ten_wins, ach_series_sweep
//   lb_wins_normal (most wins on Normal)

export function createNoPlayGames() {
  return {
    provider: 'none',
    async signIn() {
      return { ok: false, reason: 'unavailable' };
    },
    isSignedIn() {
      return false;
    },
    /** Called after every finished game. */
    async submitGameResult(/* { difficulty, won, turns, sessionMode } */) {},
    /** Called when a Best-of Series ends. */
    async submitMatchResult(/* { difficulty, won, bestOf } */) {},
    async unlockAchievement(/* id */) {},
    async submitScore(/* leaderboardId, value */) {},
  };
}
