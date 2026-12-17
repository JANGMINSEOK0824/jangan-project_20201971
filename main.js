/**
 * main.js
 * 역할: 게임의 시작점. 매 프레임 입력 → 갱신 → 그리기를 반복하는 게임 루프를 담당한다.
 * 사용처: index.html 에서 <script type="module" src="main.js"> 로 불러온다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/state.js, src/scene.js, src/terrain.js, src/ui.js, src/effects.js, src/world.js, src/physics.js, src/player.js
 *
 * NOTE: 파일은 config·state → scene·terrain·block-materials·ui·storage·effects → world → physics → player → main 순서로만 불러온다.
 *       거꾸로 불러오면 두 파일이 서로를 부르며 꼬인다 (순환 import).
 * NOTE: 구역 번호는 design.md 4장을 따른다. 어느 구역이 어느 파일에 있는지도 거기 적혀 있다.
 */

import * as THREE from 'three';
import { CONFIG } from './src/config.js';
import { state } from './src/state.js';
import { renderer, scene, camera } from './src/scene.js';
import { getTerrainHeight } from './src/terrain.js';
import { updateParticles } from './src/effects.js';
import { updateChunks } from './src/world.js';
import { gameOverScreen, setGameOverVisible, updateHealthBar } from './src/ui.js'; // [NEW]
import { findOverlappingBlock, moveWithCollision } from './src/physics.js';
import { handleInput, player, respawnPlayer, stopPlaying, updatePlayer } from './src/player.js';

// ===== 11. 좀비 =====
// 좀비 모양(블록 단위). 몸통 위에 머리를 얹고, 머리 앞면에 빨간 눈 두 개를 붙인다
// 몸 전체의 키(1.8)와 두께(0.6)는 플레이어와 같다. 그래야 같은 충돌 계산을 그대로 쓸 수 있다
const ZOMBIE_LOOK = {
  BODY_HEIGHT: 1.3,    // 발바닥부터 목까지
  BODY_DEPTH: 0.4,     // 몸통 앞뒤 두께. 가로(0.6)보다 얇아야 사람 몸처럼 보인다
  HEAD_SIZE: 0.5,      // 머리 한 변. 몸통 + 머리 = 1.8
  EYE_SIZE: 0.1,
  EYE_GAP: 0.12,       // 얼굴 가운데에서 눈까지의 거리
  SKIN_COLOR: 0x6f8f5a,
  CLOTHES_COLOR: 0x4a3b5c,
  EYE_COLOR: 0xff3030,
};

// 모든 좀비가 같이 쓰는 모양과 재질. 한 번만 만들고 비우지 않는다 (블록 재질과 같은 이유)
const zombieParts = createZombieParts();

// 지금 있는 좀비 목록. 각 좀비는 플레이어와 같은 entity 모양(design.md 5-4)에 model(보이는 몸)을 더한 것이다
const zombies = [];

/** 좀비 몸을 만드는 데 필요한 모양과 재질을 준비한다. */
function createZombieParts() {
  return {
    bodyGeometry: new THREE.BoxGeometry(player.width, ZOMBIE_LOOK.BODY_HEIGHT, ZOMBIE_LOOK.BODY_DEPTH),
    headGeometry: new THREE.BoxGeometry(ZOMBIE_LOOK.HEAD_SIZE, ZOMBIE_LOOK.HEAD_SIZE, ZOMBIE_LOOK.HEAD_SIZE),
    eyeGeometry: new THREE.BoxGeometry(ZOMBIE_LOOK.EYE_SIZE, ZOMBIE_LOOK.EYE_SIZE, ZOMBIE_LOOK.EYE_SIZE),
    clothesMaterial: new THREE.MeshLambertMaterial({ color: ZOMBIE_LOOK.CLOTHES_COLOR }),
    skinMaterial: new THREE.MeshLambertMaterial({ color: ZOMBIE_LOOK.SKIN_COLOR }),
    // MeshBasicMaterial은 빛의 영향을 받지 않는다. 그래서 어두운 밤에도 눈이 또렷하게 빛나 보인다
    eyeMaterial: new THREE.MeshBasicMaterial({ color: ZOMBIE_LOOK.EYE_COLOR }),
  };
}

/**
 * 좀비 한 마리의 보이는 몸을 만든다.
 *
 * @returns {THREE.Group} 몸통·머리·눈을 묶은 것. 기준점은 발바닥 가운데이고, 얼굴은 +z 쪽을 본다
 */
function createZombieModel() {
  // Group은 여러 물체를 한 묶음으로 움직이는 상자다. 묶음만 옮기면 몸 전체가 같이 움직인다
  const model = new THREE.Group();
  const body = new THREE.Mesh(zombieParts.bodyGeometry, zombieParts.clothesMaterial);
  body.position.y = ZOMBIE_LOOK.BODY_HEIGHT / 2; // 상자는 가운데가 기준이라 절반만큼 올려야 발이 땅에 닿는다
  const head = new THREE.Mesh(zombieParts.headGeometry, zombieParts.skinMaterial);
  head.position.y = ZOMBIE_LOOK.BODY_HEIGHT + ZOMBIE_LOOK.HEAD_SIZE / 2;
  model.add(body, head);

  // 눈은 머리 앞면에 살짝 튀어나오게 붙인다. 머리 속에 묻히면 보이지 않는다
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(zombieParts.eyeGeometry, zombieParts.eyeMaterial);
    eye.position.set(side * ZOMBIE_LOOK.EYE_GAP, head.position.y + ZOMBIE_LOOK.EYE_SIZE / 2, ZOMBIE_LOOK.HEAD_SIZE / 2);
    model.add(eye);
  }
  return model;
}

