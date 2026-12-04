import test from "node:test";
import assert from "node:assert/strict";
import { createBus } from "../src/core/events.js";

test("订阅后收到负载，参数原样透传", () => {
  const bus = createBus();
  const seen = [];
  bus.on("enemy:killed", (e) => seen.push(e));
  const enemy = { type: "drone", x: 3 };
  bus.emit("enemy:killed", enemy);
  assert.equal(seen.length, 1);
  assert.equal(seen[0], enemy);
});

test("多个监听器按注册顺序同步执行", () => {
  const bus = createBus();
  const order = [];
  bus.on("wave:cleared", () => order.push(1));
  bus.on("wave:cleared", () => order.push(2));
  bus.emit("wave:cleared");
  assert.deepEqual(order, [1, 2]);
});

test("off 与 on 返回的退订函数都能移除监听", () => {
  const bus = createBus();
  let a = 0;
  let b = 0;
  const fa = () => { a++; };
  const fb = () => { b++; };
  bus.on("shot", fa);
  const offB = bus.on("shot", fb);
  bus.off("shot", fa);
  bus.emit("shot");
  assert.equal(a, 0);
  assert.equal(b, 1);
  offB();
  bus.emit("shot");
  assert.equal(b, 1);
});

test("没有监听器时 emit 不报错，也不影响其它事件", () => {
  const bus = createBus();
  assert.doesNotThrow(() => bus.emit("pickup", { x: 1 }));
  let hit = 0;
  bus.on("player:hit", () => { hit++; });
  bus.emit("pickup");
  bus.emit("player:hit", 7);
  assert.equal(hit, 1);
});

test("监听器在回调里退订自己不会漏掉其它监听器", () => {
  const bus = createBus();
  const order = [];
  const off = bus.on("player:died", () => { order.push("a"); off(); });
  bus.on("player:died", () => order.push("b"));
  bus.emit("player:died");
  bus.emit("player:died");
  assert.deepEqual(order, ["a", "b", "b"]);
});

test("count 反映当前监听器数量", () => {
  const bus = createBus();
  assert.equal(bus.count("shot"), 0);
  const off = bus.on("shot", () => {});
  bus.on("shot", () => {});
  assert.equal(bus.count("shot"), 2);
  off();
  assert.equal(bus.count("shot"), 1);
});
