import * as THREE from 'three';
import { buildHandItems, BODY_PIVOT } from './playerModel.js';

/**
 * VRM 人物（VRoid Studio 匯出）。
 * 對外介面和程式人物（buildPlayerModel）一樣：PlayerAnimator 照常轉 rightArm / leftArm / legs / body，
 * 這些在 VRM 版只是「虛擬關節」，每幀由 syncVrmPose() 換算成 VRM 骨架的轉動。
 *
 * 座標約定（和程式人物相同）：面向 +Z，角色右手在 -X；虛擬手臂、腿在轉動 0 時垂直往下（-Y）。
 * VRM 的標準化骨架在 T-pose 時手臂水平伸直，所以手臂要多乘一個「放下」的轉動 H。
 */

const TARGET_HEIGHT = 1.8; // 縮放到和程式人物差不多高（公尺）
const Y_FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // VRM 0.x 面向 -Z
const HANG = {
  right: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2),
  left: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2),
};
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _p2 = new THREE.Vector3();

/** 載入 VRM；檔案不存在或格式錯誤回傳 null（呼叫端改用程式人物） */
export async function loadVrm(url) {
  try {
    // 先看檔案在不在（dev server 找不到檔案會回傳 index.html），有才載入 VRM 程式庫，沒放模型的玩家不用多下載
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok || /html/.test(head.headers.get('content-type') || '')) return null;
    const [{ GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('@pixiv/three-vrm')]);
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(url);
    const vrm = gltf.userData.vrm;
    if (!vrm?.humanoid) return null;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    VRMUtils.rotateVRM0(vrm); // VRM 0.x 轉成面向 +Z
    vrm.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false; // 骨架動畫的網格外框不準，避免被誤裁掉
      }
    });
    return vrm;
  } catch (err) {
    console.info(`[VRM] 沒有載入 ${url}，改用程式人物。`, err?.message || err);
    return null;
  }
}

/** 用載入好的 VRM 組出和程式人物相同介面的模型 */
export function buildVrmPlayerModel(vrm) {
  const vrm0 = vrm.meta?.metaVersion === '0';
  const bone = (name) => vrm.humanoid.getNormalizedBoneNode(name);

  const root = new THREE.Group();
  const body = new THREE.Group(); // 轉身、前傾、蹲低都轉這一層（和程式人物相同）
  body.position.y = BODY_PIVOT;
  root.add(body);
  // 依 T-pose 外框縮放、腳底對齊地面（先量再放進階層，免得算到 body 的高度）
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const holder = new THREE.Group();
  holder.add(vrm.scene);
  body.add(holder);
  const scale = TARGET_HEIGHT / Math.max(0.1, box.max.y - box.min.y);
  holder.scale.setScalar(scale);
  holder.position.y = -BODY_PIVOT - box.min.y * scale;
  root.updateMatrixWorld(true);

  // 掛在骨頭上的東西：抵消 VRM 縮放，並把座標轉成「手臂垂直往下」的虛擬座標
  const socket = (boneName, side) => {
    const s = new THREE.Group();
    s.scale.setScalar(1 / scale);
    if (side) s.quaternion.copy(HANG[side]).invert();
    if (vrm0) s.quaternion.premultiply(Y_FLIP);
    bone(boneName)?.add(s);
    return s;
  };
  const dist = (a, b) => {
    const na = bone(a);
    const nb = bone(b);
    if (!na || !nb) return 0.25;
    return na.getWorldPosition(_p).distanceTo(nb.getWorldPosition(_p2));
  };
  const shoulderWidth = dist('leftUpperArm', 'rightUpperArm') || 0.34;
  const forearm = dist('rightLowerArm', 'rightHand');

  // 劍、釣竿掛在右手：手腕再往前一點是手掌
  const hand = buildHandItems();
  const rightHand = socket('rightHand', 'right');
  hand.swordPivot.position.y = hand.rod.position.y = -0.07;
  rightHand.add(hand.swordPivot, hand.rod);

  // 防具零件的掛點（data/gearLooks.js 的外觀 → entities/player/armorPieces.js）
  const chest = socket(bone('upperChest') ? 'upperChest' : 'chest');
  // 胸骨在身體中線上，胸甲往前、往下挪一點才不會被衣服蓋住（VRM 0.x 的骨頭座標前後相反）
  chest.position.set(0, -0.03 / scale, (vrm0 ? -0.03 : 0.03) / scale);
  const armorSockets = {
    chest,
    shoulderL: socket('leftUpperArm', 'left'),
    shoulderR: socket('rightUpperArm', 'right'),
    forearmL: socket('leftLowerArm', 'left'),
    forearmR: socket('rightLowerArm', 'right'),
    // VRoid 的上臂關節靠得近（約 0.25~0.35），用 0.42 換算，零件大小才接近身形
    sizeScale: THREE.MathUtils.clamp(shoulderWidth / 0.42, 0.45, 1),
    forearmY: -forearm * 0.55,
  };

  // 虛擬關節：PlayerAnimator 只寫 rotation，不放進場景
  const rightArm = new THREE.Object3D();
  rightArm.rotation.order = 'YXZ';
  const leftArm = new THREE.Object3D();
  const legs = [new THREE.Object3D(), new THREE.Object3D()]; // [右, 左]

  return {
    root,
    body,
    face: null,
    rightArm,
    leftArm,
    legs,
    ...hand,
    bodyPivot: BODY_PIVOT,
    weapon: null,
    armor: null,
    armorSockets,
    vrm,
    vrm0,
    bone,
  };
}

