// 环境：天空、太阳、云、远景台地、地面与道路、场地道具、灯光与阴影。
import * as THREE from "three";
import { makeRng } from "../../core/rng.js";
import { createLights, LIGHT_DIR } from "./lights.js";
import { createSky, SUN_DIR } from "./sky.js";
import { createLand } from "./land.js";
import { createProps } from "./props.js";

export { LIGHT_DIR };

export function buildEnvironment(scene) {
  const rng = makeRng(20241204);
  const root = new THREE.Group();
  scene.add(root);

  const { setShadowCenter } = createLights(scene);
  const { sky, sunDisc, cloudMeshes } = createSky(root, rng);
  createLand(root, rng);
  const { obstacles, destroyProp, resetProps } = createProps(root, rng);

  function update(dt, camera) {
    sky.position.copy(camera.position);
    sunDisc.position.copy(camera.position).addScaledVector(SUN_DIR, 470);
    sunDisc.lookAt(camera.position);
    for (const c of cloudMeshes) {
      c.main.rotation.y += dt * c.speed;
      c.outline.rotation.y = c.main.rotation.y;
    }
  }

  return { root, obstacles, update, destroyProp, resetProps, setShadowCenter };
}
