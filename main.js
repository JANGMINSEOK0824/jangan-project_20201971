/**
 * main.js
 * 역할: 게임의 시작점. 화면 준비, 지형 생성, 블록 설치·파괴, 입력 처리, 플레이어 이동, 게임 루프를 담당한다.
 * 사용처: index.html 에서 <script type="module" src="main.js"> 로 불러온다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다)
 *
 * NOTE: 구역 번호는 design.md 4장을 따른다. 중간 번호(7~11)는 뒤 Part에서 채운다.
 */

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'; // 산·계곡 높이 계산용

// ===== 1. 설정 =====
// 게임의 느낌을 바꾸는 값은 모두 여기 모은다. 값을 바꿀 때는 여기만 고친다.
const CONFIG = {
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

// 해처럼 한쪽에서 비추는 빛. 이 빛이 없으면 블록의 모든 면이 같은 색이라 한 덩어리로 보인다
const sunLight = new THREE.DirectionalLight('white', CONFIG.SUN_INTENSITY);
// 해가 있는 방향. x, y, z를 모두 다르게 해야 윗면·옆면·앞면의 밝기가 서로 달라진다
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
 *       InstancedMesh는 같은 모양을 "위치 목록"과 함께 한 번의 명령으로 그린다.
 */
function createTerrainMesh() {
  const exposedBlocks = getExposedBlocks();
  // 가로·세로·높이가 1인 상자. 위치를 정수로 놓으면 빈틈없이 맞붙는다
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: CONFIG.GROUND_COLOR });
  const terrainMesh = new THREE.InstancedMesh(geometry, material, exposedBlocks.length);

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
// [NEW] 블록이 바뀌면 새 지형으로 갈아 끼워야 하므로 const가 아닌 let으로 기억해 둔다
let terrainMesh = createTerrainMesh();
scene.add(terrainMesh);

/**
 * [NEW] 바뀐 blockMap에 맞춰 지형을 처음부터 다시 만들어 갈아 끼운다.
 *
 * PERF: 바뀐 블록만 고치는 것보다 느리지만 코드가 훨씬 단순하다. 클릭할 때만 불러서 괜찮다.
 *       Part 6에서 청크로 나누면 청크 하나만 다시 만들면 되므로 더 빨라진다.
 */
function refreshTerrainMesh() {
  scene.remove(terrainMesh);
  // [NEW] 무대에서 빼도 그래픽카드 메모리에는 남아 있다. 직접 비우지 않으면 클릭할수록 쌓인다
  terrainMesh.geometry.dispose();
  terrainMesh.material.dispose();
  terrainMesh.dispose();

  terrainMesh = createTerrainMesh();
  scene.add(terrainMesh);
}

// ===== 5. 블록 조작 =====
// [NEW] 구역 전체가 Part 3에서 새로 생겼다

// [NEW] 플레이어가 바꾼 블록만 적는 기록장. 부순 자리는 null로 적는다 (Part 8에서 저장할 내용)
const changedBlocks = new Map();

// [NEW] 브라우저가 정해 둔 마우스 버튼 번호 (event.button 값)
const MOUSE_BUTTON_LEFT = 0;
const MOUSE_BUTTON_RIGHT = 2;

// [NEW] Three.js는 화면 좌표를 -1 ~ 1로 센다. 그래서 (0, 0)이 조준점이 있는 한가운데다
const SCREEN_CENTER = new THREE.Vector2(0, 0);

// [NEW] Raycaster: 눈에서 보이지 않는 직선을 쏘아 무엇에 맞는지 알려 주는 도구 (레이저 포인터와 비슷)
const raycaster = new THREE.Raycaster();
// [NEW] 이 거리보다 멀리 있는 블록은 맞지 않은 것으로 친다
raycaster.far = CONFIG.REACH_DISTANCE;

/** [NEW] 그 자리에 단단한 블록이 있으면 true를 돌려준다. */
function isSolidBlock(x, y, z) {
  return blockMap.has(getBlockKey(x, y, z));
}

/**
 * [NEW] 블록을 놓고, 플레이어가 바꿨다는 기록을 남긴다.
 *
 * 주의: 지도만 바꾼다. 화면에 보이게 하려면 refreshTerrainMesh()를 불러야 한다.
 *       나눠 둔 이유는 여러 블록을 바꿀 때 마지막에 한 번만 다시 그리기 위해서다.
 */
function setBlock(x, y, z, type) {
  const blockKey = getBlockKey(x, y, z);
  blockMap.set(blockKey, type);
  changedBlocks.set(blockKey, type);
}

/**
 * [NEW] 블록을 없애고, 플레이어가 부쉈다는 기록을 남긴다.
 *
 * 주의: setBlock과 마찬가지로 화면은 refreshTerrainMesh()를 불러야 바뀐다.
 */
function removeBlock(x, y, z) {
  const blockKey = getBlockKey(x, y, z);
  blockMap.delete(blockKey);
  // [NEW] 지우지 않고 null을 적는다. 그래야 "원래 있던 블록을 부쉈다"는 사실이 남는다
  changedBlocks.set(blockKey, null);
}

/**
 * [NEW] 조준점이 가리키는 블록과 맞은 면을 찾는다.
 *
 * @returns {{position: THREE.Vector3, normal: THREE.Vector3} | null}
 *   position은 블록 좌표, normal은 맞은 면이 바라보는 방향. 닿는 블록이 없으면 null
 */
function getTargetBlock() {
  raycaster.setFromCamera(SCREEN_CENTER, camera);
  // [NEW] 맞은 것들이 가까운 순서로 나온다. 맨 앞(0번)이 눈에 보이는 블록이다
  const [nearestHit] = raycaster.intersectObject(terrainMesh);
  if (!nearestHit) return null;

  // [NEW] instanceId는 "몇 번째 블록에 맞았는가"다. 그 블록의 위치표를 꺼내 좌표로 바꾼다
  const blockMatrix = new THREE.Matrix4();
  terrainMesh.getMatrixAt(nearestHit.instanceId, blockMatrix);
  const position = new THREE.Vector3().setFromMatrixPosition(blockMatrix);
  return { position, normal: nearestHit.face.normal };
}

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
