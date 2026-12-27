// 裝備縮圖：把小模型離屏渲染成圖片並快取
import * as THREE from 'three';
import { RARITY } from '../../data/items.js';
import { weaponLookOf } from '../../data/weaponLooks.js';
import { armorLookOf, accessoryLookOf, partLookOf } from '../../data/gearLooks.js';
import { buildWeapon } from '../entities/items/weaponModel.js';
import { buildArmor, buildAccessory, disposeModel } from '../entities/items/gearModels.js';
import { buildGearPart } from '../entities/items/gearPartModels.js';

const SIZE = 128;

/** 頭、褲子、鞋子、手套、副手拍照時的角度 [x, y, z] */
const PART_POSE = {
  head: [0.18, -0.5, 0],
  legs: [0.05, -0.3, 0],
  feet: [0.22, -0.4, 0],
  hands: [0.1, -0.3, 0.2],
  offhand: [0.05, -0.4, 0],
};

/**
 * 裝備縮圖：用一個小的離屏渲染器把裝備模型拍成圖片（data URL），依外觀快取。
 * UI 呼叫 game.itemIcons.get(item) 取得 <img src>。
 */
export class ItemIcons {
  constructor() {
    this.cache = new Map();
    this.renderer = null;
  }

  /** 第一次需要時才建立渲染器 */
  setup() {
    if (this.renderer) return;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(SIZE, SIZE);
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.AmbientLight('#ffffff', 1.1));
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(-1, 2, 3);
    this.scene.add(key);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
    this.camera.position.set(0, 0, 5);
  }

  key(item) {
    if (item.slot === 'weapon') return `w:${JSON.stringify(weaponLookOf(item))}`;
    return `${item.slot}:${item.key}:${item.rarity}`;
  }

  get(item) {
    if (!item) return null;
    const k = this.key(item);
    if (!this.cache.has(k)) this.cache.set(k, this.render(item));
    return this.cache.get(k);
  }

  build(item) {
    const gem = RARITY[item.rarity]?.rainbow ? '#f6ecff' : RARITY[item.rarity]?.color;
    if (item.slot === 'weapon') {
      const g = buildWeapon(weaponLookOf(item)).group;
      g.rotation.set(0, 0.35, -Math.PI / 4); // 斜放：柄在右上、劍尖在左下
      return g;
    }
    if (item.slot === 'armor') {
      const g = buildArmor(armorLookOf(item));
      g.rotation.set(0.15, -0.35, 0);
      return g;
    }
    if (PART_POSE[item.slot]) {
      const g = buildGearPart(item.slot, partLookOf(item));
      g.rotation.set(...PART_POSE[item.slot]);
      return g;
    }
    const g = buildAccessory(accessoryLookOf(item), gem);
    g.rotation.set(0.2, -0.4, 0);
    return g;
  }

  render(item) {
    try {
      this.setup();
      const obj = this.build(item);
      const holder = new THREE.Group();
      holder.add(obj);
      // 依外框置中並縮放到剛好填滿畫面
      const box = new THREE.Box3().setFromObject(holder);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      obj.position.sub(center);
      const half = Math.max(size.x, size.y) * 0.56;
      Object.assign(this.camera, { left: -half, right: half, top: half, bottom: -half });
      this.camera.updateProjectionMatrix();
      this.scene.add(holder);
      this.renderer.render(this.scene, this.camera);
      const url = this.renderer.domElement.toDataURL('image/png');
      this.scene.remove(holder);
      disposeModel(holder);
      return url;
    } catch {
      return null; // 不支援 WebGL 時 UI 會改顯示文字圖示
    }
  }

  dispose() {
    this.renderer?.dispose();
    this.cache.clear();
  }
}
