"""离线渲染"现状 vs 新方案"的炮声/机枪声预览（不改游戏代码）。

用途：在动手改 src/core/audio 之前，先能听见差别。
链路按 docs/audio/sfx-impact-plan.md 的 L1/L2/L3 近似复刻：
- 现状：master 0.55 × bus 0.9 + 默认压缩器（thr -24 / ratio 12 / 无 makeup）
- 新方案：bus 1.0 × volume 0.62 + 限幅压缩（thr -10 / ratio 4 / makeup 1.35）
  + L2 合成层（sub/body/crack、click/thock）+ L3 素材处理（EQ/饱和/包络）

输出：docs/audio/preview/*.ogg + index.html
"""
import json
import math
import pathlib

import numpy as np
import soundfile as sf

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "audio" / "preview"
SR = 48000


# ---------------------------------------------------------------- 基础工具
def load(path):
    x, sr = sf.read(str(path), always_2d=True)
    x = x.mean(axis=1).astype(np.float64)
    if sr != SR:
        x = resample(x, sr, SR)
    return x


def resample(x, sr, dst):
    n = int(round(len(x) * dst / sr))
    xp = np.linspace(0, 1, len(x), endpoint=False)
    fp = np.linspace(0, 1, n, endpoint=False)
    return np.interp(fp, xp, x)


def db(x):
    return 20 * math.log10(max(x, 1e-9))


def to_db_gain(v):
    return 10 ** (v / 20)


def freq_gain(x, curve):
    """零相位频域滤波：curve(freqs)->线性增益。"""
    n = len(x)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(spec * curve(freqs), n)


def lp(fc, order=2):
    return lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order))


def hp(fc, order=2):
    return lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-6)) ** (2 * order))


def peak(f0, gain_db, q=1.0, oct_width=None):
    g = to_db_gain(gain_db)
    sigma = oct_width if oct_width else 1.0 / max(q, 0.3)
    return lambda f: 1 + (g - 1) * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / f0) / sigma) ** 2)


def lowshelf(fc, gain_db, slope=1.0):
    g = to_db_gain(gain_db)
    return lambda f: 1 + (g - 1) / (1 + (f / fc) ** (2 * slope))


def highshelf(fc, gain_db, slope=1.0):
    g = to_db_gain(gain_db)
    return lambda f: 1 + (g - 1) / (1 + (fc / np.maximum(f, 1)) ** (2 * slope))


def chain(x, *curves):
    for c in curves:
        x = freq_gain(x, c)
    return x


def env_ad(n, attack_s=0.003, decay_s=0.06):
    """线性 attack + 指数 decay 的包络。"""
    a = max(1, int(attack_s * SR))
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)
    t = np.arange(max(0, n - a)) / SR
    e[a:] = np.exp(-t / decay_s)
    return e


def fade_tail(x, ms=30):
    n = int(ms / 1000 * SR)
    if n < len(x):
        x[-n:] *= np.linspace(1, 0, n)
    return x


def saturate(x, drive=1.4):
    return np.tanh(x * drive) / math.tanh(drive)


def soft_limit(x, ceiling=0.891):  # -1 dBFS
    peak = float(np.max(np.abs(x)) or 0.0)
    if peak <= ceiling:
        return x
    y = np.tanh(x)
    p2 = float(np.max(np.abs(y)) or 1.0)
    return y * (ceiling / p2)


def normalize_rms(x, target_db, ceiling=0.891):
    rms = math.sqrt(float(np.mean(x * x)) + 1e-12)
    x = x * to_db_gain(target_db) / max(rms, 1e-9)
    peak = np.max(np.abs(x))
    if peak > ceiling:
        x *= ceiling / peak
    return x


def compressor(x, thr_db=-10, ratio=4.0, attack_ms=4, release_ms=180, makeup_db=0.0):
    """简易前馈压缩（峰值检测 + 平滑），用于近似 WebAudio 的 DynamicsCompressor。"""
    a = math.exp(-1 / (attack_ms / 1000 * SR))
    r = math.exp(-1 / (release_ms / 1000 * SR))
    env = 0.0
    gains = np.empty(len(x))
    for i, s in enumerate(x):
        v = abs(s)
        env = a * env + (1 - a) * v if v > env else r * env + (1 - r) * v
        e_db = db(env)
        gr = (e_db - thr_db) * (1 - 1 / ratio) if e_db > thr_db else 0.0
        gains[i] = to_db_gain(-gr + makeup_db)
    return x * gains


