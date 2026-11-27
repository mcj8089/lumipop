import * as THREE from "three";

/**
 * Pointer + keyboard input for the board.
 *
 * The pointer is unprojected onto the z=0 play plane; touch drags aim and fire
 * on release, mouse moves aim and clicks fire. Keyboard mirrors the same calls
 * so the game can be played without a mouse.
 */
export class Input {
  constructor({ canvas, camera, hooks, board }) {
    this.canvas = canvas;
    this.camera = camera;
    this.hooks = hooks || {};
    this.board = board;
    this.enabled = false;
    this.pointerDown = false;
    this.pointerType = "mouse";
    this.lastAim = null;
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._onMove = this._onMove.bind(this);
    this._onDown = this._onDown.bind(this);
    this._onUp = this._onUp.bind(this);
    this._onCancel = this._onCancel.bind(this);
    this._onKey = this._onKey.bind(this);
    canvas.addEventListener("pointermove", this._onMove);
    canvas.addEventListener("pointerdown", this._onDown);
    canvas.addEventListener("pointerup", this._onUp);
    canvas.addEventListener("pointercancel", this._onCancel);
    canvas.addEventListener("pointerleave", this._onCancel);
    window.addEventListener("keydown", this._onKey);
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (!on) {
      this.pointerDown = false;
      this.lastAim = null;
    }
  }

  /** Convert client coordinates into a world point on the play plane. */
  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const point = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.plane, point);
    return hit ? point : null;
  }

  _aimAt(clientX, clientY) {
    if (!this.enabled) return;
    const point = this.pick(clientX, clientY);
    if (!point) return;
    this.lastAim = point;
    if (this.hooks.onAim) this.hooks.onAim(point);
  }

  _onMove(e) {
    if (!this.enabled) return;
    if (e.pointerType === "touch" && !this.pointerDown) return;
    this._aimAt(e.clientX, e.clientY);
    if (this.pointerDown && e.cancelable) e.preventDefault();
  }

  _onDown(e) {
    if (!this.enabled) return;
    this.pointerDown = true;
    this.pointerType = e.pointerType || "mouse";
    this._aimAt(e.clientX, e.clientY);
    if (e.cancelable) e.preventDefault();
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* pointer capture is best-effort */
    }
    if (this.hooks.onPress) this.hooks.onPress();
    // Mouse fires on press for a snappy feel; touch releases on pointerup.
    if (this.pointerType === "mouse" && this.hooks.onRelease) this.hooks.onRelease();
  }

  _onUp(e) {
    if (!this.enabled) {
      this.pointerDown = false;
      return;
    }
    if (this.pointerDown && this.pointerType !== "mouse") {
      this._aimAt(e.clientX, e.clientY);
      if (this.hooks.onRelease) this.hooks.onRelease();
    }
    this.pointerDown = false;
    if (e.cancelable) e.preventDefault();
  }

  _onCancel() {
    this.pointerDown = false;
  }

  _onKey(e) {
    if (!this.enabled) return;
    const key = e.key.toLowerCase();
    const h = this.hooks;
    if (key === "arrowleft" || key === "a") {
      if (h.onNudge) h.onNudge(-1);
      e.preventDefault();
    } else if (key === "arrowright" || key === "d") {
      if (h.onNudge) h.onNudge(1);
      e.preventDefault();
    } else if (key === " " || key === "enter") {
      if (h.onRelease) h.onRelease();
      e.preventDefault();
    } else if (key === "x") {
      if (h.onSwap) h.onSwap();
    } else if (key === "1") {
      if (h.onBooster) h.onBooster("bomb");
    } else if (key === "2") {
      if (h.onBooster) h.onBooster("rainbow");
    } else if (key === "3") {
      if (h.onBooster) h.onBooster("fire");
    } else if (key === "p" || key === "escape") {
      if (h.onPause) h.onPause();
    } else if (key === "m") {
      if (h.onMute) h.onMute();
    }
  }

  dispose() {
    this.canvas.removeEventListener("pointermove", this._onMove);
    this.canvas.removeEventListener("pointerdown", this._onDown);
    this.canvas.removeEventListener("pointerup", this._onUp);
    this.canvas.removeEventListener("pointercancel", this._onCancel);
    this.canvas.removeEventListener("pointerleave", this._onCancel);
    window.removeEventListener("keydown", this._onKey);
  }
}
