/**
 * player.js
 * 역할: 키보드·마우스 입력, 플레이어 이동, 클릭으로 블록 부수기·놓기를 담당한다.
 * 사용처: main.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/state.js, src/scene.js, src/storage.js, src/effects.js, src/world.js, src/physics.js, src/ui.js
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera, renderer } from './scene.js';
import {
  buildNearbyChunks,
  getTargetBlock,
  isSolidBlock,
  refreshChunkAt,
  removeBlock,
  setBlock,
} from './world.js';
import { findOverlappingBlock, moveWithCollision } from './physics.js';
import { setInventoryVisible, updateInventoryBar } from './ui.js';
import { clearSavedBlocks } from './storage.js';
import { spawnBreakParticles } from './effects.js';

// ===== 5. 블록 조작 (플레이어의 클릭) =====
// 브라우저가 정해 둔 마우스 버튼 번호 (event.button 값)
const MOUSE_BUTTON_LEFT = 0;
const MOUSE_BUTTON_RIGHT = 2;

/**
 * (x, y, z) 자리의 블록이 플레이어 몸과 겹치면 true를 돌려준다.
 *
 * 블록은 좌표에서 양쪽으로 0.5씩 차지한다. 세 방향이 모두 겹쳐야 실제로 부딪힌 것이다.
 */
function isOverlappingPlayer(x, y, z) {
  const halfBlock = 0.5; // 블록 한 변(1)의 절반
  const { position, width, height } = player;
  // 좌우·앞뒤: 두 중심 사이의 거리가 "절반 + 절반"보다 가까우면 겹친다
  const touchDistance = halfBlock + width / 2;
  const isOverlappingX = Math.abs(position.x - x) < touchDistance;
  const isOverlappingZ = Math.abs(position.z - z) < touchDistance;
  // 위아래: position이 몸의 중심이 아니라 발바닥이라서 발과 머리를 따로 비교한다
  const isOverlappingY = position.y < y + halfBlock && position.y + height > y - halfBlock;
  return isOverlappingX && isOverlappingY && isOverlappingZ;
}

/** 조준한 블록을 부순다. 닿는 블록이 없으면 아무 일도 하지 않는다. */
function breakTargetBlock() {
  const target = getTargetBlock();
  if (!target) return;

  const { x, y, z } = target.position;
  const removedType = removeBlock(x, y, z); // 부순 블록의 종류를 받아 둔다
  refreshChunkAt(x, z); // 바뀐 청크만 다시 그린다
  spawnBreakParticles(x, y, z, removedType); // 같은 색의 파편을 튀긴다
}

/** 조준한 면의 바깥쪽에 블록을 놓는다. */
function placeBlockOnTarget() {
  const target = getTargetBlock();
  if (!target) return;

  // 맞은 블록에서 면이 바라보는 쪽으로 한 칸. 윗면에 맞았으면 바로 위 칸이 된다
  const { x, y, z } = target.position.add(target.normal);
  // 몸과 겹치는 자리에 놓으면 블록 속에 갇힌다
  if (isSolidBlock(x, y, z) || isOverlappingPlayer(x, y, z)) return;

  setBlock(x, y, z, state.selectedBlockType); // 인벤토리에서 고른 종류를 놓는다
  refreshChunkAt(x, z); // 바뀐 청크만 다시 그린다
}

/** 마우스 버튼에 따라 블록을 부수거나 놓는다. */
function handleMouseDown(event) {
  // 시작하려고 누른 첫 클릭은 마우스가 잠기기 전이라 여기서 걸러진다
  if (!state.isPlaying) return;
  if (event.button === MOUSE_BUTTON_LEFT) breakTargetBlock();
  if (event.button === MOUSE_BUTTON_RIGHT) placeBlockOnTarget();
}

window.addEventListener('mousedown', handleMouseDown);
// 우클릭은 블록 설치에 쓰므로 브라우저 기본 메뉴가 뜨지 않게 막는다
window.addEventListener('contextmenu', (event) => event.preventDefault());

// ===== 6. 플레이어 =====
// position은 발바닥 위치다. 눈(카메라)은 여기서 EYE_HEIGHT 만큼 위에 있다.
// Vector3는 x, y, z 세 숫자를 묶은 것으로, 처음 값은 모두 0이다.
// moveWithCollision이 쓰는 entity 모양(design.md 5-4)이다. 좀비도 같은 모양으로 만든다
export const player = { // main.js가 위치를 보고 청크를 만들 수 있게 내보낸다
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(), // 1초 동안 움직일 방향과 거리
  width: 0.6,  // 몸의 가로·앞뒤 두께 (블록)
  height: 1.8, // 발바닥부터 머리끝까지의 키 (블록)
  isOnGround: false, // 바닥에 서 있는가. 공중 점프를 막는 데 쓴다
};
movePlayerToStart();