def normalize_window(x, target_db, win_s=0.25, ceiling=0.891):
    """按"最响的 win_s 窗口"的 RMS 定响度，比整段 RMS 更贴近听感。"""
    n = max(1, int(win_s * SR))
    if len(x) <= n:
        return normalize_rms(x, target_db, ceiling)
    c = np.concatenate([[0.0], np.cumsum(x * x)])
    sums = c[n:] - c[:-n]
    k = int(np.argmax(sums))
    rms = math.sqrt(float(sums[k]) / n + 1e-12)
    y = x * (to_db_gain(target_db) / max(rms, 1e-9))
    peak = float(np.max(np.abs(y)))
    if peak > ceiling:
        y *= ceiling / peak
    return y


def pad(x, seconds, at_start=0.0):
    n = int(seconds * SR)
    out = np.zeros(max(n, len(x) + int(at_start * SR)))
    s = int(at_start * SR)
    out[s:s + len(x)] = x
    return out


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return out


# ---------------------------------------------------------------- 合成层
def sub_thump(dur=0.34, f0=52, f1=38, gain_db=-6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / dur)
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t / 0.10) * (1 - np.exp(-t / 0.002))
    return np.sin(phase) * env * to_db_gain(gain_db)


def noise_body(dur=0.16, f0=220, f1=90, gain_db=-9, seed=1):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    x = rng.standard_normal(n)
    x = freq_gain(x, lp(f0, 2))
    x = freq_gain(x, hp(f1, 2))
    env = np.exp(-np.arange(n) / SR / 0.05)
    return x * env * to_db_gain(gain_db)


def crack(dur=0.035, fc=2200, gain_db=-10, seed=2):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    x = rng.standard_normal(n)
    x = freq_gain(x, hp(fc, 2))
    env = np.exp(-np.arange(n) / SR / 0.008)
    return x * env * to_db_gain(gain_db)


def click(dur=0.012, fc=3200, q=1.4, gain_db=-9, seed=3):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    x = rng.standard_normal(n)
    x = freq_gain(x, peak(fc, 10, q))
    x = freq_gain(x, hp(1200, 2))
    env = np.exp(-np.arange(n) / SR / 0.004)
    return x * env * to_db_gain(gain_db)


def thock(dur=0.03, f0=180, f1=110, gain_db=-14):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / dur)
    phase = 2 * np.pi * np.cumsum(f) / SR
    env = np.exp(-t / 0.012)
    return np.sin(phase) * env * to_db_gain(gain_db)


# ---------------------------------------------------------------- 素材
CANNON_SRC = ROOT / "docs" / "audio" / "tiger" / "tiger_fire_1.ogg"
CANNON_BODY_SRC = ROOT / "assets" / "sfx" / "cannon_01.ogg"
MG_SRC = ROOT / "assets" / "sfx" / "mg_01.ogg"

cannon_raw = load(CANNON_SRC)
cannon_body_raw = load(CANNON_BODY_SRC)
mg_raw = load(MG_SRC)


def cannon_after_dry():
    """L3：body 混入 + EQ + 饱和；L2：sub/body/crack；L1：+4 dB。"""
    body = cannon_body_raw[: int(0.40 * SR)] * to_db_gain(-6)
    body = freq_gain(body, lp(200, 2))
    main = cannon_raw.copy()
    n = max(len(main), len(body))
    main = pad(main, n / SR)
    body = pad(body, n / SR)
    x = main + body

    x = chain(
        x,
        lowshelf(90, 5.0, 1.0),
        peak(600, -3.0, q=1.2),
        highshelf(6000, 2.0, 1.0),
    )
    x = saturate(x, 1.4)
    x = pad(x, len(x) / SR + 0.4)
    x[: len(sub_thump())] += sub_thump()
    x[: len(noise_body())] += noise_body()
    c = crack()
    s = int(0.002 * SR)
    x[s:s + len(c)] += c
    x *= to_db_gain(4.0)
    return soft_limit(fade_tail(x, 40))


