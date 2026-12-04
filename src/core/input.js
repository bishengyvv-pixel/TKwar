// 键鼠输入。按键用 KeyboardEvent.code；视角由鼠标位移控制，准星固定在屏幕中心。
const BLOCK = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouse = { x: 0, y: 0, ndcX: 0, ndcY: 0.2, left: false, right: false };
    this.clicked = { left: false, right: false };
    // 准星固定在屏幕中心：瞄准一律用屏幕中心射线
    this.aim = { ndcX: 0, ndcY: 0 };
    // 鼠标位移（像素），每帧由相机取走
    this.lookDX = 0;
    this.lookDY = 0;
    this.locked = false;
    this.wantLock = false;
    this.onLockLost = null;
    // 页面内操作的时间戳，用来识别浏览器外壳在点击后补发的窗口失焦
    this.lastGesture = -1e9;
    this.lastPointer = -1e9;
    this.onBlur = null;

    this._bindKeyboard();
    this._bindMouse();
    this._bindPage();
    this._listen();
  }

  _bindKeyboard() {
    this._onKeyDown = (e) => {
      if (BLOCK.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      this.justPressed.add(e.code);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this._onGesture = (e) => {
      // 按住按键时的自动重复不算新的操作，否则一直按住方向键会让真正的失焦被当成抖动
      if (e && e.type === "keydown") {
        if (e.repeat) return;
      } else {
        this.lastPointer = performance.now();
      }
      this.lastGesture = performance.now();
    };
  }

  _bindMouse() {
    this._onMouseMove = (e) => {
      this._setMouse(e.clientX, e.clientY);
      // 鼠标位移转视角。指针锁定时 movementX/Y 不受窗口边界限制；
      // 锁定被拒绝时浏览器仍给出该字段，作为退路
      if (!this.wantLock) return;
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      // 个别浏览器在锁定生效的瞬间会给出一次巨大的跳变，丢弃
      if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
      this.lookDX += dx;
      this.lookDY += dy;
    };
    this._onMouseDown = (e) => {
      this._setMouse(e.clientX, e.clientY);
      // 锁定被拒绝或被外壳抖动打断时，下一次点击画布再申请一次
      if (this.wantLock && !this.locked) this.lock();
      if (e.button === 0) {
        this.mouse.left = true;
        this.clicked.left = true;
      } else if (e.button === 2) {
        this.mouse.right = true;
        this.clicked.right = true;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouse.left = false;
      else if (e.button === 2) this.mouse.right = false;
    };
    this._onContext = (e) => {
      e.preventDefault();
    };
  }

  _bindPage() {
    this._onBlur = () => {
      // 页面内点击或按键后，外壳可能立刻补发一次窗口失焦；
      // 距最近一次页面内操作 200 毫秒内的失焦视为抖动，不清空按键也不触发暂停
      if (performance.now() - this.lastGesture < 200) return;
      this.clear();
      if (this.onBlur) this.onBlur();
    };
    this._onVisibility = () => {
      if (document.hidden) this.clear();
    };
    this._onLockChange = () => {
      const now = document.pointerLockElement === this.canvas;
      const was = this.locked;
      this.locked = now;
      if (was && !now && this.wantLock) {
        // 按 Esc 退出锁定时浏览器不一定把按键交给页面，这里补一次暂停；
        // 页面内点击后外壳补发的抖动同样会丢锁，200 毫秒内的不暂停
        if (performance.now() - this.lastPointer >= 200 && this.onLockLost) this.onLockLost();
      }
    };
  }

  _listen() {
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("mousemove", this._onMouseMove);
    this.canvas.addEventListener("mousedown", this._onMouseDown);
    window.addEventListener("mouseup", this._onMouseUp);
    this.canvas.addEventListener("contextmenu", this._onContext);
    window.addEventListener("blur", this._onBlur);
    window.addEventListener("pointerdown", this._onGesture, true);
    window.addEventListener("keydown", this._onGesture, true);
    document.addEventListener("visibilitychange", this._onVisibility);
    document.addEventListener("pointerlockchange", this._onLockChange);
  }

  _setMouse(cx, cy) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    this.mouse.x = cx;
    this.mouse.y = cy;
    this.mouse.ndcX = (cx / w) * 2 - 1;
    this.mouse.ndcY = -((cy / h) * 2 - 1);
  }

  down(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.justPressed.has(code);
  }

  // 进入战斗时申请指针锁定；失败或被拒绝时退回不锁定的鼠标位移视角
  lock() {
    this.wantLock = true;
    if (this.locked) return;
    const c = this.canvas;
    if (!c || !c.requestPointerLock) return;
    try {
      const r = c.requestPointerLock();
      if (r && typeof r.catch === "function") r.catch(() => {});
    } catch (e) {
      // 忽略：保持不锁定的退路
    }
  }

  // 离开战斗（菜单、暂停、升级、结算）时释放指针
  unlock() {
    this.wantLock = false;
    this.lookDX = 0;
    this.lookDY = 0;
    try {
      if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch (e) {
      // 忽略
    }
  }

  clear() {
    this.keys.clear();
    this.mouse.left = false;
    this.mouse.right = false;
    this.lookDX = 0;
    this.lookDY = 0;
  }

  endFrame() {
    this.justPressed.clear();
    this.clicked.left = false;
    this.clicked.right = false;
    this.lookDX = 0;
    this.lookDY = 0;
  }

  dispose() {
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);
    window.removeEventListener("mousemove", this._onMouseMove);
    this.canvas.removeEventListener("mousedown", this._onMouseDown);
    window.removeEventListener("mouseup", this._onMouseUp);
    this.canvas.removeEventListener("contextmenu", this._onContext);
    window.removeEventListener("blur", this._onBlur);
    window.removeEventListener("pointerdown", this._onGesture, true);
    window.removeEventListener("keydown", this._onGesture, true);
    document.removeEventListener("visibilitychange", this._onVisibility);
    document.removeEventListener("pointerlockchange", this._onLockChange);
  }
}
