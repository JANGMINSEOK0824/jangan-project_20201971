/**
 * config.js
 * 역할: 게임의 느낌을 바꾸는 설정값(CONFIG)을 모아 둔다.
 * 사용처: src/scene.js, src/world.js, src/player.js, main.js 에서 import 한다.
 * 의존: 없음
 */

// ===== 1. 설정 =====
// 게임의 느낌을 바꾸는 값은 모두 여기 모은다. 값을 바꿀 때는 여기만 고친다.
export const CONFIG = {
  MAX_DT_SEC: 0.1,        // 프레임 간격 최대값 (초), 벽 뚫림 방지
  PLAYER_SPEED: 5,        // 초당 이동 블록 수
  EYE_HEIGHT: 1.6,        // 발바닥에서 눈까지의 높이 (블록)
  CAMERA_FOV_DEG: 75,     // 시야각 (도). 클수록 넓게 보이지만 가장자리가 휘어 보임
  SKY_COLOR: 0x87ceeb,    // 하늘색 (0x 뒤는 CSS의 #87ceeb 와 같은 색 번호)
  GROUND_COLOR: 0x5fa83f, // 잔디 느낌의 초록
  LIGHT_INTENSITY: 1.5,   // 사방에서 고르게 비추는 빛의 세기. 그늘진 면의 밝기가 됨
  SUN_INTENSITY: 2,       // 한쪽에서 비추는 햇빛의 세기. 클수록 면마다 밝기 차이가 커짐
  WORLD_SIZE: 64,         // 지형 한 변 길이 (블록). 짝수로 정해야 좌표가 정수가 됨
  MAX_TERRAIN_HEIGHT: 24, // 가장 높은 산에 쌓이는 블록 수
  NOISE_SCALE: 0.03,      // 작을수록 산이 넓고 완만함
  TERRAIN_SEED: 1,        // 지형 번호. 같은 번호면 늘 같은 지형이 나옴
  // TODO: Part 4에서 중력이 생기면 5로 되돌린다. 지금은 높이 떠 있어서 5로는 땅에 닿지 않는다
  REACH_DISTANCE: 30,     // [NEW] 블록을 부수고 놓을 수 있는 최대 거리 (블록)
};
