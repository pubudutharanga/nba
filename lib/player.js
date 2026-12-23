export const VIDEO_SRC = "/game.mp4";
export const MIN_LOADING_MS = 2200;
export const SLOW_NOTICE_MS = 8000;
export const STALL_TIMEOUT_MS = 30000;
export const FADE_OUT_MS = 220;
export const BUFFER_READY_RATIO = 0.95;

export const INITIAL_PLAYER_COUNT = 7346;
export const MIN_PLAYER_COUNT = 7300;
export const MAX_PLAYER_COUNT = 7400;
export const FIRST_TICK_MS = 900;
export const MIN_TICK_MS = 1200;
export const MAX_TICK_MS = 1700;
export const MIN_DELTA = 4;
export const MAX_DELTA = 24;

export function randomInt(min, max, rng = Math.random) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function getNextTickDelay(isFirst, rng = Math.random) {
  return isFirst ? FIRST_TICK_MS : randomInt(MIN_TICK_MS, MAX_TICK_MS, rng);
}

/**
 * Computes the next live counter value.
 * Alternates direction with magnitude in [4, 24] and bounces within [7300, 7400].
 */
export function getNextPlayerCount(current, direction, rng = Math.random) {
  const step = randomInt(MIN_DELTA, MAX_DELTA, rng);
  let dir = direction >= 0 ? 1 : -1;
  let next = current + dir * step;

  if (next > MAX_PLAYER_COUNT) {
    dir = -1;
    next = Math.max(MIN_PLAYER_COUNT, current - step);
  } else if (next < MIN_PLAYER_COUNT) {
    dir = 1;
    next = Math.min(MAX_PLAYER_COUNT, current + step);
  }

  return {
    value: next,
    direction: dir,
    nextDirection: -dir,
  };
}

export function getLoadingMessage(progress, isReady, isSlow) {
  if (isSlow && !isReady) return "Still loading — slower connection detected.";
  if (isReady || progress > 85) return "Almost ready…";
  if (progress >= 30) return "Loading assets…";
  return "Loading NBA 2K27…";
}

export function getBufferedRatio(video) {
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return 0;
  const { buffered, duration } = video;
  if (!buffered || buffered.length === 0) return 0;
  let covered = 0;
  for (let i = 0; i < buffered.length; i += 1) {
    const start = Math.max(0, buffered.start(i));
    const end = Math.min(duration, buffered.end(i));
    if (end > start) covered += end - start;
  }
  return Math.min(1, covered / duration);
}
