// 生成重构基线 JSON。基线是"重构前后行为一致"的判定依据，只在确认要改行为时才重跑。
//   node scripts/golden.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { waveSnapshots, upgradeSnapshots, damageSnapshots } from "../tests/golden/snapshots.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "tests", "golden");

function write(name, data) {
  const file = join(OUT, name);
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  console.log("写入 " + file);
}

const meta = { generatedAt: new Date().toISOString(), note: "重构前基线；改动需有明确理由" };

write("wave-spec.json", { meta, ...waveSnapshots() });
write("upgrades.json", { meta, ...upgradeSnapshots() });
write("damage.json", { meta, ...damageSnapshots() });
