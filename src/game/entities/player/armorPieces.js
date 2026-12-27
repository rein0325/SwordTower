import * as THREE from 'three';
import { charToon as toon, mesh, addOutline } from '../../world/core/materials.js';
import { disposeModel } from '../items/gearModels.js';

/**
 * 穿在身上的防具零件：依防具外觀（data/gearLooks.js › ARMOR_LOOKS）在角色的掛點加上胸甲、肩甲、護腕。
 * 掛點 model.armorSockets 由程式人物（playerModel.js）或 VRM 人物（vrmModel.js）提供，
 * 座標以程式人物為準，VRM 依 sizeScale 縮放。
 *   coat 外套：不加零件（角色本身的衣服）
 *   mail 鎖甲：皮革小肩甲＋護腕
 *   plate 胸甲：胸甲板＋中央稜線＋大肩甲＋金屬護腕
 */
export function setArmorLook(model, look) {
  const sockets = model.armorSockets;
  if (!sockets) return;
  const key = JSON.stringify(look || null);
  if (model.armor?.key === key) return;
  if (model.armor) {
    for (const g of model.armor.groups) {
      g.parent?.remove(g);
      disposeModel(g);
    }
  }
  const groups = [];
  const k = sockets.sizeScale;
  const put = (socketName, build) => {
    const g = new THREE.Group();
    g.scale.setScalar(k);
    build(g);
    addOutline(g, 0.012);
    sockets[socketName].add(g);
    groups.push(g);
    return g;
  };

  if (look && look.type !== 'coat') {
    const plate = look.type === 'plate';
    const main = toon(look.color);
    const trim = toon(look.trim);
    const padMat = plate ? main : trim;

    if (plate) {
      put('chest', (g) => {
        const shell = mesh(new THREE.SphereGeometry(0.3, 16, 12, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.22, Math.PI * 0.5), main);
        shell.material.side = THREE.DoubleSide;
        shell.scale.set(1.05, 1.05, 0.95);
        const ridge = mesh(new THREE.BoxGeometry(0.035, 0.34, 0.05), trim);
        ridge.position.set(0, 0.02, 0.27);
        g.add(shell, ridge);
      });
    }
    // 肩甲：掛在上臂起點，跟著手臂動
    for (const side of ['L', 'R']) {
      put(`shoulder${side}`, (g) => {
        const r = plate ? 0.16 : 0.12;
        const pad = mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), padMat);
        pad.scale.set(1.1, 0.75, 1.1);
        pad.position.y = -0.02;
        g.add(pad);
        if (plate) {
          const rim = mesh(new THREE.TorusGeometry(r * 1.05, 0.018, 4, 16), trim);
          rim.rotation.x = Math.PI / 2;
          rim.position.y = -0.03;
          g.add(rim);
        }
      });
      // 護腕：前臂中段
      put(`forearm${side}`, (g) => {
        const bracer = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.16, 10), plate ? main : toon('#5a3a24'));
        bracer.position.y = sockets.forearmY / k;
        g.add(bracer);
      });
    }
  }
  model.armor = { key, groups };
}
