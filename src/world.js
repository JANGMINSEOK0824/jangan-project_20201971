/**
 * world.js
 * 역할: 블록 지도를 관리하고, 플레이어 주변의 지형(청크)을 만들고 정리하며, 블록을 찾고 바꾼다.
 * 사용처: src/physics.js, src/player.js, main.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/scene.js, src/terrain.js, src/block-materials.js, src/storage.js
 *
 * NOTE: 여기서 physics.js나 player.js를 import 하면 안 된다. 이미 이 파일을 쓰고 있어서
 *       두 파일이 서로를 부르며 꼬인다 (순환 import).
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, camera } from './scene.js';
import { getBlockTypeAt, getTerrainHeight } from './terrain.js';
import { createBlockMaterials } from './block-materials.js';
import { loadChangedBlocks, saveChangedBlocks } from './storage.js'; // [NEW]

// ===== 4. 지형 =====
// 블록 종류 → 그 종류의 재질 6개. 모든 청크가 같이 쓰므로 종류마다 한 번만 만든다
const materialsByType = createMaterialsByType();

// 지금 만들어져 있는 청크의 모든 블록 지도: "x,y,z" → 블록 종류. 예: "10,5,-3" → 'grass'
// Map은 키를 주면 값을 바로 찾아 주는 사전이다 (ABAP의 HASHED TABLE과 비슷)
const blockMap = new Map();

// 어떤 블록의 바로 옆 여섯 칸으로 가는 방향 [x, y, z]
const NEIGHBOR_OFFSETS = [
  [1, 0, 0], [-1, 0, 0], // 좌우
  [0, 1, 0], [0, -1, 0], // 위아래
  [0, 0, 1], [0, 0, -1], // 앞뒤
];

/** CONFIG.BLOCK_TYPES에 있는 모든 종류의 재질을 미리 만들어 둔다. */
function createMaterialsByType() {
  const materials = new Map();
  for (const blockType of Object.keys(CONFIG.BLOCK_TYPES)) {
    materials.set(blockType, createBlockMaterials(blockType));
  }
  return materials;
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
 * 그 자리에 블록이 있는지(또는 청크를 만들면 있게 될지) 알려 준다.
 *
 * 옆 청크가 아직 없어도 답을 알 수 있다. 같은 자리의 땅 높이는 언제 계산해도 같기 때문이다.
 * 이 덕분에 청크 경계의 땅속에 쓸데없는 벽을 그리지 않는다.
 */
function hasBlockAt(x, y, z) {
  const blockKey = getBlockKey(x, y, z);
  // 만들어진 청크라면 blockMap이 정답이다
  if (blockMap.has(blockKey)) return true;
  if (getChunkAt(x, z)) return false;

  // 아직 없는 청크: 플레이어가 바꾼 기록을 먼저 보고, 없으면 자연 지형의 높이로 판단한다
  if (changedBlocks.has(blockKey)) return changedBlocks.get(blockKey) !== null;
  return y >= 0 && y <= getTerrainHeight(x, z);
}

/** 여섯 옆 칸 중 하나라도 비어 있으면(겉으로 드러났으면) true를 돌려준다. */
function isExposedBlock(x, y, z) {
  return NEIGHBOR_OFFSETS.some(
    ([dx, dy, dz]) => !hasBlockAt(x + dx, y + dy, z + dz) // 옆 청크까지 생각해서 확인
  );
}

/**
 * 청크 하나의 블록 중에서 겉으로 드러난 것만 골라, 종류별로 나눠 담는다.
 *
 * @param {Set<string>} blockKeys - 청크가 가진 블록의 키 목록
 * @returns {Map<string, number[][]>} 종류 → [x, y, z] 좌표 목록. 예: 'grass' → [[0, 5, 2], ...]
 *
 * PERF: 사방이 막힌 땅속 블록은 어차피 보이지 않는다. 빼면 그릴 양이 크게 줄어든다.
 */
function getExposedBlocksByType(blockKeys) {
  const positionsByType = new Map();
  for (const blockKey of blockKeys) {
    // "10,5,-3" 같은 키를 쉼표로 잘라 숫자 10, 5, -3으로 되돌린다
    const [x, y, z] = blockKey.split(',').map(Number);
    if (!isExposedBlock(x, y, z)) continue;

    const blockType = blockMap.get(blockKey);
    // 처음 나온 종류라면 빈 목록부터 만든다
    if (!positionsByType.has(blockType)) positionsByType.set(blockType, []);
    positionsByType.get(blockType).push([x, y, z]);
  }
  return positionsByType;
}

/**
 * 같은 종류의 블록을 모두 담은 물체 하나를 만든다.
 *
 * @param {string} blockType - 블록 종류
 * @param {number[][]} positions - 블록들의 [x, y, z] 좌표 목록
 * @returns {THREE.InstancedMesh} 블록 여러 개가 들어 있는 물체
 *
 * PERF: 블록마다 Mesh를 만들면 그래픽카드에 그리기 명령을 수천 번 보내야 해서 느리다.
 *       InstancedMesh는 같은 모양을 "위치 목록"과 함께 한꺼번에 그린다.
 *       면마다 재질이 달라 명령은 여섯 번이지만, 블록 수가 늘어도 여섯 번 그대로다.
 */
function createBlockMesh(blockType, positions) {
  // 가로·세로·높이가 1인 상자. 위치를 정수로 놓으면 빈틈없이 맞붙는다
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  // 재질을 배열로 주면 면마다 다른 재질이 입혀진다
  const materials = materialsByType.get(blockType); // 종류에 맞는 재질을 꺼내 쓴다
  const blockMesh = new THREE.InstancedMesh(geometry, materials, positions.length);

  // Matrix4는 위치·회전·크기를 한 번에 담는 숫자표다. 여기서는 위치만 적는다
  const blockMatrix = new THREE.Matrix4();
  positions.forEach(([x, y, z], index) => {
    blockMatrix.makeTranslation(x, y, z);
    blockMesh.setMatrixAt(index, blockMatrix);
  });
  return blockMesh;
}

/**
 * 청크 하나를 그리는 데 필요한 물체를 종류마다 하나씩 만든다.
 *
 * InstancedMesh 하나에는 재질을 한 벌만 입힐 수 있어서, 종류가 다르면 물체도 나눠야 한다.
 */
function createChunkMeshes(blockKeys) {
  const positionsByType = getExposedBlocksByType(blockKeys);
  return [...positionsByType].map(
    ([blockType, positions]) => createBlockMesh(blockType, positions)
  );
}

// ===== 5. 블록 조작 =====
// 플레이어가 바꾼 블록만 적는 기록장. 부순 자리는 null로 적는다
// [NEW] 지난번에 저장해 둔 기록으로 시작한다. 청크를 만들 때 이 기록을 덮어씌우므로 새로고침해도 그대로 보인다
// NOTE: 청크를 하나라도 만들기 전에 읽어야 한다. 이 파일이 처음 불릴 때 바로 읽으므로 순서가 지켜진다
const changedBlocks = loadChangedBlocks();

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
 * 주의: 지도만 바꾼다. 화면에 보이게 하려면 refreshChunkAt()을 불러야 한다.
 *       나눠 둔 이유는 여러 블록을 바꿀 때 마지막에 한 번만 다시 그리기 위해서다.
 */
export function setBlock(x, y, z, type) {
  const blockKey = getBlockKey(x, y, z);
  changedBlocks.set(blockKey, type);
  saveChangedBlocks(changedBlocks); // [NEW] 바꿀 때마다 저장해, 창을 갑자기 닫아도 남게 한다
  // 청크가 아직 없으면 기록만 남긴다. 나중에 청크를 만들 때 이 기록이 반영된다
  const chunk = getChunkAt(x, z);
  if (chunk) addBlockToChunk(chunk, blockKey, type);
}

/**
 * 블록을 없애고, 플레이어가 부쉈다는 기록을 남긴다.
 *
 * @returns {string|undefined} [NEW] 부순 블록의 종류. 파편 색을 정하는 데 쓴다. 블록이 없었으면 undefined
 *
 * 주의: setBlock과 마찬가지로 화면은 refreshChunkAt()을 불러야 바뀐다.
 */
export function removeBlock(x, y, z) {
  const blockKey = getBlockKey(x, y, z);
  const removedType = blockMap.get(blockKey); // [NEW] 지우기 전에 종류를 기억해 둔다
  // 지우지 않고 null을 적는다. 그래야 "원래 있던 블록을 부쉈다"는 사실이 남는다
  changedBlocks.set(blockKey, null);
  saveChangedBlocks(changedBlocks); // [NEW]
  const chunk = getChunkAt(x, z);
  if (chunk) removeBlockFromChunk(chunk, blockKey);
  return removedType; // [NEW]
}

/**
 * 조준점이 가리키는 블록과 맞은 면을 찾는다.
 *
 * @returns {{position: THREE.Vector3, normal: THREE.Vector3} | null}
 *   position은 블록 좌표, normal은 맞은 면이 바라보는 방향. 닿는 블록이 없으면 null
 */
export function getTargetBlock() {
  raycaster.setFromCamera(SCREEN_CENTER, camera);
  // 여러 청크에 걸쳐 조준할 수 있으므로 모든 청크의 물체를 한꺼번에 검사한다
  // 청크마다 물체가 여러 개다. flatMap은 목록 여러 개를 하나로 이어 붙인다
  const chunkMeshes = [...chunkMap.values()].flatMap((chunk) => chunk.meshes);
  // 맞은 것들이 가까운 순서로 나온다. 맨 앞(0번)이 눈에 보이는 블록이다
  const [nearestHit] = raycaster.intersectObjects(chunkMeshes);
  if (!nearestHit) return null;

  // instanceId는 "몇 번째 블록에 맞았는가"다. 그 블록의 위치표를 꺼내 좌표로 바꾼다
  const blockMatrix = new THREE.Matrix4();
  nearestHit.object.getMatrixAt(nearestHit.instanceId, blockMatrix); // object는 맞은 물체
  const position = new THREE.Vector3().setFromMatrixPosition(blockMatrix);
  return { position, normal: nearestHit.face.normal };
}

// ===== 7. 청크 =====
// 청크는 지형을 바둑판처럼 나눈 조각이다. 플레이어 주변 조각만 만들고 멀어지면 지워서, 끝없이 걸어도 느려지지 않는다

// 지금 만들어져 있는 청크: "cx,cz" → { cx, cz, blockKeys, meshes }
// blockKeys는 이 청크가 가진 블록의 키 목록이다. 청크를 지울 때 blockMap에서 무엇을 뺄지 알려 준다
// meshes는 이 청크를 그리는 물체 목록이다. 블록 종류마다 하나씩 들어 있다
const chunkMap = new Map();

// 내 청크에서 본 주변 청크들의 위치. 가까운 순서로 늘어놓아 가까운 땅부터 생기게 한다
const CHUNK_OFFSETS = createChunkOffsets();

/** 렌더 거리 안의 청크 위치를 가까운 순서로 만들어 돌려준다. */
function createChunkOffsets() {
  const offsets = [];
  for (let dx = -CONFIG.RENDER_DISTANCE; dx <= CONFIG.RENDER_DISTANCE; dx++) {
    for (let dz = -CONFIG.RENDER_DISTANCE; dz <= CONFIG.RENDER_DISTANCE; dz++) {
      offsets.push({ dx, dz });
    }
  }
  // 순서만 비교하면 되므로 제곱근은 구하지 않는다 (피타고라스 정리의 제곱 값)
  return offsets.sort((a, b) => (a.dx ** 2 + a.dz ** 2) - (b.dx ** 2 + b.dz ** 2));
}

/** 청크 번호를 chunkMap에서 쓰는 글자 키로 바꾼다. 예: (0, -1) → "0,-1" */
function getChunkKey(cx, cz) {
  return `${cx},${cz}`;
}

/**
 * 블록 좌표가 어느 청크에 들어가는지 계산한다.
 *
 * @param {number} x - 블록의 좌우 좌표 (정수)
 * @param {number} z - 블록의 앞뒤 좌표 (정수)
 * @returns {{cx: number, cz: number}} 청크 번호
 *
 * NOTE: 소수점을 그냥 버리면 -1 / 16이 0이 되어, 0번 청크가 양쪽으로 겹친다.
 *       Math.floor는 항상 작은 쪽으로 내리므로 -1이 올바르게 나온다.
 */
function getChunkCoord(x, z) {
  return {
    cx: Math.floor(x / CONFIG.CHUNK_SIZE),
    cz: Math.floor(z / CONFIG.CHUNK_SIZE),
  };
}

/** (x, z) 자리의 청크를 돌려준다. 아직 만들지 않았으면 undefined가 나온다. */
function getChunkAt(x, z) {
  const { cx, cz } = getChunkCoord(x, z);
  return chunkMap.get(getChunkKey(cx, cz));
}

/** 플레이어 위치가 있는 청크의 번호를 돌려준다. */
function getPlayerChunkCoord(position) {
  // 블록은 정수 자리에서 양쪽으로 0.5씩 차지한다. 반올림해야 실제로 서 있는 블록의 좌표가 된다
  return getChunkCoord(Math.round(position.x), Math.round(position.z));
}

/** 청크 하나를 만든다. 이미 있으면 아무 일도 하지 않는다. */
function buildChunk(cx, cz) {
  const chunkKey = getChunkKey(cx, cz);
  if (chunkMap.has(chunkKey)) return;

  const chunk = { cx, cz, blockKeys: new Set(), meshes: [] };
  // NOTE: 순서가 중요하다. 자연 지형 → 바꾼 기록 덮어쓰기 → 등록 → 그리기.
  //       기록을 먼저 넣으면 자연 지형이 그 위를 덮어, 부순 블록이 되살아난다
  fillNaturalBlocks(chunk);
  applyChangedBlocks(chunk);
  chunkMap.set(chunkKey, chunk);
  redrawChunk(chunk);
}

/** 청크의 모든 칸에 자연 지형 블록을 쌓는다. */
function fillNaturalBlocks(chunk) {
  const startX = chunk.cx * CONFIG.CHUNK_SIZE;
  const startZ = chunk.cz * CONFIG.CHUNK_SIZE;
  for (let x = startX; x < startX + CONFIG.CHUNK_SIZE; x++) {
    for (let z = startZ; z < startZ + CONFIG.CHUNK_SIZE; z++) {
      addTerrainColumn(chunk, x, z);
    }
  }
}

/** (x, z) 자리에 바닥부터 지면까지 블록을 한 줄로 쌓는다. */
function addTerrainColumn(chunk, x, z) {
  const surfaceY = getTerrainHeight(x, z);
  for (let y = 0; y <= surfaceY; y++) {
    // NOTE: 자연 지형은 플레이어가 바꾼 블록이 아니므로 setBlock을 거치지 않고 바로 넣는다
    addBlockToChunk(chunk, getBlockKey(x, y, z), getBlockTypeAt(y, surfaceY));
  }
}

/**
 * 플레이어가 바꾼 기록 중 이 청크에 있는 것을 지형 위에 덮어씌운다.
 *
 * PERF: 기록 전체를 훑는다. 바꾼 블록이 수천 개일 때까지는 충분히 빠르다.
 */
function applyChangedBlocks(chunk) {
  for (const [blockKey, type] of changedBlocks) {
    const [x, , z] = blockKey.split(',').map(Number); // 가운데 y는 청크를 찾는 데 필요 없어 건너뛴다
    const { cx, cz } = getChunkCoord(x, z);
    if (cx !== chunk.cx || cz !== chunk.cz) continue;

    // null은 "원래 있던 블록을 부쉈다"는 뜻이다
    if (type === null) removeBlockFromChunk(chunk, blockKey);
    else addBlockToChunk(chunk, blockKey, type);
  }
}

/** 블록을 전체 지도와 청크의 목록 양쪽에 넣는다. 한쪽만 고치면 청크를 지울 때 찌꺼기가 남는다. */
function addBlockToChunk(chunk, blockKey, type) {
  blockMap.set(blockKey, type);
  chunk.blockKeys.add(blockKey);
}

/** 블록을 전체 지도와 청크의 목록 양쪽에서 뺀다. */
function removeBlockFromChunk(chunk, blockKey) {
  blockMap.delete(blockKey);
  chunk.blockKeys.delete(blockKey);
}

/** 청크의 블록 목록에 맞춰 화면의 물체들을 새로 만들어 갈아 끼운다. */
function redrawChunk(chunk) {
  removeChunkMeshes(chunk);
  chunk.meshes = createChunkMeshes(chunk.blockKeys);
  for (const mesh of chunk.meshes) scene.add(mesh);
}

/** 청크의 물체들을 화면에서 빼고 그래픽카드 메모리를 비운다. */
function removeChunkMeshes(chunk) {
  for (const mesh of chunk.meshes) {
    scene.remove(mesh);
    // 무대에서 빼도 그래픽카드 메모리에는 남아 있다. 직접 비우지 않으면 걸을수록 쌓인다
    // NOTE: 재질(materialsByType)은 모든 청크가 같이 쓴다. 여기서 비우면 안 된다
    mesh.geometry.dispose();
    mesh.dispose();
  }
  chunk.meshes = [];
}

/**
 * 청크 하나를 정리한다. 플레이어가 바꾼 기록(changedBlocks)은 남겨 두어, 돌아오면 그대로 되살린다.
 *
 * @param {string} chunkKey - "cx,cz" 모양의 청크 키
 */
function disposeChunk(chunkKey) {
  const chunk = chunkMap.get(chunkKey);
  if (!chunk) return;

  removeChunkMeshes(chunk);
  for (const blockKey of chunk.blockKeys) blockMap.delete(blockKey);
  chunkMap.delete(chunkKey);
}

/**
 * 바뀐 블록이 있는 청크를 다시 그린다. 청크 경계의 블록이면 옆 청크도 다시 그린다.
 *
 * 경계의 블록을 부수면 옆 청크에 숨어 있던 면이 드러난다. 옆도 다시 그리지 않으면 구멍이 뚫려 보인다.
 */
export function refreshChunkAt(x, z) {
  // Set은 같은 것을 두 번 담지 않는다. 경계가 아니면 다섯 칸이 모두 같은 청크라 하나만 남는다
  const chunksToRedraw = new Set([
    getChunkAt(x, z),
    getChunkAt(x + 1, z),
    getChunkAt(x - 1, z),
    getChunkAt(x, z + 1),
    getChunkAt(x, z - 1),
  ]);
  for (const chunk of chunksToRedraw) {
    // 아직 만들지 않은 청크는 undefined다. 나중에 만들 때 바뀐 내용까지 반영해서 그린다
    if (chunk) redrawChunk(chunk);
  }
}

/**
 * 발밑과 바로 옆 청크(3×3)가 없으면 즉시 만든다.
 *
 * 청크가 없는 곳에는 부딪힐 블록도 없다. 움직이기 전에 불러야 땅이 생기기 전에 떨어지지 않는다.
 */
export function buildNearbyChunks(position) {
  const { cx, cz } = getPlayerChunkCoord(position);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      buildChunk(cx + dx, cz + dz);
    }
  }
}