/** VRM 0.x 的骨架面向 -Z：把「面向 +Z」算出的轉動換到它的座標 */
function fix(q, vrm0) {
  if (vrm0) {
    q.x = -q.x;
    q.z = -q.z;
  }
  return q;
}

/** 每幀在 PlayerAnimator 之後呼叫：虛擬關節 → VRM 骨架，並更新頭髮擺動、表情 */
export function syncVrmPose(model, dt) {
  const { bone, vrm0 } = model;
  const setArm = (name, virtual, side) => {
    const n = bone(name);
    if (!n) return;
    _q.setFromEuler(virtual.rotation).multiply(HANG[side]);
    n.quaternion.copy(fix(_q, vrm0));
  };
  setArm('rightUpperArm', model.rightArm, 'right');
  setArm('leftUpperArm', model.leftArm, 'left');

  // 手肘微彎，比較自然
  const elbow = (name, sign) => {
    const n = bone(name);
    if (n) n.quaternion.copy(fix(_q.setFromEuler(_e.set(0, sign * 0.25, 0)), vrm0));
  };
  elbow('rightLowerArm', 1);
  elbow('leftLowerArm', -1);

  // 腿：大腿前後擺，往後擺時膝蓋彎
  const setLeg = (upper, lower, virtual) => {
    const x = virtual.rotation.x;
    bone(upper)?.quaternion.copy(fix(_q.setFromEuler(_e.set(x, 0, 0)), vrm0));
    // 虛擬腿 rotation.x 為正時腳往後擺
    bone(lower)?.quaternion.copy(fix(_q.setFromEuler(_e.set(Math.max(0, x) * 1.2 + 0.05, 0, 0)), vrm0));
  };
  setLeg('rightUpperLeg', 'rightLowerLeg', model.legs[0]);
  setLeg('leftUpperLeg', 'leftLowerLeg', model.legs[1]);

  model.vrm.update(dt);
}

/** 換 MToon 描邊色（BOSS 戰的青色描邊）；color 為 null 時還原 */
export function setVrmOutlineColor(model, color) {
  model.vrm.scene.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m?.outlineColorFactor) continue;
      if (!m.userData.baseOutline) m.userData.baseOutline = m.outlineColorFactor.clone();
      m.outlineColorFactor.copy(color ? new THREE.Color(color) : m.userData.baseOutline);
    }
  });
}
