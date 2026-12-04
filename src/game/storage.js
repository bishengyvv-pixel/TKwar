// 本地存档：最高分、最好波数、静音。读写都容错。
const KEY = "sandsea-save";
const DEFAULTS = { highScore: 0, bestWave: 0, muted: false };

// localStorage 不可用时退回内存存档，游戏照常
export function openStorage() {
  try {
    const s = window.localStorage;
    s.setItem("sandsea-probe", "1");
    s.removeItem("sandsea-probe");
    return s;
  } catch (e) {
    const mem = new Map();
    return {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); }
    };
  }
}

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
