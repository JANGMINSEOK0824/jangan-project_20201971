/**
 * player.js
 * 역할: 키보드·마우스 입력, 플레이어 이동, 클릭으로 블록 부수기·놓기를 담당한다.
 * 사용처: main.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/state.js, src/scene.js, src/world.js
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { camera, renderer } from './scene.js';
import {
  getTargetBlock,
  isSolidBlock,
  refreshTerrainMesh,
  removeBlock,
  setBlock,
} from './world.js';

// ===== 5. 블록 조작 (플레이어의 클릭) =====
// [NEW] 브라우저가 정해 둔 마우스 버튼 번호 (event.button 값)
const MOUSE_BUTTON_LEFT = 0;
const MOUSE_BUTTON_RIGHT = 2;

/**
 * [NEW] (x, y, z) 자리의 블록이 플레이어 몸과 겹치면 true를 돌려준다.
 *
 * 블록은 좌표에서 양쪽으로 0.5씩 차지한다. 세 방향이 모두 겹쳐야 실제로 부딪힌 것이다.
 */
function isOverlappingPlayer(x, y, z) {
  const halfBlock = 0.5; // 블록 한 변(1)의 절반
  const { position, width, height } = player;
  // [NEW] 좌우·앞뒤: 두 중심 사이의 거리가 "절반 + 절반"보다 가까우면 겹친다
  const touchDistance = halfBlock + width / 2;
  const isOverlappingX = Math.abs(position.x - x) < touchDistance;
  const isOverlappingZ = Math.abs(position.z - z) < touchDistance;
  // [NEW] 위아래: position이 몸의 중심이 아니라 발바닥이라서 발과 머리를 따로 비교한다
  const isOverlappingY = position.y < y + halfBlock && position.y + height > y - halfBlock;
  return isOverlappingX && isOverlappingY && isOverlappingZ;
}

/** [NEW] 조준한 블록을 부순다. 닿는 블록이 없으면 아무 일도 하지 않는다. */
function breakTargetBlock() {
  const target = getTargetBlock();
  if (!target) return;

  const { x, y, z } = target.position;
  removeBlock(x, y, z);
  refreshTerrainMesh();
}

/** [NEW] 조준한 면의 바깥쪽에 블록을 놓는다. */
function placeBlockOnTarget() {
  const target = getTargetBlock();
  if (!target) return;

  // [NEW] 맞은 블록에서 면이 바라보는 쪽으로 한 칸. 윗면에 맞았으면 바로 위 칸이 된다
  const { x, y, z } = target.position.add(target.normal);
  // [NEW] 몸과 겹치는 자리에 놓으면 블록 속에 갇힌다
  if (isSolidBlock(x, y, z) || isOverlappingPlayer(x, y, z)) return;

  // TODO: Part 7에서 인벤토리로 고른 종류를 놓는다. 지금은 잔디 하나뿐이다
  setBlock(x, y, z, 'grass');
  refreshTerrainMesh();
}

/** [NEW] 마우스 버튼에 따라 블록을 부수거나 놓는다. */
function handleMouseDown(event) {
  // [NEW] 시작하려고 누른 첫 클릭은 마우스가 잠기기 전이라 여기서 걸러진다
  if (!state.isPlaying) return;
  if (event.button === MOUSE_BUTTON_LEFT) breakTargetBlock();
  if (event.button === MOUSE_BUTTON_RIGHT) placeBlockOnTarget();
}

window.addEventListener('mousedown', handleMouseDown);
// [NEW] 우클릭은 블록 설치에 쓰므로 브라우저 기본 메뉴가 뜨지 않게 막는다
window.addEventListener('contextmenu', (event) => event.preventDefault());

