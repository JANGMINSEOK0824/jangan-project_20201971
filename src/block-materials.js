/**
 * block-materials.js
 * 역할: 블록 종류별로 그림(텍스처)을 불러와 여섯 면에 입힐 재질을 만든다.
 * 사용처: src/world.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';

// ===== 4. 지형 (블록 재질) =====
// [NEW] 그림 파일을 불러와 물체 겉면에 입힐 수 있는 형태(텍스처)로 바꿔 주는 도구
const textureLoader = new THREE.TextureLoader();

/**
 * [NEW] 블록 종류 이름을 받아, 상자 여섯 면에 입힐 재질을 만든다.
 *
 * @param {string} blockType - CONFIG.BLOCK_TYPES에 있는 이름. 예: 'grass'
 * @returns {THREE.Material[]} 상자의 면 순서대로 늘어놓은 재질 6개
 *
 * 주의: 부를 때마다 그림을 다시 불러온다. 종류마다 한 번만 만들어 두고 계속 쓴다.
 */
export function createBlockMaterials(blockType) {
  const { color, textures } = CONFIG.BLOCK_TYPES[blockType];
  const topMaterial = createFaceMaterial(color, textures.top);
  const sideMaterial = createFaceMaterial(color, textures.side);
  const bottomMaterial = createFaceMaterial(color, textures.bottom);

  // NOTE: BoxGeometry는 면의 순서가 정해져 있다. 순서를 바꾸면 잔디가 옆이나 아래에 붙는다
  return [
    sideMaterial, sideMaterial,  // 오른쪽(+x), 왼쪽(-x)
    topMaterial, bottomMaterial, // 위(+y), 아래(-y)
    sideMaterial, sideMaterial,  // 뒤(+z), 앞(-z)
  ];
}

/**
 * [NEW] 한 면의 재질을 만든다. 처음에는 기본색이고, 그림을 다 불러오면 그림으로 바뀐다.
 *
 * @param {number} color - 그림이 없을 때 쓸 기본색
 * @param {string} texturePath - 그림 파일 경로
 * @returns {THREE.MeshLambertMaterial} 바로 쓸 수 있는 재질
 */
function createFaceMaterial(color, texturePath) {
  const material = new THREE.MeshLambertMaterial({ color });

  // [NEW] 그림은 인터넷으로 받아 오므로 시간이 걸린다. 다 받으면 이 함수가 나중에 불린다
  const applyTexture = (texture) => {
    // 16×16 그림을 크게 늘릴 때 점 사이를 섞지 않는다. 섞으면 흐릿해진다
    texture.magFilter = THREE.NearestFilter;
    // 멀리 있어 작게 보일 때는 미리 줄여 둔 그림을 쓴다. 안 그러면 움직일 때 점들이 지글거린다
    texture.minFilter = THREE.NearestMipmapLinearFilter;
    // 그림 파일의 색이 화면용(sRGB)임을 알려 준다. 빠뜨리면 색이 허옇게 뜬다
    texture.colorSpace = THREE.SRGBColorSpace;

    material.map = texture;
    // 재질 색은 그림 위에 곱해진다. 흰색으로 바꿔야 그림의 원래 색이 나온다
    material.color.set('white');
    // 그림이 없던 재질에 그림이 생겼으니 다시 준비하라고 Three.js에 알린다
    material.needsUpdate = true;
  };

  // [NEW] 실패하면 재질을 건드리지 않는다. 그래서 기본색이 그대로 남고 게임도 계속된다
  const warnMissingTexture = () => {
    console.warn(`텍스처를 불러오지 못해 기본색으로 보여 줍니다: ${texturePath}`);
  };

  // [NEW] 세 번째 자리는 진행률을 받는 함수인데, Three.js가 지원하지 않아 비워 둔다
  textureLoader.load(texturePath, applyTexture, undefined, warnMissingTexture);
  return material;
}
