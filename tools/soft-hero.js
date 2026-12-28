// 載入主角的頭並套上柔光材質：hero-soft.html（只有頭）和 hero-full.html（全身）共用
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { skinMaterial, hairMaterials, irisMaterial, corneaMaterial, lineMaterial, tuftMaterial, lin } from './soft-material.js';

/** anime：動漫比例版（定案的主角）；沒開是寫實比例的舊版。回傳 { group, info } */
export async function loadHead({ anime = true } = {}) {
  const gltf = await new GLTFLoader().loadAsync(`/models/${anime ? 'hero_anime' : 'hero_soft'}.glb?` + Date.now());
  const info = gltf.scene.userData;
  const hair = anime ? { core: tuftMaterial() } : hairMaterials(), shirt = new THREE.MeshPhysicalMaterial({ color: '#24507e', roughness: 0.8, sheen: 0.25, sheenColor: '#7f9fd0', sheenRoughness: 0.5, side: THREE.DoubleSide });
  shirt.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; varying float vE; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aData.b; vP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vE; varying vec3 vP;').replace('#include <color_fragment>', `#include <color_fragment>
      float e = (vE - 0.5) * 0.06; if (e < 0.0) discard; diffuseColor.rgb = mix(${lin('#b98a3c')}, diffuseColor.rgb, smoothstep(0.008, 0.0088, e)) * (0.6 + 0.4 * smoothstep(0.0, 0.0008, min(e, abs(e - 0.0084))));
      ${anime ? '// 針織布紋：一排排交錯的小斜線\n float wx = vP.x * 2600.0, wy = vP.y * 2600.0; diffuseColor.rgb *= 0.86 + 0.16 * sin(wx * 0.5 + 1.2 * sin(wy * 0.5)) * sin(wy * 0.5);' : ''}`);
  };
  const M = { skin: skinMaterial(info, anime ? { lips: 0.42, blush: 0.28, mouth: info.mouth, key: 'soft-skin-anime' } : {}), hair: hair.core, eyes: anime ? irisMaterial('#4b8fce', { size: 0.285, glint: 1.35 }) : irisMaterial('#4b86bd'), cornea: corneaMaterial(), shirt, soft: lineMaterial('#2a1414', {}), wet: lineMaterial('#e9b7ae'), brow: lineMaterial('#4a2f22'), lash: lineMaterial('#1c100e', { transparent: false, depthWrite: true }) };
  const order = { eyes: 0, wet: 1, soft: 2, cornea: 3, brow: 3, lash: 4 };
  for (const o of [...gltf.scene.children]) {
    const g = o.geometry;
    if (o.name === 'eyes' || o.name === 'cornea') g.attributes.uv.array.forEach((v, i, a) => { a[i] = 0.5 + v * 0.5; });
    if (!['soft', 'wet', 'lash', 'brow'].includes(o.name)) { g.setAttribute('aData', g.attributes.color); g.deleteAttribute('color'); }
    if (g.attributes._sm) g.setAttribute('aSm', g.attributes._sm);
    o.material = M[o.name]; o.renderOrder = order[o.name] ?? 0;
    if (['skin', 'hair', 'shirt'].includes(o.name)) { o.castShadow = o.name !== 'shirt'; o.receiveShadow = true; }
    if (o.name === 'eyes') o.receiveShadow = true;
    if (o.name === 'hair' && hair.edge) { const e = new THREE.Mesh(g, hair.edge); e.renderOrder = 6; e.receiveShadow = true; gltf.scene.add(e); }
  }
  return { group: gltf.scene, info };
}