// ===== 6. 플레이어 =====
// position은 발바닥 위치다. 눈(카메라)은 여기서 EYE_HEIGHT 만큼 위에 있다.
// Vector3는 x, y, z 세 숫자를 묶은 것으로, 처음 값은 모두 0이다.
const player = {
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(), // 1초 동안 움직일 방향과 거리
  width: 0.6,  // [NEW] 몸의 가로·앞뒤 두께 (블록)
  height: 1.8, // [NEW] 발바닥부터 머리끝까지의 키 (블록)
};
// 충돌 검사가 없는 동안 산 속에 갇히지 않도록 가장 높은 산보다 위에서 시작한다
player.position.y = CONFIG.MAX_TERRAIN_HEIGHT;

// 마우스를 화면에 잠그고, 마우스 움직임만큼 카메라를 돌려 주는 Three.js 도구
const controls = new PointerLockControls(camera, renderer.domElement);
const startScreen = document.getElementById('start-screen');
const crosshair = document.getElementById('crosshair'); // [NEW] 화면 가운데 조준점

// 지금 눌려 있는 키 목록. Set은 같은 값을 두 번 담지 않는 주머니다.
const pressedKeys = new Set();

// 계산용 방향. 매 프레임 새로 만들면 메모리가 낭비되므로 한 번 만들어 계속 쓴다
const UP_DIRECTION = new THREE.Vector3(0, 1, 0);
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();

/** 마우스가 잠기면 안내 화면을 숨기고 조준점을 보여 주며 게임을 시작한다. */
function handleLock() {
  state.isPlaying = true;
  startScreen.classList.add('is-hidden');
  crosshair.classList.remove('is-hidden'); // [NEW]
}

/** ESC 등으로 마우스가 풀리면 게임을 멈추고 안내 화면을 다시 보여 준다. */
function handleUnlock() {
  state.isPlaying = false;
  // 키를 누른 채 창을 벗어나면 keyup이 오지 않는다. 비우지 않으면 돌아왔을 때 혼자 걸어간다
  pressedKeys.clear();
  startScreen.classList.remove('is-hidden');
  crosshair.classList.add('is-hidden'); // [NEW]
}

// 브라우저는 사용자가 직접 클릭했을 때만 마우스 잠금을 허락한다
startScreen.addEventListener('click', () => controls.lock());
controls.addEventListener('lock', handleLock);
controls.addEventListener('unlock', handleUnlock);

// event.key('w') 대신 event.code('KeyW')를 쓴다. 한글 입력 상태에서도 같은 값이 나오기 때문이다
window.addEventListener('keydown', (event) => pressedKeys.add(event.code));
window.addEventListener('keyup', (event) => pressedKeys.delete(event.code));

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

/** 눌린 키와 바라보는 방향을 보고 플레이어의 속도를 정한다. */
export function handleInput() {
  // 먼저 0으로 되돌려야 키를 뗐을 때 바로 멈춘다
  player.velocity.set(0, 0, 0);
  if (!state.isPlaying) return;

  // 카메라가 보는 방향을 기준으로 한 오른쪽. 고개를 들거나 숙여도 항상 수평이다
  rightDirection.set(1, 0, 0).applyQuaternion(camera.quaternion);
  // 위쪽과 오른쪽에 모두 직각인 방향이 앞쪽이다.
  // 카메라가 보는 방향을 그대로 쓰면 땅을 보며 걸을 때 땅속으로 들어가 버린다
  forwardDirection.crossVectors(UP_DIRECTION, rightDirection);

  player.velocity.addScaledVector(forwardDirection, getAxisInput('KeyW', 'KeyS'));
  player.velocity.addScaledVector(rightDirection, getAxisInput('KeyD', 'KeyA'));
  // 방향의 길이를 PLAYER_SPEED로 통일한다. 안 하면 대각선 이동이 약 1.4배 빨라진다
  player.velocity.setLength(CONFIG.PLAYER_SPEED);
}

/**
 * 플레이어를 움직이고 카메라를 눈 위치로 옮긴다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
export function updatePlayer(dt) {
  // 속도 × 시간 = 이동 거리. 빠른 컴퓨터든 느린 컴퓨터든 1초에 같은 거리를 간다
  player.position.addScaledVector(player.velocity, dt);
  camera.position.copy(player.position);
  camera.position.y += CONFIG.EYE_HEIGHT;
}
