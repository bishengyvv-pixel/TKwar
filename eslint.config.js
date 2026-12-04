// ESLint 扁平配置：查未定义变量，并守住分层依赖方向。
import js from "@eslint/js";

const browser = {
  window: "readonly",
  document: "readonly",
  location: "readonly",
  localStorage: "readonly",
  performance: "readonly",
  requestAnimationFrame: "readonly",
  cancelAnimationFrame: "readonly",
  navigator: "readonly",
  console: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  AudioContext: "readonly",
  webkitAudioContext: "readonly",
  ResizeObserver: "readonly",
  HTMLCanvasElement: "readonly",
  HTMLElement: "readonly",
  Image: "readonly",
  URLSearchParams: "readonly",
  fetch: "readonly",
  atob: "readonly",
  btoa: "readonly"
};

const node = {
  process: "readonly",
  console: "readonly",
  Buffer: "readonly",
  URL: "readonly",
  URLSearchParams: "readonly",
  fetch: "readonly",
  setTimeout: "readonly",
  clearTimeout: "readonly",
  setInterval: "readonly",
  clearInterval: "readonly",
  AbortController: "readonly",
  WebSocket: "readonly",
  atob: "readonly",
  btoa: "readonly"
};

const simForbidden = {
  paths: [
    { name: "three", message: "sim 层必须与渲染无关，不能 import three" }
  ],
  patterns: [
    { group: ["**/render/**"], message: "sim 层不能依赖 render 层" },
    { group: ["**/game/**"], message: "sim 层不能依赖 game 层" },
    { group: ["**/ui/**"], message: "sim 层不能依赖 ui 层" },
    { group: ["**/core/input.js", "**/core/audio.js"], message: "sim 层不能依赖浏览器外壳模块" }
  ]
};

const renderForbidden = {
  patterns: [
    { group: ["**/sim/**"], message: "render 层不能依赖 sim 层（逻辑与表现分离）" },
    { group: ["**/game/**"], message: "render 层不能依赖 game 层" },
    { group: ["**/ui/**"], message: "render 层不能依赖 ui 层" }
  ]
};

const coreForbidden = {
  patterns: [
    { group: ["**/sim/**", "**/game/**", "**/render/**", "**/ui/**"], message: "core 只放与业务无关的基础设施" }
  ]
};

const uiForbidden = {
  patterns: [
    { group: ["**/render/**"], message: "ui 不直接碰渲染层" }
  ]
};

export default [
  { ignores: ["dist/**", "node_modules/**", ".superpowers/**", "**/*.min.js"] },
  js.configs.recommended,
  {
    files: ["src/**/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: browser },
    rules: {
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
      "no-empty": ["error", { allowEmptyCatch: true }]
    }
  },
  {
    files: ["src/sim/**/*.js"],
    rules: {
      "no-restricted-imports": ["error", simForbidden],
      "no-restricted-globals": ["error", "window", "document", "location", "localStorage", "requestAnimationFrame", "performance"]
    }
  },
  {
    files: ["src/render/**/*.js"],
    rules: { "no-restricted-imports": ["error", renderForbidden] }
  },
  {
    files: ["src/core/**/*.js"],
    rules: { "no-restricted-imports": ["error", coreForbidden] }
  },
  {
    files: ["src/ui/**/*.js"],
    rules: { "no-restricted-imports": ["error", uiForbidden] }
  },
  {
    files: ["scripts/dev-client.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        ...browser,
        EventSource: "readonly",
        sessionStorage: "readonly"
      }
    }
  },
  {
    files: ["tests/**/*.js", "scripts/**/*.mjs", "src/dev/**/*.js"],
    languageOptions: { ecmaVersion: 2022, sourceType: "module", globals: node },
    rules: {
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }]
    }
  }
];
