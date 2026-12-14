/**
 * main.js
 * 역할: 게임의 시작점. 화면 준비, 지형 생성, 입력 처리, 플레이어 이동, 게임 루프를 담당한다.
 * 사용처: index.html 에서 <script type="module" src="main.js"> 로 불러온다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다)
 *
 * NOTE: 구역 번호는 design.md 4장을 따른다. 중간 번호(5, 7~11)는 뒤 Part에서 채운다.
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'; // [NEW] 산·계곡 높이 계산용

// ===== 1. 설정 =====
// 게임의 느낌을 바꾸는 값은 모두 여기 모은다. 값을 바꿀 때는 여기만 고친다.
const CONFIG = {
  MAX_DT_SEC: 0.1,        // 프레임 간격 최대값 (초), 벽 뚫림 방지
  PLAYER_SPEED: 5,        // 초당 이동 블록 수
  EYE_HEIGHT: 1.6,        // 발바닥에서 눈까지의 높이 (블록)
  CAMERA_FOV_DEG: 75,     // 시야각 (도). 클수록 넓게 보이지만 가장자리가 휘어 보임
  SKY_COLOR: 0x87ceeb,    // 하늘색 (0x 뒤는 CSS의 #87ceeb 와 같은 색 번호)
  GROUND_COLOR: 0x5fa83f, // 잔디 느낌의 초록
  LIGHT_INTENSITY: 1.5,   // [NEW] 사방에서 고르게 비추는 빛의 세기. 그늘진 면의 밝기가 됨
  SUN_INTENSITY: 2,       // [NEW] 한쪽에서 비추는 햇빛의 세기. 클수록 면마다 밝기 차이가 커짐
  WORLD_SIZE: 64,         // [NEW] 지형 한 변 길이 (블록). 짝수로 정해야 좌표가 정수가 됨
  MAX_TERRAIN_HEIGHT: 24, // [NEW] 가장 높은 산에 쌓이는 블록 수
  NOISE_SCALE: 0.03,      // [NEW] 작을수록 산이 넓고 완만함
  TERRAIN_SEED: 1,        // [NEW] 지형 번호. 같은 번호면 늘 같은 지형이 나옴
};

// ===== 2. 상태 =====
// 게임이 진행되면서 바뀌는 값을 한곳에 모은 "게임 기록장"
const state = {
  isPlaying: false, // 마우스가 화면에 잠겨 있는 동안만 true
};

// ===== 3. 화면 준비 =====
// scene: 블록과 빛을 올려놓는 무대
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

// 모든 방향에서 고르게 비추는 빛. 빛이 없으면 블록이 까맣게 보인다
const ambientLight = new THREE.AmbientLight('white', CONFIG.LIGHT_INTENSITY);
scene.add(ambientLight);

// [NEW] 해처럼 한쪽에서 비추는 빛. 이 빛이 없으면 블록의 모든 면이 같은 색이라 한 덩어리로 보인다
const sunLight = new THREE.DirectionalLight('white', CONFIG.SUN_INTENSITY);
// [NEW] 해가 있는 방향. x, y, z를 모두 다르게 해야 윗면·옆면·앞면의 밝기가 서로 달라진다
sunLight.position.set(1, 2, 0.5);
scene.add(sunLight);

/** 창 크기가 바뀌면 카메라 비율과 그림 크기를 다시 맞춘다. */
function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  // 카메라 값을 바꾼 뒤에는 이 함수를 불러야 실제로 적용된다
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

window.addEventListener('resize', handleResize);

// ===== 4. 지형 =====
// [NEW] 구역 전체가 Part 2에서 새로 생겼다

// [NEW] 월드의 모든 블록 지도: "x,y,z" → 블록 종류. 예: "10,5,-3" → 'grass'
// Map은 키를 주면 값을 바로 찾아 주는 사전이다 (ABAP의 HASHED TABLE과 비슷)
const blockMap = new Map();

// [NEW] 어떤 블록의 바로 옆 여섯 칸으로 가는 방향 [x, y, z]
const NEIGHBOR_OFFSETS = [
  [1, 0, 0], [-1, 0, 0], // 좌우
  [0, 1, 0], [0, -1, 0], // 위아래
  [0, 0, 1], [0, 0, -1], // 앞뒤
];

// [NEW] 노이즈: 완전한 무작위와 달리 가까운 곳끼리 값이 비슷해서 산처럼 부드럽게 이어진다
const terrainNoise = createTerrainNoise();

/**
 * [NEW] TERRAIN_SEED로 정해지는 노이즈 도구를 만든다.
 *
 * @returns {SimplexNoise} 같은 번호면 항상 같은 값을 내는 노이즈
 *
 * NOTE: 번호를 정하지 않으면 새로고침할 때마다 지형이 달라진다.
 *       그러면 Part 8에서 저장한 블록이 엉뚱한 자리에 놓인다.
 */
function createTerrainNoise() {
  // [NEW] 번호를 한 번 넣어 두면, 그 뒤로 나오는 숫자의 순서가 늘 똑같다
  THREE.MathUtils.seededRandom(CONFIG.TERRAIN_SEED);
  // [NEW] SimplexNoise는 random()이 들어 있는 객체를 받아 그 숫자로 지형을 섞는다
  return new SimplexNoise({ random: () => THREE.MathUtils.seededRandom() });
}

/**
 * [NEW] 블록 좌표를 blockMap에서 쓰는 글자 키로 바꾼다.
 *
 * @returns {string} "x,y,z" 모양의 키
 */
function getBlockKey(x, y, z) {
  return `${x},${y},${z}`;
}