// 마우스를 화면에 잠그고, 마우스 움직임만큼 카메라를 돌려 주는 Three.js 도구
const controls = new PointerLockControls(camera, renderer.domElement);
const startScreen = document.getElementById('start-screen');
const crosshair = document.getElementById('crosshair'); // 화면 가운데 조준점

// 지금 눌려 있는 키 목록. Set은 같은 값을 두 번 담지 않는 주머니다.
const pressedKeys = new Set();
// 키보드 윗줄 숫자키의 코드는 모두 이 글자로 시작한다
const DIGIT_KEY_PREFIX = 'Digit';
// 저장 초기화 키
const RESET_KEY = 'KeyR';

// 계산용 방향. 매 프레임 새로 만들면 메모리가 낭비되므로 한 번 만들어 계속 쓴다
const UP_DIRECTION = new THREE.Vector3(0, 1, 0);
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();
const walkVelocity = new THREE.Vector3(); // 좌우·앞뒤로 걷는 속도

/** 플레이어를 시작 위치((0, 0) 자리의 하늘)로 옮긴다. */
function movePlayerToStart() {
  // 가장 높은 산보다 위에서 시작해야 산 속에 갇히지 않고 아래로 떨어져 선다
  player.position.set(0, CONFIG.MAX_TERRAIN_HEIGHT, 0);
  // 떨어지던 속도를 비우지 않으면 돌아오자마자 아주 빠르게 떨어진다
  player.velocity.set(0, 0, 0);
  // 멀리서 돌아왔다면 이곳의 청크는 정리되어 없다. 땅부터 만들어야 다시 추락하지 않는다
  buildNearbyChunks(player.position);
  // 이 자리에 높은 탑을 쌓아 두었다면 블록 속에 갇힌다. 빈자리가 나올 때까지 올린다
  while (findOverlappingBlock(player)) player.position.y += 1;
}

/** 마우스가 잠기면 안내 화면을 숨기고 조준점을 보여 주며 게임을 시작한다. */
function handleLock() {
  state.isPlaying = true;
  startScreen.classList.add('is-hidden');
  crosshair.classList.remove('is-hidden');
  setInventoryVisible(true);
}

/** ESC 등으로 마우스가 풀리면 게임을 멈추고 안내 화면을 다시 보여 준다. */
function handleUnlock() {
  state.isPlaying = false;
  // 키를 누른 채 창을 벗어나면 keyup이 오지 않는다. 비우지 않으면 돌아왔을 때 혼자 걸어간다
  pressedKeys.clear();
  // [NEW] 게임 오버로 풀린 것이면 시작 화면 대신 게임 오버 화면(main.js가 띄움)이 보여야 한다
  if (!state.isGameOver) startScreen.classList.remove('is-hidden');
  crosshair.classList.add('is-hidden');
  setInventoryVisible(false);
}

// 브라우저는 사용자가 직접 클릭했을 때만 마우스 잠금을 허락한다
startScreen.addEventListener('click', () => controls.lock());

/** [NEW] 게임 오버가 되면 마우스 잠금을 풀어 게임을 멈춘다. 그러면 handleUnlock이 불린다. */
export function stopPlaying() {
  controls.unlock();
}

/**
 * [NEW] 플레이어를 시작 위치로 돌려보내고 다시 게임을 시작한다.
 *
 * 주의: 게임 오버 화면을 클릭한 순간에 불러야 한다. 브라우저는 클릭 없이 마우스를 잠그지 못하게 한다.
 * 잠금이 실패해도 시작 화면이 보이므로, 한 번 더 클릭하면 시작된다.
 */
export function respawnPlayer() {
  movePlayerToStart();
  startScreen.classList.remove('is-hidden');
  controls.lock();
}
controls.addEventListener('lock', handleLock);
controls.addEventListener('unlock', handleUnlock);

// event.key('w') 대신 event.code('KeyW')를 쓴다. 한글 입력 상태에서도 같은 값이 나오기 때문이다
window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', (event) => pressedKeys.delete(event.code));

/** 눌린 키를 기억하고, 숫자키라면 블록 종류를 고른다. */
function handleKeyDown(event) {
  pressedKeys.add(event.code);
  selectBlockByKey(event.code);
  if (event.code === RESET_KEY && state.isPlaying) resetSavedWorld();
}

/**
 * 저장된 블록 기록을 지우고 처음 지형으로 다시 시작한다.
 *
 * R은 W 바로 옆이라 걷다가 잘못 누르기 쉽다. 그래서 한 번 더 묻는다.
 * NOTE: 확인 창이 뜨면 브라우저가 마우스 잠금을 풀어 시작 화면이 나온다. 정상이다.
 */
