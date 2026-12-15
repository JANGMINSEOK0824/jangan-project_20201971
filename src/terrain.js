/**
 * terrain.js
 * 역할: 어느 자리에 얼마나 높은 땅이 있고, 어떤 종류의 블록인지 계산한다. (계산만 하고 그리지는 않는다)
 * 사용처: src/world.js, main.js(좀비가 나타날 땅 높이) 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js
 */

import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'; // 산·계곡 높이 계산용
import { CONFIG } from './config.js';

// ===== 4. 지형 (높이·종류 계산) =====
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
 * 노이즈로 (x, z) 자리의 지면 높이를 계산한다.
 *
 * @param {number} x - 블록의 좌우 좌표
 * @param {number} z - 블록의 앞뒤 좌표
 * @returns {number} 맨 위 블록의 y좌표 (0 ~ MAX_TERRAIN_HEIGHT - 1)
 */
export function getTerrainHeight(x, z) {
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
export function getBlockTypeAt(y, surfaceY) {
  // [NEW] 맨 위 블록: 높은 산이면 눈, 아니면 잔디
  if (y === surfaceY) return surfaceY >= CONFIG.SNOW_HEIGHT ? 'snow' : 'grass';
  // [NEW] 맨 위 바로 아래 몇 칸은 흙, 그보다 깊은 땅속은 돌
  if (y >= surfaceY - CONFIG.DIRT_DEPTH) return 'dirt';
  return 'stone';
}