/**
 * [NEW] 노이즈로 (x, z) 자리의 지면 높이를 계산한다.
 *
 * @param {number} x - 블록의 좌우 좌표
 * @param {number} z - 블록의 앞뒤 좌표
 * @returns {number} 맨 위 블록의 y좌표 (0 ~ MAX_TERRAIN_HEIGHT - 1)
 */
function getTerrainHeight(x, z) {
  // [NEW] 좌표에 작은 수를 곱하면 노이즈를 천천히 훑게 되어 산이 넓고 완만해진다
  const noiseValue = terrainNoise.noise(x * CONFIG.NOISE_SCALE, z * CONFIG.NOISE_SCALE);
  // [NEW] 노이즈는 -1 ~ 1 사이로 나온다. 높이로 쓰기 쉽게 0 ~ 1 사이로 바꾼다
  const heightRatio = (noiseValue + 1) / 2;
  // [NEW] y가 0부터 시작하므로 1을 빼야 쌓인 블록 수가 최대 높이를 넘지 않는다.
  //       블록은 정수 자리에만 놓이므로 반올림한다
  return Math.round(heightRatio * (CONFIG.MAX_TERRAIN_HEIGHT - 1));
}

/**
 * [NEW] 높이를 보고 블록 종류를 정한다.
 *
 * @param {number} y - 블록의 높이
 * @param {number} surfaceY - 그 자리의 지면 높이
 * @returns {string} 블록 종류
 */
function getBlockTypeAt(y, surfaceY) {
  // TODO: Part 9에서 y와 surfaceY를 비교해 눈·흙·돌을 나눈다. 지금은 잔디뿐이라 쓰지 않는다
  return 'grass';
}

/** [NEW] 고정 크기 지형의 모든 블록을 blockMap에 적는다. (아직 화면에는 그리지 않는다) */
function fillTerrainBlocks() {
  // [NEW] 월드 한가운데가 (0, 0)이 되도록 절반만큼 마이너스 쪽(왼쪽·앞쪽)에서 시작한다
  const start = -CONFIG.WORLD_SIZE / 2;
  const end = start + CONFIG.WORLD_SIZE;

  for (let x = start; x < end; x++) {
    for (let z = start; z < end; z++) {
      addTerrainColumn(x, z);
    }
  }
}

/** [NEW] (x, z) 자리에 바닥부터 지면까지 블록을 한 줄로 쌓는다. */
function addTerrainColumn(x, z) {
  const surfaceY = getTerrainHeight(x, z);
  for (let y = 0; y <= surfaceY; y++) {
    // NOTE: 자연 지형은 플레이어가 바꾼 블록이 아니므로 setBlock을 거치지 않고 바로 넣는다
    blockMap.set(getBlockKey(x, y, z), getBlockTypeAt(y, surfaceY));
  }
}

/** [NEW] 여섯 옆 칸 중 하나라도 비어 있으면(겉으로 드러났으면) true를 돌려준다. */
function isExposedBlock(x, y, z) {
  return NEIGHBOR_OFFSETS.some(
    ([dx, dy, dz]) => !blockMap.has(getBlockKey(x + dx, y + dy, z + dz))
  );
}

/**
 * [NEW] blockMap에서 겉으로 드러난 블록의 좌표만 골라낸다.
 *
 * @returns {number[][]} [x, y, z] 좌표 목록
 *
 * PERF: 사방이 막힌 땅속 블록은 어차피 보이지 않는다. 빼면 그릴 양이 크게 줄어든다.
 */
function getExposedBlocks() {
  // [NEW] "10,5,-3" 같은 키를 쉼표로 잘라 숫자 [10, 5, -3]으로 되돌린다
  const allPositions = [...blockMap.keys()].map((key) => key.split(',').map(Number));
  return allPositions.filter(([x, y, z]) => isExposedBlock(x, y, z));
}

/**
 * [NEW] 겉면 블록을 모두 담은 지형 물체를 만든다.
 *
 * @returns {THREE.InstancedMesh} 블록 수천 개가 들어 있는 물체 하나
 *
 * PERF: 블록마다 Mesh를 만들면 그래픽카드에 그리기 명령을 수천 번 보내야 해서 느리다.
 *       InstancedMesh는 같은 모양을 "위치 목록"과 함께 한 번의 명령으로 그린다.
 */
function createTerrainMesh() {
  const exposedBlocks = getExposedBlocks();
  // [NEW] 가로·세로·높이가 1인 상자. 위치를 정수로 놓으면 빈틈없이 맞붙는다
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: CONFIG.GROUND_COLOR });
  const terrainMesh = new THREE.InstancedMesh(geometry, material, exposedBlocks.length);

  // [NEW] Matrix4는 위치·회전·크기를 한 번에 담는 숫자표다. 여기서는 위치만 적는다
  const blockMatrix = new THREE.Matrix4();
  exposedBlocks.forEach(([x, y, z], index) => {
    blockMatrix.makeTranslation(x, y, z);
    terrainMesh.setMatrixAt(index, blockMatrix);
  });
  return terrainMesh;
}

// [NEW] 지도를 먼저 다 채워야 어떤 블록이 막혀 있는지 알 수 있다. 순서를 바꾸면 안 된다
fillTerrainBlocks();
scene.add(createTerrainMesh());

// ===== 6. 플레이어 =====
// position은 발바닥 위치다. 눈(카메라)은 여기서 EYE_HEIGHT 만큼 위에 있다.
// Vector3는 x, y, z 세 숫자를 묶은 것으로, 처음 값은 모두 0이다.
const player = {
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(), // 1초 동안 움직일 방향과 거리
};
// [NEW] 충돌 검사가 없는 동안 산 속에 갇히지 않도록 가장 높은 산보다 위에서 시작한다
player.position.y = CONFIG.MAX_TERRAIN_HEIGHT;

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
