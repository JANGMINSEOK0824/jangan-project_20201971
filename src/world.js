/**
 * world.js
 * 역할: 지형을 만들고, 블록을 찾고 바꾸고 다시 그린다.
 * 사용처: src/physics.js, src/player.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/scene.js
 *
 * NOTE: 여기서 physics.js나 player.js를 import 하면 안 된다. 이미 이 파일을 쓰고 있어서
 *       두 파일이 서로를 부르며 꼬인다 (순환 import).
 */

import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'; // 산·계곡 높이 계산용
import { CONFIG } from './config.js';
import { scene, camera } from './scene.js';

// ===== 4. 지형 =====
// [NEW] 그림 파일을 불러와 물체 겉면에 입힐 수 있는 형태(텍스처)로 바꿔 주는 도구
const textureLoader = new THREE.TextureLoader();

// [NEW] 지금은 화면에 잔디 블록만 있으므로 잔디 재질만 만든다
const grassMaterials = createBlockMaterials('grass');

// 월드의 모든 블록 지도: "x,y,z" → 블록 종류. 예: "10,5,-3" → 'grass'
// Map은 키를 주면 값을 바로 찾아 주는 사전이다 (ABAP의 HASHED TABLE과 비슷)
const blockMap = new Map();

// 어떤 블록의 바로 옆 여섯 칸으로 가는 방향 [x, y, z]
const NEIGHBOR_OFFSETS = [
  [1, 0, 0], [-1, 0, 0], // 좌우
  [0, 1, 0], [0, -1, 0], // 위아래
  [0, 0, 1], [0, 0, -1], // 앞뒤
];

// 노이즈: 완전한 무작위와 달리 가까운 곳끼리 값이 비슷해서 산처럼 부드럽게 이어진다
const terrainNoise = createTerrainNoise();

/**
 * TERRAIN_SEED로 정해지는 노이즈 도구를 만든다.
 *
 * @returns {SimplexNoise} 같은 번호면 항상 같은 값을 내는 노이즈
 *
 * NOTE: 번호를 정하지 않으면 새로고침할 때마다 지형이 달라진다.
 *       그러면 Part 8에서 저장한 블록이 엉뚱한 자리에 놓인다.
 */
function createTerrainNoise() {
  // 번호를 한 번 넣어 두면, 그 뒤로 나오는 숫자의 순서가 늘 똑같다
  THREE.MathUtils.seededRandom(CONFIG.TERRAIN_SEED);
  // SimplexNoise는 random()이 들어 있는 객체를 받아 그 숫자로 지형을 섞는다
  return new SimplexNoise({ random: () => THREE.MathUtils.seededRandom() });
}

/**
 * [NEW] 블록 종류 이름을 받아, 상자 여섯 면에 입힐 재질을 만든다.
 *
 * @param {string} blockType - CONFIG.BLOCK_TYPES에 있는 이름. 예: 'grass'
 * @returns {THREE.Material[]} 상자의 면 순서대로 늘어놓은 재질 6개
 *
 * 주의: 부를 때마다 그림을 다시 불러온다. 종류마다 한 번만 만들어 두고 계속 쓴다.
 */