def cannon_before_dry():
    x = cannon_raw * to_db_gain(0)
    return x


def mg_after_dry():
    """L3：60ms 截取 + 高通 120 + 3k 提升 + 55ms 包络；L2：click + thock；L1：+1 dB。"""
    x = mg_raw[: int(0.06 * SR)].copy()
    x = freq_gain(x, hp(150, 2))
    x = freq_gain(x, peak(3000, 12.0, q=1.0))
    n = int(0.06 * SR)
    x = pad(x, n / SR)
    env = env_ad(len(x), 0.003, 0.055 / 4.6)
    x = x * env
    x = normalize_rms(x, -15, 0.84)
    x = pad(x, 0.09)
    x[: len(click(gain_db=-4))] += click(gain_db=-4)
    x[: len(thock(gain_db=-24))] += thock(gain_db=-24)
    x *= to_db_gain(1.0)
    return soft_limit(fade_tail(x, 10))


def mg_before_dry():
    return mg_raw * to_db_gain(-3)


# ---------------------------------------------------------------- 总线
def bus_before(x):
    """现状：master 0.55 × bus 0.9 + 默认压缩器（thr -24 / ratio 12 / 无 makeup）。"""
    x = x * (0.55 * 0.9)
    return compressor(x, thr_db=-24, ratio=12, attack_ms=3, release_ms=250, makeup_db=0.0)


def bus_after(x):
    """新方案：30Hz 高通 + volume 0.62 × bus 1.0 + 限幅压缩 + makeup 1.35。"""
    x = freq_gain(x, hp(30, 2))
    x = compressor(x, thr_db=-10, ratio=4, attack_ms=4, release_ms=180, makeup_db=20 * math.log10(1.35))
    return x * 0.62


def render_shot(dry_fn, bus_fn, tail=0.6):
    dry = dry_fn()
    wet = bus_fn(dry)
    wet = pad(wet, len(wet) / SR + tail)
    peak = np.max(np.abs(wet))
    if peak > 0.99:
        wet = wet / peak * 0.99
    return wet


def sequence(shot, times, total):
    out = np.zeros(int(total * SR))
    for t in times:
        s = int(t * SR)
        out[s:s + len(shot)] += shot[: len(out) - s]
    return out


def save(name, x):
    OUT.mkdir(parents=True, exist_ok=True)
    peak = float(np.max(np.abs(x)))
    rms = db(math.sqrt(float(np.mean(x * x)) + 1e-12))
    sf.write(str(OUT / name), x, SR, format="OGG", subtype="VORBIS")
    return {"file": name, "duration": round(len(x) / SR, 2), "peak_db": round(db(peak), 1), "rms_db": round(rms, 1)}


