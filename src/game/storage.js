// 本地存档：最高分、最好波数、静音。读写都容错。
const KEY = "sandsea-save";
const DEFAULTS = { highScore: 0, bestWave: 0, muted: false };

export function loadSave(storage) {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const data = JSON.parse(raw);
    return {
      highScore: Number.isFinite(data.highScore) ? data.highScore : 0,
      bestWave: Number.isFinite(data.bestWave) ? data.bestWave : 0,
      muted: data.muted === true
    };
  } catch (e) {
    return { ...DEFAULTS };
  }
}

export function writeSave(storage, data) {
  try {
    storage.setItem(KEY, JSON.stringify({
      highScore: data.highScore,
      bestWave: data.bestWave,
      muted: data.muted
    }));
    return true;
  } catch (e) {
    return false;
  }
}