function createBlockMaterials(blockType) {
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

/**
 * 블록 좌표를 blockMap에서 쓰는 글자 키로 바꾼다.
 *
 * @returns {string} "x,y,z" 모양의 키
 */
function getBlockKey(x, y, z) {
  return `${x},${y},${z}`;
}

/**
 * 노이즈로 (x, z) 자리의 지면 높이를 계산한다.
 *
 * @param {number} x - 블록의 좌우 좌표
 * @param {number} z - 블록의 앞뒤 좌표
 * @returns {number} 맨 위 블록의 y좌표 (0 ~ MAX_TERRAIN_HEIGHT - 1)
 */
function getTerrainHeight(x, z) {
  // 좌표에 작은 수를 곱하면 노이즈를 천천히 훑게 되어 산이 넓고 완만해진다
  const noiseValue = terrainNoise.noise(x * CONFIG.NOISE_SCALE, z * CONFIG.NOISE_SCALE);
  // 노이즈는 -1 ~ 1 사이로 나온다. 높이로 쓰기 쉽게 0 ~ 1 사이로 바꾼다
  const heightRatio = (noiseValue + 1) / 2;
  // y가 0부터 시작하므로 1을 빼야 쌓인 블록 수가 최대 높이를 넘지 않는다.
  // 블록은 정수 자리에만 놓이므로 반올림한다
  return Math.round(heightRatio * (CONFIG.MAX_TERRAIN_HEIGHT - 1));
}

/**
 * 높이를 보고 블록 종류를 정한다.
 *
 * @param {number} y - 블록의 높이
 * @param {number} surfaceY - 그 자리의 지면 높이
 * @returns {string} 블록 종류
 */
function getBlockTypeAt(y, surfaceY) {
  // TODO: Part 9에서 y와 surfaceY를 비교해 눈·흙·돌을 나눈다. 지금은 잔디뿐이라 쓰지 않는다
  return 'grass';
}

/** 고정 크기 지형의 모든 블록을 blockMap에 적는다. (아직 화면에는 그리지 않는다) */
function fillTerrainBlocks() {
  // 월드 한가운데가 (0, 0)이 되도록 절반만큼 마이너스 쪽(왼쪽·앞쪽)에서 시작한다
  const start = -CONFIG.WORLD_SIZE / 2;
  const end = start + CONFIG.WORLD_SIZE;

  for (let x = start; x < end; x++) {
    for (let z = start; z < end; z++) {
      addTerrainColumn(x, z);
    }
  }
}

/** (x, z) 자리에 바닥부터 지면까지 블록을 한 줄로 쌓는다. */
function addTerrainColumn(x, z) {
  const surfaceY = getTerrainHeight(x, z);
  for (let y = 0; y <= surfaceY; y++) {
    // NOTE: 자연 지형은 플레이어가 바꾼 블록이 아니므로 setBlock을 거치지 않고 바로 넣는다
    blockMap.set(getBlockKey(x, y, z), getBlockTypeAt(y, surfaceY));
  }
}

/** 여섯 옆 칸 중 하나라도 비어 있으면(겉으로 드러났으면) true를 돌려준다. */
function isExposedBlock(x, y, z) {
  return NEIGHBOR_OFFSETS.some(
    ([dx, dy, dz]) => !blockMap.has(getBlockKey(x + dx, y + dy, z + dz))
  );
}

/**
 * blockMap에서 겉으로 드러난 블록의 좌표만 골라낸다.
 *
 * @returns {number[][]} [x, y, z] 좌표 목록
 *
 * PERF: 사방이 막힌 땅속 블록은 어차피 보이지 않는다. 빼면 그릴 양이 크게 줄어든다.
 */
function getExposedBlocks() {
  // "10,5,-3" 같은 키를 쉼표로 잘라 숫자 [10, 5, -3]으로 되돌린다
  const allPositions = [...blockMap.keys()].map((key) => key.split(',').map(Number));
  return allPositions.filter(([x, y, z]) => isExposedBlock(x, y, z));
}

/**
 * 겉면 블록을 모두 담은 지형 물체를 만든다.
 *
 * @returns {THREE.InstancedMesh} 블록 수천 개가 들어 있는 물체 하나
 *
 * PERF: 블록마다 Mesh를 만들면 그래픽카드에 그리기 명령을 수천 번 보내야 해서 느리다.
 *       InstancedMesh는 같은 모양을 "위치 목록"과 함께 한꺼번에 그린다.
 *       [NEW] 면마다 재질이 달라 명령은 여섯 번이지만, 블록 수가 늘어도 여섯 번 그대로다.
 */
function createTerrainMesh() {
  const exposedBlocks = getExposedBlocks();
  // 가로·세로·높이가 1인 상자. 위치를 정수로 놓으면 빈틈없이 맞붙는다
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  // [NEW] 재질을 배열로 주면 면마다 다른 재질이 입혀진다
  const terrainMesh = new THREE.InstancedMesh(geometry, grassMaterials, exposedBlocks.length);

  // Matrix4는 위치·회전·크기를 한 번에 담는 숫자표다. 여기서는 위치만 적는다
  const blockMatrix = new THREE.Matrix4();
  exposedBlocks.forEach(([x, y, z], index) => {
    blockMatrix.makeTranslation(x, y, z);
    terrainMesh.setMatrixAt(index, blockMatrix);
  });
  return terrainMesh;
}

// 지도를 먼저 다 채워야 어떤 블록이 막혀 있는지 알 수 있다. 순서를 바꾸면 안 된다
fillTerrainBlocks();
// 블록이 바뀌면 새 지형으로 갈아 끼워야 하므로 const가 아닌 let으로 기억해 둔다
let terrainMesh = createTerrainMesh();
scene.add(terrainMesh);

/**
 * 바뀐 blockMap에 맞춰 지형을 처음부터 다시 만들어 갈아 끼운다.
 *
 * PERF: 바뀐 블록만 고치는 것보다 느리지만 코드가 훨씬 단순하다. 클릭할 때만 불러서 괜찮다.
 *       Part 6에서 청크로 나누면 청크 하나만 다시 만들면 되므로 더 빨라진다.
 */
export function refreshTerrainMesh() {
  scene.remove(terrainMesh);
  // 무대에서 빼도 그래픽카드 메모리에는 남아 있다. 직접 비우지 않으면 클릭할수록 쌓인다
  // [NEW] 재질은 새 지형도 같이 쓰므로 비우지 않는다. 비우면 클릭할 때마다 다시 준비하느라 느려진다
  terrainMesh.geometry.dispose();
  terrainMesh.dispose();

  terrainMesh = createTerrainMesh();
  scene.add(terrainMesh);
}

// ===== 5. 블록 조작 =====
// 플레이어가 바꾼 블록만 적는 기록장. 부순 자리는 null로 적는다 (Part 8에서 저장할 내용)
const changedBlocks = new Map();

// Three.js는 화면 좌표를 -1 ~ 1로 센다. 그래서 (0, 0)이 조준점이 있는 한가운데다
const SCREEN_CENTER = new THREE.Vector2(0, 0);

// Raycaster: 눈에서 보이지 않는 직선을 쏘아 무엇에 맞는지 알려 주는 도구 (레이저 포인터와 비슷)
const raycaster = new THREE.Raycaster();
// 이 거리보다 멀리 있는 블록은 맞지 않은 것으로 친다
raycaster.far = CONFIG.REACH_DISTANCE;

/** 그 자리에 단단한 블록이 있으면 true를 돌려준다. */
export function isSolidBlock(x, y, z) {
  return blockMap.has(getBlockKey(x, y, z));
}

/**
 * 블록을 놓고, 플레이어가 바꿨다는 기록을 남긴다.
 *
 * 주의: 지도만 바꾼다. 화면에 보이게 하려면 refreshTerrainMesh()를 불러야 한다.
 *       나눠 둔 이유는 여러 블록을 바꿀 때 마지막에 한 번만 다시 그리기 위해서다.
 */
export function setBlock(x, y, z, type) {
  const blockKey = getBlockKey(x, y, z);
  blockMap.set(blockKey, type);
  changedBlocks.set(blockKey, type);
}

/**
 * 블록을 없애고, 플레이어가 부쉈다는 기록을 남긴다.
 *
 * 주의: setBlock과 마찬가지로 화면은 refreshTerrainMesh()를 불러야 바뀐다.
 */
export function removeBlock(x, y, z) {
  const blockKey = getBlockKey(x, y, z);
  blockMap.delete(blockKey);
  // 지우지 않고 null을 적는다. 그래야 "원래 있던 블록을 부쉈다"는 사실이 남는다
  changedBlocks.set(blockKey, null);
}

/**
 * 조준점이 가리키는 블록과 맞은 면을 찾는다.
 *
 * @returns {{position: THREE.Vector3, normal: THREE.Vector3} | null}
 *   position은 블록 좌표, normal은 맞은 면이 바라보는 방향. 닿는 블록이 없으면 null
 */
export function getTargetBlock() {
  raycaster.setFromCamera(SCREEN_CENTER, camera);
  // 맞은 것들이 가까운 순서로 나온다. 맨 앞(0번)이 눈에 보이는 블록이다
  const [nearestHit] = raycaster.intersectObject(terrainMesh);
  if (!nearestHit) return null;

  // instanceId는 "몇 번째 블록에 맞았는가"다. 그 블록의 위치표를 꺼내 좌표로 바꾼다
  const blockMatrix = new THREE.Matrix4();
  terrainMesh.getMatrixAt(nearestHit.instanceId, blockMatrix);
  const position = new THREE.Vector3().setFromMatrixPosition(blockMatrix);
  return { position, normal: nearestHit.face.normal };
}
