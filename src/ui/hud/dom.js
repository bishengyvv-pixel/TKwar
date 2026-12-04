// HUD 的 DOM 小工具：只在值真正变化时才写 DOM，避免每帧无谓的重排。
export function $(id) {
  return document.getElementById(id);
}

export function setText(node, text) {
  if (node._t !== text) {
    node._t = text;
    node.textContent = text;
  }
}

export function setWidth(node, ratio) {
  const v = Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10;
  if (node._w !== v) {
    node._w = v;
    node.style.width = v + "%";
  }
}

export function setClass(node, name, on) {
  const key = "_c_" + name;
  if (node[key] !== !!on) {
    node[key] = !!on;
    node.classList.toggle(name, !!on);
  }
}

export { formatInt } from "./format.js";