/** 좀비를 ZOMBIE_COUNT마리 만들어 플레이어 주변에 놓는다. */
function spawnZombies() {
  for (let i = 0; i < CONFIG.ZOMBIE_COUNT; i++) {
    const zombie = {
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      width: player.width,   // 플레이어와 같은 크기
      height: player.height,
      isOnGround: false,
      isBlocked: false,      // 지난 프레임에 앞이 막혀 거의 못 움직였는가. 그러면 점프한다
      model: createZombieModel(),
    };
    placeZombieNearPlayer(zombie);
    scene.add(zombie.model);
    zombies.push(zombie);
  }
}

/**
 * 좀비를 플레이어에게서 조금 떨어진 아무 방향의 땅 위로 옮긴다.
 *
 * 처음 만들 때와, 너무 멀어지거나 떨어졌을 때 다시 쓴다.
 * PERF: 없애고 새로 만드는 대신 자리만 옮긴다. 그래서 따로 비울 메모리가 생기지 않는다.
 */
function placeZombieNearPlayer(zombie) {
  // 원 위의 한 점: 각도는 아무렇게나, 거리는 최소~최대 사이에서 고른다
  const angle = Math.random() * Math.PI * 2;
  const distance = THREE.MathUtils.randFloat(CONFIG.ZOMBIE_SPAWN_MIN_DISTANCE, CONFIG.ZOMBIE_SPAWN_MAX_DISTANCE);
  const x = Math.round(player.position.x + Math.cos(angle) * distance);
  const z = Math.round(player.position.z + Math.sin(angle) * distance);

  // 맨 위 블록은 surfaceY ± 0.5를 차지한다. 그 윗면(+0.5)에 발을 놓는다
  zombie.position.set(x, getTerrainHeight(x, z) + 0.5, z);
  zombie.velocity.set(0, 0, 0);
  // 플레이어가 그 자리에 블록을 쌓아 두었으면 블록 속에 갇힌다. 빈자리가 나올 때까지 올린다
  while (findOverlappingBlock(zombie)) zombie.position.y += 1;
  zombie.model.position.copy(zombie.position);
}

