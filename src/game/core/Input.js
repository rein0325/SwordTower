// 鍵盤滑鼠狀態與輸入緩衝（提早按下的指令保留一小段時間）
const BUFFER_MS = 220; // 輸入緩衝：提早按下的指令會保留一小段時間

export class Input {
  constructor(el) {
    this.el = el;
    this.keys = new Set();
    this.pressed = new Map(); // code -> 按下的時間
    this.mdx = 0;
    this.mdy = 0;

    this.onKeyDown = (e) => {
      // 在輸入框打字（例如登入演出輸入名字）時不當成遊戲操作
      if (e.target instanceof HTMLElement && e.target.matches('input, textarea')) return;
      if (['Space', 'Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.set(e.code, performance.now());
      this.keys.add(e.code);
    };
    this.onKeyUp = (e) => this.keys.delete(e.code);
    this.onMouseDown = (e) => {
      const code = `Mouse${e.button}`;
      this.keys.add(code);
      this.pressed.set(code, performance.now());
    };
    this.onMouseUp = (e) => this.keys.delete(`Mouse${e.button}`);
    this.onMouseMove = (e) => {
      if (document.pointerLockElement === this.el) {
        this.mdx += e.movementX;
        this.mdy += e.movementY;
      }
    };
    this.onContext = (e) => e.preventDefault();
    this.onBlur = () => this.keys.clear();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    el.addEventListener('contextmenu', this.onContext);
    window.addEventListener('blur', this.onBlur);
  }

  down(code) {
    return this.keys.has(code);
  }

  /** 若這個按鍵在緩衝時間內被按下，回傳 true 並消耗掉 */
  consume(code) {
    const t = this.pressed.get(code);
    if (t === undefined) return false;
    this.pressed.delete(code);
    return performance.now() - t <= BUFFER_MS;
  }

  takeMouse() {
    const d = { x: this.mdx, y: this.mdy };
    this.mdx = 0;
    this.mdy = 0;
    return d;
  }

  clear() {
    this.keys.clear();
    this.pressed.clear();
    this.mdx = this.mdy = 0;
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.el.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.el.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('blur', this.onBlur);
  }
}
