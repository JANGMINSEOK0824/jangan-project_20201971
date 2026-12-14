/**
 * main.js
 * 역할: 게임의 시작점. 화면 준비, 입력 처리, 플레이어 이동, 게임 루프를 담당한다.
 * 사용처: index.html 에서 <script type="module" src="main.js"> 로 불러온다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다)
 *
 * NOTE: 구역 번호는 design.md 4장을 따른다. 중간 번호(4, 5, 7~11)는 뒤 Part에서 채운다.
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ===== 1. 설정 =====
// 게임의 느낌을 바꾸는 값은 모두 여기 모은다. 값을 바꿀 때는 여기만 고친다.
const CONFIG = {
  MAX_DT_SEC: 0.1,        // 프레임 간격 최대값 (초), 벽 뚫림 방지
  PLAYER_SPEED: 5,        // 초당 이동 블록 수
  EYE_HEIGHT: 1.6,        // 발바닥에서 눈까지의 높이 (블록)
  CAMERA_FOV_DEG: 75,     // 시야각 (도). 클수록 넓게 보이지만 가장자리가 휘어 보임
  SKY_COLOR: 0x87ceeb,    // 하늘색 (0x 뒤는 CSS의 #87ceeb 와 같은 색 번호)
  GROUND_COLOR: 0x5fa83f, // 잔디 느낌의 초록
  GROUND_SIZE: 64,        // 평지 한 변 길이 (블록)
  LIGHT_INTENSITY: 3,     // 빛의 세기. 1이면 초록 땅이 칙칙하게 어두워 보임
};

// ===== 2. 상태 =====
// 게임이 진행되면서 바뀌는 값을 한곳에 모은 "게임 기록장"
const state = {
  isPlaying: false, // 마우스가 화면에 잠겨 있는 동안만 true
};

// ===== 3. 화면 준비 =====
// scene: 땅과 빛을 올려놓는 무대
const scene = new THREE.Scene();
// 따로 하늘을 만들지 않고 무대의 배경색으로 하늘을 표현한다
scene.background = new THREE.Color(CONFIG.SKY_COLOR);

// camera: 플레이어의 눈. 두 번째 값은 화면의 가로/세로 비율이며, 틀리면 그림이 찌그러진다
const camera = new THREE.PerspectiveCamera(
  CONFIG.CAMERA_FOV_DEG,
  window.innerWidth / window.innerHeight
);

// renderer: 무대를 사진 찍듯 화면에 그려 주는 사진사. antialias는 계단 현상을 줄인다
const renderer = new THREE.WebGLRenderer({ antialias: true });
// 고해상도 모니터에서 흐릿하게 보이지 않도록 모니터의 픽셀 비율을 알려 준다
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
// 사진사가 쓰는 도화지(canvas)를 실제 웹페이지에 붙인다
document.body.appendChild(renderer.domElement);

// 모든 방향에서 고르게 비추는 빛. 빛이 없으면 땅이 까맣게 보인다
const ambientLight = new THREE.AmbientLight('white', CONFIG.LIGHT_INTENSITY);
scene.add(ambientLight);

/**
 * 초록 평지를 만들어 돌려준다.
 *
 * @returns {THREE.Mesh} 눕혀 놓은 초록 판
 */
function createGround() {
  // geometry는 모양, material은 겉면의 색. 둘을 합친 것이 mesh(눈에 보이는 물체)다
  const geometry = new THREE.PlaneGeometry(CONFIG.GROUND_SIZE, CONFIG.GROUND_SIZE);
  const material = new THREE.MeshLambertMaterial({ color: CONFIG.GROUND_COLOR });
  const ground = new THREE.Mesh(geometry, material);
  // 판은 처음에 벽처럼 서 있다. x축으로 -90도 돌려야 앞면이 하늘을 보며 눕는다
  ground.rotation.x = -Math.PI / 2;
  return ground;
}

scene.add(createGround());

/** 창 크기가 바뀌면 카메라 비율과 그림 크기를 다시 맞춘다. */
function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  // 카메라 값을 바꾼 뒤에는 이 함수를 불러야 실제로 적용된다
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', handleResize);

// ===== 6. 플레이어 =====
// position은 발바닥 위치다. 눈(카메라)은 여기서 EYE_HEIGHT 만큼 위에 있다.
// Vector3는 x, y, z 세 숫자를 묶은 것으로, 처음 값은 모두 0이다.
const player = {
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(), // 1초 동안 움직일 방향과 거리
};

// 마우스를 화면에 잠그고, 마우스 움직임만큼 카메라를 돌려 주는 Three.js 도구
const controls = new PointerLockControls(camera, renderer.domElement);
const startScreen = document.getElementById('start-screen');

// 지금 눌려 있는 키 목록. Set은 같은 값을 두 번 담지 않는 주머니다.
const pressedKeys = new Set();

// 계산용 방향. 매 프레임 새로 만들면 메모리가 낭비되므로 한 번 만들어 계속 쓴다
const UP_DIRECTION = new THREE.Vector3(0, 1, 0);
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();

/** 마우스가 잠기면 안내 화면을 숨기고 게임을 시작한다. */
function handleLock() {
  state.isPlaying = true;
  startScreen.classList.add('is-hidden');
}

/** ESC 등으로 마우스가 풀리면 게임을 멈추고 안내 화면을 다시 보여 준다. */
function handleUnlock() {
  state.isPlaying = false;
  // 키를 누른 채 창을 벗어나면 keyup이 오지 않는다. 비우지 않으면 돌아왔을 때 혼자 걸어간다
  pressedKeys.clear();
  startScreen.classList.remove('is-hidden');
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
function handleInput() {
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
function updatePlayer(dt) {
  // 속도 × 시간 = 이동 거리. 빠른 컴퓨터든 느린 컴퓨터든 1초에 같은 거리를 간다
  player.position.addScaledVector(player.velocity, dt);
  camera.position.copy(player.position);
  camera.position.y += CONFIG.EYE_HEIGHT;
}

// ===== 12. 게임 루프 =====
let previousTimeMs = 0; // 바로 앞 프레임의 시각 (밀리초)

/**
 * 게임 속 모든 것을 dt초만큼 진행시킨다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
function update(dt) {
  updatePlayer(dt);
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

// 화면을 새로 그릴 때마다 animate를 불러 달라고 부탁한다
renderer.setAnimationLoop(animate);