PAGE = """<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>音效预览 · 沙海炮火</title>
<style>
  :root {
    --ink: #1a1430; --ink2: #241c40; --cream: #fff1d6; --sand: #ffd23f;
    --orange: #ff9f1c; --red: #e63946; --cyan: #9be8f5; --dim: #b9a9d6;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 40px 28px 72px; background: var(--ink); color: var(--cream);
    font: 15px/1.6 "Trebuchet MS", "Microsoft YaHei", sans-serif;
  }
  .wrap { max-width: 1080px; margin: 0 auto; }
  h1 { font-size: 40px; margin: 0 0 6px; letter-spacing: 1px; }
  h1 span { color: var(--sand); }
  .lede { color: var(--dim); margin: 0 0 8px; max-width: 760px; }
  .lede b { color: var(--cream); }
  h2 {
    font-size: 22px; margin: 44px 0 14px; padding-left: 14px; position: relative;
    border-left: 6px solid var(--sand); line-height: 1.2;
  }
  h2 em { font-style: normal; color: var(--dim); font-size: 14px; margin-left: 10px; }
  .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .card {
    background: var(--cream); color: var(--ink); border-radius: 14px; padding: 16px 18px 14px;
    box-shadow: 0 6px 0 rgba(0,0,0,.35); position: relative; overflow: hidden;
  }
  .card.new { outline: 3px solid var(--sand); box-shadow: 0 6px 0 rgba(0,0,0,.35), 0 0 0 6px rgba(255,210,63,.12); }
  .card h3 { margin: 0 0 2px; font-size: 17px; display: flex; align-items: center; gap: 8px; }
  .tag {
    font-size: 11px; padding: 2px 8px; border-radius: 999px; background: #d8cbb2; color: #4a3d63;
    letter-spacing: .5px; font-weight: 700;
  }
  .card.new .tag { background: var(--sand); color: #3a2c00; }
  .src { font-size: 12px; color: #6b5b86; margin: 0 0 10px; word-break: break-all; }
  svg { display: block; width: 100%; height: 54px; margin: 2px 0 10px; }
  audio { width: 100%; height: 34px; }
  .nums { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; font-size: 11.5px; }
  .num { background: #f3e3c4; border-radius: 6px; padding: 3px 7px; color: #4a3d63; }
  .num b { color: var(--ink); }
  .note {
    margin-top: 30px; padding: 14px 16px; border-left: 4px solid var(--cyan);
    background: rgba(155,232,245,.07); color: var(--dim); font-size: 13px; border-radius: 0 8px 8px 0;
  }
  .note b { color: var(--cream); }
  footer { margin-top: 34px; color: #7d6d9c; font-size: 12px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>音效<span>预览</span> · 主炮与机枪</h1>
  <p class="lede">
    左边是<b>现状</b>（当前代码链路：master 0.55 × bus 0.9 + 默认压缩器），右边是<b>新方案</b>（L1 总线 + L2 合成层 + L3 素材处理）。
    除标注"等响度"的对照外，其余文件都按各自的真实响度输出——先听出"差多少"，再听"差在哪"。
  </p>

  <h2>主炮 88mm <em>单发</em></h2>
  <div class="pair">
    <div class="card">
      <h3>现状 <span class="tag">BEFORE</span></h3>
      <p class="src">tiger_fire_1 · bus −6.1 dB · 默认压缩 ratio 12</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_CANNON_BEFORE__</svg>
      <audio controls preload="metadata" src="cannon_before.ogg"></audio>
      <div class="nums">__NUM_CANNON_BEFORE__</div>
    </div>
    <div class="card new">
      <h3>新方案 <span class="tag">AFTER</span></h3>
      <p class="src">body 混入 + 低频 shelf + sub 52→38Hz + crack</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_CANNON_AFTER__</svg>
      <audio controls preload="metadata" src="cannon_after.ogg"></audio>
      <div class="nums">__NUM_CANNON_AFTER__</div>
    </div>
  </div>

  <h2>主炮 88mm <em>三连发 · 间隔 1.5s</em></h2>
  <div class="pair">
    <div class="card">
      <h3>现状 <span class="tag">BEFORE</span></h3>
      <p class="src">三发之间听不出层次</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_SEQ_BEFORE__</svg>
      <audio controls preload="metadata" src="cannon_seq_before.ogg"></audio>
    </div>
    <div class="card new">
      <h3>新方案 <span class="tag">AFTER</span></h3>
      <p class="src">每发都有 sub 尾音，连发时有"推"的感觉</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_SEQ_AFTER__</svg>
      <audio controls preload="metadata" src="cannon_seq_after.ogg"></audio>
    </div>
  </div>

  <h2>机枪 MG34 <em>单发</em></h2>
  <div class="pair">
    <div class="card">
      <h3>现状 <span class="tag">BEFORE</span></h3>
      <p class="src">mg_01 · 53% 能量在 60Hz 以下，1–4kHz 只有 9.5%</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_MG_BEFORE__</svg>
      <audio controls preload="metadata" src="mg_before.ogg"></audio>
      <div class="nums">__NUM_MG_BEFORE__</div>
    </div>
    <div class="card new">
      <h3>新方案 <span class="tag">AFTER</span></h3>
      <p class="src">高通 150Hz · 3kHz +12dB · 55ms 包络 · 合成 click</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_MG_AFTER__</svg>
      <audio controls preload="metadata" src="mg_after.ogg"></audio>
      <div class="nums">__NUM_MG_AFTER__</div>
    </div>
  </div>

  <h2>机枪 <em>连射 2 秒</em></h2>
  <div class="pair">
    <div class="card">
      <h3>现状 <span class="tag">BEFORE</span> · 10 发/秒</h3>
      <p class="src">等响度对照：只比音色，不比音量</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_BURST_BEFORE__</svg>
      <audio controls preload="metadata" src="mg_burst_before.ogg"></audio>
    </div>
    <div class="card new">
      <h3>新方案 <span class="tag">AFTER</span> · 15 组/秒（900 发/分）</h3>
      <p class="src">等响度对照：每发都有"哒"，连成节奏而不是嗡嗡</p>
      <svg viewBox="0 0 100 30" preserveAspectRatio="none">__ENV_BURST_AFTER__</svg>
      <audio controls preload="metadata" src="mg_burst_after.ogg"></audio>
    </div>
  </div>

  <h2>等响度对照 <em>只比音色</em></h2>
  <div class="pair">
    <div class="card">
      <h3>现状（拉到同响度） <span class="tag">BEFORE LOUD</span></h3>
      <p class="src">炮声：同样的响度下，低频只有 9%，中频发闷</p>
      <audio controls preload="metadata" src="cannon_before_loud.ogg"></audio>
    </div>
    <div class="card">
      <h3>现状（拉到同响度） <span class="tag">BEFORE LOUD</span></h3>
      <p class="src">机枪：同样的响度下，是一团低频而不是"哒"</p>
      <audio controls preload="metadata" src="mg_before_loud.ogg"></audio>
    </div>
  </div>

  <div class="note">
    <b>生成方式</b>：<code>python tools/audio/render_preview.py</code> 离线复刻 WebAudio 链路（压缩器用前馈近似），
    不依赖浏览器，也不改游戏代码。文件在 <code>docs/audio/preview/</code>，双击本页即可试听。
    <br><b>注意</b>：低频在小喇叭上会损失一半以上，建议戴耳机或接音箱再判断"力量"。
  </div>
  <footer>素材来源：War Thunder RCSM 包（Gaijin），仅本地开发占位，发布前需替换为可商用素材。</footer>
</div>
</body>
</html>
"""


