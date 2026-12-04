// 最小事件总线：只在离散事件上用（击杀、受伤、死亡、清场、拾取），
// 每帧的热路径仍直接调用，避免额外开销与顺序不确定。
export function createBus() {
  const map = new Map();
  return {
    on(name, fn) {
      let list = map.get(name);
      if (!list) map.set(name, (list = []));
      list.push(fn);
      return () => this.off(name, fn);
    },
    off(name, fn) {
      const list = map.get(name);
      if (!list) return;
      const i = list.indexOf(fn);
      if (i >= 0) list.splice(i, 1);
    },
    emit(name, payload) {
      const src = map.get(name);
      if (!src || !src.length) return;
      // 快照一份，允许监听器在回调里退订或再订阅；事件都是离散的，这点分配无妨
      const list = src.slice();
      for (let i = 0, n = list.length; i < n; i++) list[i](payload);
    },
    count(name) {
      const list = map.get(name);
      return list ? list.length : 0;
    }
  };
}