/**
 * 플레이어 위치에 맞춰 멀어진 청크를 정리하고, 빠진 청크를 가까운 것부터 만든다.
 *
 * @param {THREE.Vector3} position - 플레이어 위치
 * @param {number} maxBuildCount - 이번에 만들 최대 개수
 *
 * PERF: 경계를 넘으면 청크 7개가 한꺼번에 필요하다. 한 프레임에 조금씩 나눠 만들어 멈칫하지 않게 한다.
 */
export function updateChunks(position, maxBuildCount = CONFIG.CHUNKS_PER_FRAME) {
  const { cx, cz } = getPlayerChunkCoord(position);
  disposeFarChunks(cx, cz);

  const missingOffsets = CHUNK_OFFSETS.filter(
    ({ dx, dz }) => !chunkMap.has(getChunkKey(cx + dx, cz + dz))
  );
  for (const { dx, dz } of missingOffsets.slice(0, maxBuildCount)) {
    buildChunk(cx + dx, cz + dz);
  }
}

/** 플레이어 청크 (centerCx, centerCz)에서 렌더 거리보다 멀어진 청크를 모두 정리한다. */
function disposeFarChunks(centerCx, centerCz) {
  for (const [chunkKey, { cx, cz }] of chunkMap) {
    // 가로와 세로 중 더 먼 쪽을 본다. 그래서 남는 모양이 정사각형이 된다
    const chunkDistance = Math.max(Math.abs(cx - centerCx), Math.abs(cz - centerCz));
    if (chunkDistance > CONFIG.RENDER_DISTANCE) disposeChunk(chunkKey);
  }
}