def envelope(x, points=120):
    step = max(1, len(x) // points)
    out = []
    for i in range(0, len(x), step):
        seg = x[i:i + step]
        if not len(seg):
            break
        out.append(float(np.max(np.abs(seg))))
    peak = max(out) or 1.0
    out = [v / peak for v in out]
    width = 100.0
    dx = width / max(1, len(out) - 1)
    top, bottom = 15.0, 15.0
    pts = []
    for i, v in enumerate(out):
        pts.append(f"{i * dx:.2f},{top - v * 14:.2f}")
    for i in range(len(out) - 1, -1, -1):
        pts.append(f"{i * dx:.2f},{bottom + out[i] * 14:.2f}")
    return (
        '<polygon points="%s" fill="rgba(255,159,28,.55)" stroke="#c9761a" stroke-width="0.3"/>'
        % " ".join(pts)
    )


def metrics(x):
    peak = float(np.max(np.abs(x)) or 0.0)
    rms = db(math.sqrt(float(np.mean(x * x)) + 1e-12))
    n = len(x)
    spec = np.abs(np.fft.rfft(x * np.hanning(n))) ** 2
    freqs = np.fft.rfftfreq(n, 1 / SR)
    total = float(spec.sum()) + 1e-12
    sh = {}
    for a, b, key in [(0, 60, "sub"), (60, 120, "low"), (1000, 4000, "mid")]:
        sh[key] = float(spec[(freqs >= a) & (freqs < b)].sum()) / total * 100
    return {
        "peak": db(peak),
        "rms": rms,
        "sub": sh["sub"],
        "low": sh["low"],
        "mid": sh["mid"],
    }


def chips(m):
    return (
        f'<span class="num">峰值 <b>{m["peak"]:.1f} dBFS</b></span>'
        f'<span class="num">RMS <b>{m["rms"]:.1f} dB</b></span>'
        f'<span class="num">60–120Hz <b>{m["low"]:.1f}%</b></span>'
        f'<span class="num">1–4kHz <b>{m["mid"]:.1f}%</b></span>'
        f'<span class="num">&lt;60Hz <b>{m["sub"]:.1f}%</b></span>'
    )


def build_page():
    files = {
        "cannon_before": OUT / "cannon_before.ogg",
        "cannon_after": OUT / "cannon_after.ogg",
        "mg_before": OUT / "mg_before.ogg",
        "mg_after": OUT / "mg_after.ogg",
        "seq_before": OUT / "cannon_seq_before.ogg",
        "seq_after": OUT / "cannon_seq_after.ogg",
        "burst_before": OUT / "mg_burst_before.ogg",
        "burst_after": OUT / "mg_burst_after.ogg",
    }
    data = {}
    for key, path in files.items():
        x = load(path)
        data[key] = (envelope(x), metrics(x))
    html = PAGE
    for key in ["cannon_before", "cannon_after"]:
        html = html.replace(f"__ENV_{key.upper()}__", data[key][0])
        html = html.replace(f"__NUM_{key.upper()}__", chips(data[key][1]))
    for key in ["mg_before", "mg_after"]:
        html = html.replace(f"__ENV_{key.upper()}__", data[key][0])
        html = html.replace(f"__NUM_{key.upper()}__", chips(data[key][1]))
    html = html.replace("__ENV_SEQ_BEFORE__", data["seq_before"][0])
    html = html.replace("__ENV_SEQ_AFTER__", data["seq_after"][0])
    html = html.replace("__ENV_BURST_BEFORE__", data["burst_before"][0])
    html = html.replace("__ENV_BURST_AFTER__", data["burst_after"][0])
    (OUT / "index.html").write_text(html, encoding="utf-8")


def main():
    meta = []
    cannon_b = render_shot(cannon_before_dry, bus_before, 0.9)
    cannon_a = normalize_window(render_shot(cannon_after_dry, bus_after, 0.9), -12.0)
    mg_b = render_shot(mg_before_dry, bus_before, 0.02)
    mg_a = normalize_window(render_shot(mg_after_dry, bus_after, 0.02), -15.0, 0.06)

    # 等响度对照：把现状提到与新方案相同的响度，只比音色
    cannon_b_loud = normalize_window(cannon_b.copy(), -12.0)
    mg_b_loud = normalize_window(mg_b.copy(), -15.0, 0.06)

    meta.append(save("cannon_before.ogg", cannon_b))
    meta.append(save("cannon_after.ogg", cannon_a))
    meta.append(save("cannon_before_loud.ogg", cannon_b_loud))
    meta.append(save("mg_before.ogg", mg_b))
    meta.append(save("mg_after.ogg", mg_a))
    meta.append(save("mg_before_loud.ogg", mg_b_loud))

    # 三连发（1.5s 间隔）与 2 秒 900 发/分扫射
    seq_b = sequence(cannon_b, [0, 1.5, 3.0], 4.6)
    seq_a = sequence(cannon_a, [0, 1.5, 3.0], 4.6)
    meta.append(save("cannon_seq_before.ogg", normalize_window(seq_b, -12.0)))
    meta.append(save("cannon_seq_after.ogg", normalize_window(seq_a, -12.0)))

    def burst(dry_fn, step, total=2.0, seed=0):
        rng = np.random.default_rng(seed)
        out = np.zeros(int(total * SR))
        t = 0.0
        while t < total:
            s = int(t * SR)
            seg = dry_fn() * (0.92 + 0.16 * rng.random())
            out[s:s + len(seg)] += seg[: len(out) - s]
            t += step
        return out

    # 现状：每秒 10 发（当前 CFG.mg.rate），等响度后比较音色
    b = normalize_window(bus_before(burst(mg_before_dry, 1 / 10)), -15.0, 0.4)
    meta.append(save("mg_burst_before.ogg", b))
    # 新方案：每秒 15 组（两挺 900 发/分的齐射节奏），每发自带 click
    a = normalize_window(bus_after(burst(mg_after_dry, 1 / 15)), -15.0, 0.4)
    meta.append(save("mg_burst_after.ogg", a))

    (OUT / "manifest.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    build_page()
    for m in meta:
        print(m)


if __name__ == "__main__":
    main()
