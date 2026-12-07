// 共用數學工具

/** 線性內插，t 超過 1 時視為 1 */
export const lerp = (a, b, t) => a + (b - a) * Math.min(1, t);

/** 減速曲線（ease-out cubic），輸入會被限制在 0~1 */
export const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : 1 - Math.pow(1 - t, 3));

/** 角度換算到 -π ~ π */
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 往目標角度轉，走最短的方向 */
export function angleLerp(from, to, t) {
  let d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * Math.min(1, t);
}

/** XZ 平面距離 */
export const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
