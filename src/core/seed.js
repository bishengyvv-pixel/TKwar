// 随机种子：?seed=12345 固定随机源（冒烟测试与问题复现）；不传则按时间取。
export function readSeed(search = location.search) {
  const raw = new URLSearchParams(search).get("seed");
  if (raw !== null && raw !== "") {
    const n = Number(raw);
    if (Number.isFinite(n)) return n >>> 0;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}