function resetSavedWorld() {
  const isConfirmed = window.confirm('설치·파괴한 블록을 모두 지우고 처음 지형으로 돌아갈까요?');
  if (!isConfirmed) return;

  clearSavedBlocks();
  // 페이지를 새로 불러오면 빈 기록으로 지형을 처음부터 다시 만든다.
  // 지금 있는 청크를 하나씩 되돌리는 것보다 짧고 빠뜨리는 것이 없다
  window.location.reload();
}

/**
 * 숫자키 번호에 해당하는 블록 종류를 고른다. 숫자키가 아니면 아무 일도 하지 않는다.
 *
 * @param {string} keyCode - 눌린 키의 코드. 키보드 윗줄 숫자키는 'Digit1'처럼 나온다
 */
function selectBlockByKey(keyCode) {
  // 인벤토리가 보이지 않을 때 바뀌면 왜 바뀌었는지 알 수 없으므로 게임 중에만 받는다
  if (!state.isPlaying || !keyCode.startsWith(DIGIT_KEY_PREFIX)) return;

  // 'Digit2'에서 2만 잘라낸다. 목록은 0번부터 세므로 1을 뺀다
  const slotIndex = Number(keyCode.slice(DIGIT_KEY_PREFIX.length)) - 1;
  const blockType = CONFIG.INVENTORY_BLOCK_TYPES[slotIndex];
  // 5번처럼 칸이 없는 숫자는 undefined가 나온다
  if (!blockType) return;

  state.selectedBlockType = blockType;
  updateInventoryBar();
}

/**
 * 반대 방향의 두 키를 보고 -1, 0, 1 중 하나를 돌려준다.
 *
 * @param {string} positiveKey - 눌렀을 때 +1이 되는 키
 * @param {string} negativeKey - 눌렀을 때 -1이 되는 키
 * @returns {number} 둘 다 누르면 서로 지워져 0
 */
function getAxisInput(positiveKey, negativeKey) {
  let axisValue = 0;
  if (pressedKeys.has(positiveKey)) axisValue += 1;
  if (pressedKeys.has(negativeKey)) axisValue -= 1;
  return axisValue;
}

/** 눌린 키와 바라보는 방향을 보고 플레이어의 좌우·앞뒤 속도를 정하고, 점프를 시작한다. */
export function handleInput() {
  // 먼저 0으로 되돌려야 키를 뗐을 때 바로 멈춘다.
  // y(위아래)는 건드리지 않는다. 같이 지우면 중력과 점프가 매 프레임 사라진다
  player.velocity.x = 0;
  player.velocity.z = 0;
  if (!state.isPlaying) return;

  // 카메라가 보는 방향을 기준으로 한 오른쪽. 고개를 들거나 숙여도 항상 수평이다
  rightDirection.set(1, 0, 0).applyQuaternion(camera.quaternion);
  // 위쪽과 오른쪽에 모두 직각인 방향이 앞쪽이다.
  // 카메라가 보는 방향을 그대로 쓰면 땅을 보며 걸을 때 땅속으로 들어가 버린다
  forwardDirection.crossVectors(UP_DIRECTION, rightDirection);

  // 걷는 방향만 따로 계산한다. player.velocity에서 바로 길이를 맞추면 위아래 속도까지 바뀐다
  walkVelocity.set(0, 0, 0);
  walkVelocity.addScaledVector(forwardDirection, getAxisInput('KeyW', 'KeyS'));
  walkVelocity.addScaledVector(rightDirection, getAxisInput('KeyD', 'KeyA'));
  // 방향의 길이를 PLAYER_SPEED로 통일한다. 안 하면 대각선 이동이 약 1.4배 빨라진다
  walkVelocity.setLength(CONFIG.PLAYER_SPEED);
  player.velocity.x = walkVelocity.x;
  player.velocity.z = walkVelocity.z;

  // 바닥에 서 있을 때만 위로 튀어 오른다. 그 뒤로는 중력이 속도를 줄여 다시 내려오게 한다
  if (pressedKeys.has('Space') && player.isOnGround) {
    player.velocity.y = CONFIG.JUMP_POWER;
  }
}

/**
 * 플레이어를 움직이고 카메라를 눈 위치로 옮긴다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
export function updatePlayer(dt) {
  // 시작 전이나 ESC로 멈춘 동안에는 떨어지지 않는다. 카메라는 시작 화면에도 필요해 아래에서 늘 맞춘다
  if (state.isPlaying) {
    buildNearbyChunks(player.position); // 땅이 없는 곳으로 걸어 들어가지 않게 먼저 만든다
    moveWithCollision(player, dt);
    // 바닥 구멍으로 떨어지면 멈출 곳이 없다. 시작 위치로 돌려보낸다
    if (player.position.y < CONFIG.FALL_LIMIT_Y) movePlayerToStart();
  }
  camera.position.copy(player.position);
  camera.position.y += CONFIG.EYE_HEIGHT;
}
