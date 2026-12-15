/**
 * config.js
 * 역할: 게임의 느낌을 바꾸는 설정값(CONFIG)을 모아 둔다.
 * 사용처: src/scene.js, src/terrain.js, src/block-materials.js, src/ui.js, src/storage.js, src/effects.js, src/world.js, src/physics.js, src/player.js, main.js 에서 import 한다.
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
  LIGHT_INTENSITY: 1.5,   // 사방에서 고르게 비추는 빛의 세기. 그늘진 면의 밝기가 됨
  SUN_INTENSITY: 2,       // 한쪽에서 비추는 햇빛의 세기. 클수록 면마다 밝기 차이가 커짐
  CHUNK_SIZE: 16,         // 청크 한 변 길이 (블록). 지형을 이 크기의 조각으로 나눠 만들고 지움
  RENDER_DISTANCE: 3,     // 내 청크에서 몇 청크까지 보일지 (1 이상). 클수록 멀리 보이지만 느려짐
  CHUNKS_PER_FRAME: 1,    // 한 프레임에 새로 만드는 청크 수. 크면 빨리 채워지지만 걸을 때 멈칫할 수 있음
  MAX_TERRAIN_HEIGHT: 24, // 가장 높은 산에 쌓이는 블록 수
  NOISE_SCALE: 0.03,      // 작을수록 산이 넓고 완만함
  TERRAIN_SEED: 1,        // 지형 번호. 같은 번호면 늘 같은 지형이 나옴
  REACH_DISTANCE: 5,      // 블록을 부수고 놓을 수 있는 최대 거리 (블록)
  GRAVITY: 20,            // 떨어지는 속도가 1초에 얼마나 빨라지는지 (블록/초)
  JUMP_POWER: 8,          // 점프하는 순간의 속도 (블록/초). 약 1.6칸 뛰어 1칸은 오르고 2칸은 막힘
  MAX_STEP_DISTANCE: 0.5, // 충돌 검사 한 번에 움직이는 최대 거리 (블록). 1보다 작아야 블록을 건너뛰지 않음
  FALL_LIMIT_Y: -20,      // 이 높이보다 아래로 떨어지면 시작 위치로 돌려보냄

  // 블록 종류마다 겉모습을 정한다. 종류를 늘릴 때는 grass처럼 한 묶음을 더하면 된다
  BLOCK_TYPES: {
    grass: {
      color: 0x5fa83f, // 기본색. 그림을 불러오기 전이나 불러오지 못했을 때 쓴다
      // 그림 경로는 이 파일이 아니라 index.html이 있는 폴더를 기준으로 적는다
      textures: {
        top: 'assets/textures/grass-top.png',
        side: 'assets/textures/grass-side.png',
        bottom: 'assets/textures/dirt.png',
      },
    },
    // 나무: 위아래는 나이테, 옆은 나무껍질
    wood: {
      color: 0x8c663f,
      textures: {
        top: 'assets/textures/wood-top.png',
        side: 'assets/textures/wood-side.png',
        bottom: 'assets/textures/wood-top.png',
      },
    },
    // 돌: 여섯 면이 모두 같다
    stone: {
      color: 0x8a8a8e,
      textures: {
        top: 'assets/textures/stone.png',
        side: 'assets/textures/stone.png',
        bottom: 'assets/textures/stone.png',
      },
    },
    // 벽돌: 여섯 면이 모두 같다
    brick: {
      color: 0xa4503c,
      textures: {
        top: 'assets/textures/brick.png',
        side: 'assets/textures/brick.png',
        bottom: 'assets/textures/brick.png',
      },
    },
  },
  // 인벤토리 칸의 순서. 첫 번째가 숫자키 1번이다. 위 BLOCK_TYPES에 있는 이름만 적는다
  INVENTORY_BLOCK_TYPES: ['grass', 'wood', 'stone', 'brick'],

  // [NEW] 저장. 키 모양은 "프로젝트명:용도:버전". 저장 모양을 바꾸면 v1과 SAVE_VERSION을 함께 올린다
  SAVE_KEY: 'voxelWorld:changedBlocks:v1',
  SAVE_VERSION: 1,

  // [NEW] 블록을 부술 때 튀는 파편
  PARTICLE_LIFETIME_SEC: 1, // 파편이 사라지기까지의 시간 (초)
  PARTICLE_COUNT: 8,        // 블록 하나에서 튀는 파편 수. 많을수록 화려하지만 느려짐
  PARTICLE_SIZE: 0.2,       // 파편 한 변의 길이 (블록)
  PARTICLE_SPEED: 4,        // 파편이 튀어 나가는 빠르기 (블록/초)
};