/**
 * 모든 좀비가 플레이어를 향해 걸어가게 한다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
function updateZombies(dt) {
  // 시작 전이나 ESC로 멈춘 동안에는 좀비도 멈춘다
  if (!state.isPlaying) return;

  for (const zombie of zombies) {
    const distance = getHorizontalDistance(zombie.position, player.position);
    // 너무 멀어졌거나 구멍으로 떨어진 좀비는 플레이어 가까이로 다시 데려온다
    if (distance > CONFIG.ZOMBIE_DESPAWN_DISTANCE || zombie.position.y < CONFIG.FALL_LIMIT_Y) {
      placeZombieNearPlayer(zombie);
      continue;
    }
    moveZombieTowardPlayer(zombie, distance, dt);
  }
}

/** 두 위치 사이의 거리를 높이는 빼고 바닥 평면에서만 잰다. */
function getHorizontalDistance(from, to) {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

/**
 * 좀비 한 마리를 플레이어 쪽으로 dt초만큼 걷게 하고, 앞이 막히면 점프시킨다.
 *
 * @param {object} zombie - 움직일 좀비
 * @param {number} distance - 플레이어까지의 바닥 거리
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
function moveZombieTowardPlayer(zombie, distance, dt) {
  // 충분히 가까우면 멈춘다. 계속 다가오면 플레이어 몸과 겹친다
  const isFar = distance > CONFIG.ZOMBIE_STOP_DISTANCE;
  const speed = isFar ? CONFIG.ZOMBIE_SPEED : 0;
  // 거리로 나누면 길이가 1인 방향이 된다.
  // NOTE: 가까울 때는 나누지 않는다. 거리가 0이면 0으로 나누게 되어 위치가 NaN(숫자 아님)으로 망가진다
  const directionX = isFar ? (player.position.x - zombie.position.x) / distance : 0;
  const directionZ = isFar ? (player.position.z - zombie.position.z) / distance : 0;
  zombie.velocity.x = directionX * speed;
  zombie.velocity.z = directionZ * speed;
  // 블록 한 칸에 막혀 있었다면 플레이어처럼 바닥에서만 뛰어오른다
  if (zombie.isBlocked && zombie.isOnGround) zombie.velocity.y = CONFIG.JUMP_POWER;

  const startX = zombie.position.x;
  const startZ = zombie.position.z;
  moveWithCollision(zombie, dt); // 플레이어와 똑같은 중력·충돌 계산
  // 가려던 거리의 절반도 못 갔다면 무언가에 막힌 것이다
  const movedDistance = Math.hypot(zombie.position.x - startX, zombie.position.z - startZ);
  zombie.isBlocked = speed > 0 && movedDistance < speed * dt * 0.5;

  zombie.model.position.copy(zombie.position);
  // 얼굴(+z 쪽)이 플레이어를 보도록 돌린다. atan2는 방향을 각도로 바꿔 준다. 멈췄으면 보던 쪽 그대로 둔다
  if (isFar) zombie.model.rotation.y = Math.atan2(directionX, directionZ);
}

/**
 * [NEW] 플레이어에게 닿은 좀비가 있으면 피해를 준다.
 *
 * 바닥 거리가 가깝더라도 높이가 많이 다르면(탑 위와 아래) 닿지 않은 것으로 친다.
 */
function checkZombieHits() {
  if (!state.isPlaying) return;
  for (const zombie of zombies) {
    const isClose = getHorizontalDistance(zombie.position, player.position) < CONFIG.ZOMBIE_HIT_DISTANCE;
    // 두 몸의 발바닥 높이 차이가 키보다 작아야 몸이 위아래로 겹친다
    const isSameHeight = Math.abs(zombie.position.y - player.position.y) < player.height;
    if (isClose && isSameHeight) damagePlayer(CONFIG.ZOMBIE_DAMAGE);
  }
}

/**
 * [NEW] 플레이어 체력을 줄인다. 무적 시간 중이면 아무 일도 하지 않는다.
 *
 * @param {number} amount - 줄일 체력
 */
function damagePlayer(amount) {
  // performance.now()는 페이지를 연 뒤 흐른 시간(밀리초)이다. 초로 바꿔 쓴다
  const nowSec = performance.now() / 1000;
  // 무적 시간이 없으면 좀비가 붙어 있는 동안 1초에 60번 깎여 순식간에 0이 된다
  if (nowSec - state.lastHitTimeSec < CONFIG.INVINCIBLE_SECONDS) return;

  state.health -= amount;
  state.lastHitTimeSec = nowSec;
  updateHealthBar();
  if (state.health <= 0) showGameOver();
}

/** [NEW] 게임을 멈추고 게임 오버 화면을 보여 준다. */
function showGameOver() {
  // NOTE: stopPlaying보다 먼저 true로 바꿔야 한다. 마우스가 풀릴 때 시작 화면 대신 이 화면이 남는다
  state.isGameOver = true;
  setGameOverVisible(true);
  stopPlaying();
}

/** [NEW] 게임 오버 화면을 클릭하면 체력을 채우고 처음 자리에서 다시 시작한다. 바꾼 블록은 그대로 둔다. */
function restartGame() {
  state.health = CONFIG.PLAYER_MAX_HEALTH;
  state.lastHitTimeSec = -Infinity;
  state.isGameOver = false;
  updateHealthBar();
  setGameOverVisible(false);
  respawnPlayer();
  // 좀비가 다시 시작한 자리 바로 옆에 있으면 곧바로 또 맞는다. 모두 조금 떨어진 곳으로 옮긴다
  for (const zombie of zombies) placeZombieNearPlayer(zombie);
}

gameOverScreen.addEventListener('click', restartGame);

// ===== 12. 게임 루프 =====
let previousTimeMs = 0; // 바로 앞 프레임의 시각 (밀리초)

/**
 * 게임 속 모든 것을 dt초만큼 진행시킨다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
function update(dt) {
  updatePlayer(dt);
  updateChunks(player.position); // 움직인 뒤의 위치에 맞춰 주변 땅을 만들고 정리한다
  updateParticles(dt); // 파편을 움직이고, 수명이 다한 것은 정리한다
  updateZombies(dt); // 좀비가 플레이어를 쫓아온다
  checkZombieHits(); // [NEW] 좀비가 움직인 뒤에 닿았는지 본다
}

/**
 * 1초에 약 60번 불리며 입력 → 갱신 → 그리기를 반복한다.
 *
 * @param {number} currentTimeMs - 브라우저가 넣어 주는 현재 시각(밀리초)
 */
function animate(currentTimeMs) {
  const elapsedSec = (currentTimeMs - previousTimeMs) / 1000;
  previousTimeMs = currentTimeMs;
  // 다른 탭에 다녀오면 시간이 몇 초씩 흘러 있다. 최대값으로 잘라 순간이동을 막는다
  const dt = Math.min(elapsedSec, CONFIG.MAX_DT_SEC);

  handleInput();
  update(dt);
  renderer.render(scene, camera);
}

// 시작 화면에 땅이 조각조각 나타나지 않도록, 처음 한 번은 개수 제한 없이 모두 만든다
updateChunks(player.position, Infinity);
// 땅이 생긴 뒤에 좀비를 놓아야 땅 위에 선다
spawnZombies();

// 화면을 새로 그릴 때마다 animate를 불러 달라고 부탁한다
renderer.setAnimationLoop(animate);
