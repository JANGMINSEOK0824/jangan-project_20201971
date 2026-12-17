# Voxel World 설계서 (design.md)

> 이 문서는 **어떻게 만들지(설계)** 를 정한 문서입니다.
> - 규칙: `coding-conventions.md` (이름·주석·코드 품질)
> - 진행 순서·완료 기준: `game-project-guide.md` (Part 1~10)
> - 설계: 이 파일
>
> Claude Code는 코드를 쓰기 전에 세 문서를 모두 읽고, **여기 정한 함수 이름·데이터 모양을 그대로** 사용합니다.
> 설계를 바꿔야 하면 먼저 이유를 말하고 허락을 받은 뒤 **이 파일부터 고칩니다.**

---

## 1. 확정한 기술 결정

| 항목 | 결정 | 이유 |
|---|---|---|
| Three.js 불러오기 | **ES 모듈 + importmap**, 버전 고정 | 최신 Three.js는 모듈 방식 중심. 시점 조작·노이즈 도구가 Three.js 안(addons)에 있어 새 라이브러리가 필요 없음 |
| Three.js 버전 | **`0.187.0`** (2026-12-14 검색 기준 최신으로 보임) | `@latest` 금지 규칙. Part 1 시작 시 jsDelivr에서 해당 버전이 열리는지 한 번 더 확인 |
| 실행 | VS Code **Live Server** 필수 | ES 모듈은 파일 더블클릭(`file://`)으로는 동작하지 않음 |
| 시점 조작 | `PointerLockControls` (Three.js addons) | 클릭하면 마우스가 화면에 잠기고 시야가 돌아감 |
| 지형 노이즈 | `SimplexNoise` (Three.js addons) | 산·계곡 높이 계산 |
| 블록 그리기 | **`InstancedMesh`** + 겉면 블록만 그리기 | 블록마다 따로 만들면 매우 느림. 합치기 방식은 초보자에게 어려움 |
| 텍스처 | **16×16 픽셀 그림 직접 제작** (Piskel 등으로 그리거나 스크립트로 생성) | 저작권 걱정 없음. `docs/credits.md`에 "직접 제작" 기록 |

### index.html 의 불러오기 모양 (Part 1에서 작성)

```html
<script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"
    }
  }
</script>
<script type="module" src="main.js"></script>
```

```js
// main.js 맨 위
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js'; // Part 2부터
```

> NOTE: importmap 버전 두 곳(`three`, `three/addons/`)은 **항상 같은 숫자**여야 한다. 다르면 이상한 오류가 난다.

---

## 2. 전체 원리 (비유)

| 부품 | 하는 일 | 비유 |
|---|---|---|
| `scene` | 블록·좀비·빛을 담는 공간 | 연극 무대 |
| `camera` | 플레이어의 눈 | 관객의 눈 |
| `renderer` | 무대를 화면에 그림 | 사진사 |
| 게임 루프 `animate()` | 1초에 약 60번: **입력 → 갱신 → 그리기** | 만화책 한 장씩 넘기기 |
| `state` | 체력·선택 블록 등 현재 값 | 게임 기록장 |

---

## 3. 폴더 구조

```
voxel-world/
├─ CLAUDE.md                 # @game-project-guide.md @coding-conventions.md @design.md
├─ game-project-guide.md
├─ coding-conventions.md
├─ design.md                 # 이 파일
├─ index.html
├─ style.css
├─ main.js                  # 시작점, 게임 루프
├─ src/
│   ├─ config.js             # CONFIG
│   ├─ state.js              # state
│   ├─ scene.js              # scene, camera, renderer, 빛
│   ├─ terrain.js            # 땅 높이·블록 종류 계산
│   ├─ block-materials.js    # 블록 텍스처·재질
│   ├─ ui.js                 # 인벤토리 (체력바는 Part 10)
│   ├─ storage.js            # 바꾼 블록 저장·불러오기 (localStorage)
│   ├─ effects.js            # 블록 파괴 파편
│   ├─ world.js              # 블록 지도, 청크, 블록 찾기·바꾸기
│   ├─ physics.js            # 중력, 블록 충돌 (플레이어·좀비 공용)
│   └─ player.js             # 입력, 이동, 클릭으로 블록 조작
├─ assets/textures/          # grass-top.png, dirt.png, wood-top.png, stone.png, brick.png, snow.png ...
└─ docs/credits.md
```

---

## 4. 구역과 파일

처음엔 `main.js` 한 파일로 시작해 Part 3 뒤에 `src/`로 나눴다. 구역 번호와 제목은 나눈 뒤에도 그대로 쓴다.

| 구역 제목 | 내용 | 파일 | 생기는 Part |
|---|---|---|---|
| `// ===== 1. 설정 =====` | `CONFIG` | `src/config.js` | 1 |
| `// ===== 2. 상태 =====` | `state` | `src/state.js` | 1 |
| `// ===== 3. 화면 준비 =====` | scene, camera, renderer, 빛 | `src/scene.js` | 1 |
| `// ===== 4. 지형 (높이·종류 계산) =====` | 높이 계산, 블록 종류 결정 | `src/terrain.js` | 2 |
| `// ===== 4. 지형 (블록 재질) =====` | 텍스처 불러오기, 재질 만들기 | `src/block-materials.js` | 5 |
| `// ===== 4. 지형 =====` | 블록 지도, 겉면 블록 고르기·그리기 | `src/world.js` | 2, 6 |
| `// ===== 5. 블록 조작 =====` | 블록 찾기·바꾸기, 조준 | `src/world.js` | 3 |
| `// ===== 5. 블록 조작 (플레이어의 클릭) =====` | 클릭 처리, 몸과 겹침 검사 | `src/player.js` | 3 |
| `// ===== 6. 플레이어 (중력·충돌, 공용) =====` | `moveWithCollision` | `src/physics.js` | 4 |
| `// ===== 6. 플레이어 =====` | 입력, 이동, 점프, 시작 위치 | `src/player.js` | 1, 4 |
| `// ===== 7. 청크 =====` | 청크 생성·정리 | `src/world.js` | 6 |
| `// ===== 8. 화면 UI =====` | 인벤토리, 체력바, 게임 오버 화면 | `src/ui.js` | 7, 10 |
| `// ===== 9. 저장 =====` | localStorage | `src/storage.js` | 8 |
| `// ===== 10. 효과 =====` | 파괴 파편 | `src/effects.js` | 8 |
| `// ===== 11. 좀비 =====` | 생성, 추격, 멀어지면 가까이로 다시 놓기 | `main.js` | 9 |
| `// ===== 12. 게임 루프 =====` | `animate()` | `main.js` | 1 |

**불러오는 방향**: 아래 순서로만 `import` 한다. 거꾸로 부르면 두 파일이 서로를 부르며 꼬인다(순환 import).

```
config.js, state.js  →  scene.js, terrain.js, block-materials.js, ui.js, storage.js, effects.js  →  world.js  →  physics.js  →  player.js  →  main.js
```

같이 쓰는 값(`scene`, `camera`, `state` 등)은 만든 파일에서 `export` 하고, 쓰는 파일에서 `import` 한다.

아직 쓰지 않는 구역은 만들지 않는다. (해당 Part에서 처음 추가)

---

## 5. 데이터 설계 (처음 정하고 바꾸지 않음)

### 5-1. 블록 기록

```js
// 만들어져 있는 청크의 모든 블록: "x,y,z" → 블록 종류
const blockMap = new Map();      // "10,5,-3" → 'grass'

// 플레이어가 바꾼 블록만 (저장용)
const changedBlocks = new Map(); // "10,5,-3" → 'brick' 또는 null(부숨)

// 지금 만들어져 있는 청크: "cx,cz" → 청크 정보 (Part 6)
const chunkMap = new Map();      // "0,-1" → { cx, cz, blockKeys, meshes } (meshes는 종류마다 하나씩)
```

- `blockMap` = 지도 전체, `changedBlocks` = 내가 지도에 그린 낙서.
- 불러올 때: 지형을 새로 만든 뒤 → 낙서를 덮어씌운다. 청크를 다시 만들 때도 같다.
- 청크를 정리하면 그 청크의 블록은 `blockMap`에서 지우고, `changedBlocks`는 남긴다. `blockKeys`는 그때 지울 블록의 목록이다.
- ABAP 비교: `Map`은 키로 바로 찾는 `HASHED TABLE`과 비슷하다.

### 5-2. 블록 종류

| 키 | 용도 | Part |
|---|---|---|
| `'grass'` | 표면 (윗면 잔디, 옆면 흙) | 2, 5 |
| `'dirt'` | 잔디 아래 | 9 |
| `'stone'` | 지하, 인벤토리 | 7, 9 |
| `'wood'` | 인벤토리 | 7 |
| `'brick'` | 인벤토리 | 7 |
| `'snow'` | 산 정상 | 9 |

### 5-3. 저장 형식 (Part 8)

```js
// 키: voxelWorld:changedBlocks:v1
{ "version": 1, "blocks": { "10,5,-3": "brick", "4,7,2": null } }
```

- `null` = 원래 있던 블록을 부쉈다는 뜻.
- 형식을 바꿔야 하면 키를 `v2`로 올리고, 사용자에게 먼저 알린다.

### 5-4. 움직이는 것(entity) 공통 모양

플레이어와 좀비가 **같은 모양**을 쓴다. 그래야 Part 9에서 충돌 코드를 다시 쓰지 않는다.

```js
{
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(),
  width: 0.6,       // 블록 단위
  height: 1.8,      // 블록 단위
  isOnGround: false,
}
```

### 5-5. state 객체

```js
const state = {
  isPlaying: false,          // Part 1
  selectedBlockType: 'grass',// Part 7
  health: CONFIG.PLAYER_MAX_HEALTH, // Part 10
  lastHitTimeSec: -Infinity, // Part 10, 무적 시간 계산용
  isGameOver: false,         // Part 10
};
```

---

## 6. 좌표 변환 (이 함수들로만)

```js
function getBlockKey(x, y, z)   // → "x,y,z"
function getChunkKey(cx, cz)    // → "cx,cz"
function getChunkCoord(x, z)    // → { cx, cz }  반드시 Math.floor 사용
```

> NOTE: `-1 / 16`을 `Math.trunc`·`parseInt`로 자르면 0이 된다. `Math.floor`를 써야 -1이 나온다. 그래서 이 계산은 한 곳에만 둔다.

블록 하나는 정수 좌표 `(x, y, z)`의 중심에 놓인다. (블록이 x-0.5 ~ x+0.5 범위를 차지)

---

## 7. 핵심 함수 (뒤 Part가 다시 쓰는 것)

| 함수 | 역할 | 처음 Part | 다시 쓰는 Part |
|---|---|---|---|
| `getTerrainHeight(x, z)` | 노이즈로 지면 높이 계산 | 2 | 6, 9 |
| `getBlockTypeAt(y, surfaceY)` | 높이로 블록 종류 결정 (처음엔 늘 `'grass'`) | 2 | 9 |
| `createBlockMaterials(blockType)` | 종류 이름을 받아 여섯 면 재질 만들기 | 5 | 7, 9 |
| `isSolidBlock(x, y, z)` | 그 자리에 단단한 블록이 있는가 | 3 | 4, 9 |
| `setBlock(x, y, z, type)` | 블록 추가 + `changedBlocks` 기록 | 3 | 7, 8 |
| `removeBlock(x, y, z)` | 블록 삭제 + 기록, 부순 종류를 돌려줌(파편 색) | 3 | 8 |
| `getTargetBlock()` | 조준한 블록과 맞은 면 찾기 | 3 | 7 |
| `moveWithCollision(entity, dt)` | 중력 + 충돌 이동 (**플레이어·좀비 공용**) | 4 | 9 |
| `buildChunk(cx, cz)` | 청크 만들기 | 6 | 8 |
| `disposeChunk(chunkKey)` | 청크 정리 (메모리 해제) | 6 | — |
| `buildNearbyChunks(position)` | 발밑 3×3 청크를 즉시 만들기 (추락 방지) | 6 | 9 |
| `updateChunks(position, maxBuildCount)` | 멀어진 청크 정리, 빠진 청크를 가까운 것부터 만들기 | 6 | — |
| `updateInventoryBar()` | 고른 칸에 표시 붙이기 | 7 | — |
| `refreshChunkAt(x, z)` | 바뀐 블록의 청크만(경계면 옆 청크도) 다시 그리기 | 6 | 7, 8 |
| `saveChangedBlocks(changedBlocks)` | 저장 (블록을 바꿀 때마다) | 8 | — |
| `loadChangedBlocks()` | 불러오기 (`try-catch`, 항목마다 검사해 잘못된 것만 버림) | 8 | — |
| `clearSavedBlocks()` | 저장 지우기 (R키 → 확인 창 → 새로고침) | 8 | — |
| `spawnBreakParticles(x, y, z, type)` | 파편 만들기 | 8 | — |
| `updateParticles(dt)` | 파편 움직이기, 수명이 다하면 정리 | 8 | — |
| `updateZombies(dt)` | 좀비 추격 (막히면 점프, 멀어지거나 떨어지면 `placeZombieNearPlayer`로 다시 놓기) | 9 | 10 |
| `updateHealthBar()` | 체력바 갱신 (0~100%로 자름) | 10 | — |
| `checkZombieHits()` | 바닥 거리 `ZOMBIE_HIT_DISTANCE` 안이고 높이 차이가 키보다 작은 좀비가 있으면 피해 (`main.js`) | 10 | — |
| `damagePlayer(amount)` | 무적 시간(`state.lastHitTimeSec`)이 지났으면 체력을 줄이고, 0 이하면 `showGameOver` (`main.js`) | 10 | — |
| `showGameOver()` / `restartGame()` | 게임 오버 화면 띄우기 / 클릭하면 체력을 채우고 처음 자리에서 다시 시작 (`main.js`) | 10 | — |
| `stopPlaying()` / `respawnPlayer()` | 마우스 잠금 풀기 / 시작 위치로 옮기고 다시 잠그기 (`src/player.js`) | 10 | — |

**플레이어의 블록 추가·삭제는 항상 `setBlock` / `removeBlock`을 거친다.** 그래야 `changedBlocks`에 기록이 남는다. 단, 지형 생성은 플레이어 변경이 아니므로 `blockMap`에 바로 넣는다.

---

## 8. 구조 규칙 (설계 결정)

1. **게임 루프**: `animate()` 안에서 `handleInput → update(dt) → renderer.render` 순서.
2. **dt 제한**: `dt`는 최대 `0.1`초로 자른다. (탭을 바꿨다 오면 dt가 커져 벽을 뚫는 문제 방지) → `CONFIG.MAX_DT_SEC`
3. **충돌**: x → y → z 축을 **하나씩 따로** 움직이며 검사한다. (한꺼번에 하면 벽에 끼임) 빨리 떨어져도 블록을 뚫지 않도록 한 번에 `CONFIG.MAX_STEP_DISTANCE` 이하로 나눠 움직인다.
4. **그리기**: 청크마다, 블록 종류마다 `InstancedMesh` 하나. 사방이 막힌 땅속 블록은 그리지 않는다. (`PERF:` 주석) 옆 청크가 아직 없으면 `getTerrainHeight`와 `changedBlocks`로 그 자리에 블록이 있을지 계산한다.
5. **정리**: 청크·파편·좀비를 없앨 때 `scene.remove()` + `geometry.dispose()` + `material.dispose()`. 단, 블록 재질은 모든 지형이 함께 쓰므로 종류마다 한 번만 만들고 비우지 않는다.
6. **우클릭 설치**: 맞은 블록 좌표 + 맞은 면 방향(`face.normal`) = 새 블록 위치. 플레이어 몸과 겹치면 설치하지 않는다.
7. **텍스처 실패**: 로딩 실패 시 블록 종류별 기본색 재질을 쓴다. 필터는 확대 `NearestFilter`, 축소 `NearestMipmapLinearFilter`(멀리서 지글거림 방지).

---

## 9. CONFIG 초안 (Part마다 필요한 것만 추가)

```js
const CONFIG = {
  // Part 1
  MAX_DT_SEC: 0.1,          // 프레임 간격 최대값 (초), 벽 뚫림 방지
  PLAYER_SPEED: 5,          // 초당 이동 블록 수
  EYE_HEIGHT: 1.6,          // 발바닥에서 눈까지의 높이 (블록)
  CAMERA_FOV_DEG: 75,       // 시야각 (도)
  SKY_COLOR: 0x87ceeb,      // 하늘색
  LIGHT_INTENSITY: 1.5,     // 사방에서 고르게 비추는 빛의 세기
  // Part 2
  MAX_TERRAIN_HEIGHT: 24,
  NOISE_SCALE: 0.03,        // 작을수록 산이 넓고 완만함
  TERRAIN_SEED: 1,          // 지형 번호. 같은 번호면 늘 같은 지형
  SUN_INTENSITY: 2,         // 한쪽에서 비추는 햇빛의 세기
  // Part 3
  REACH_DISTANCE: 5,
  // Part 4
  GRAVITY: 20,
  JUMP_POWER: 8,
  MAX_STEP_DISTANCE: 0.5,   // 충돌 검사 한 번에 움직이는 최대 거리 (블록)
  FALL_LIMIT_Y: -20,        // 이보다 아래로 떨어지면 시작 위치로 돌려보냄
  // Part 5
  BLOCK_TYPES: {            // 블록 종류별 기본색과 그림 경로. 종류를 늘릴 때 한 묶음씩 더함
    grass: {
      color: 0x5fa83f,
      textures: {
        top: 'assets/textures/grass-top.png',
        side: 'assets/textures/grass-side.png',
        bottom: 'assets/textures/dirt.png',
      },
    },
    // Part 7: wood, stone, brick도 같은 모양으로 추가
  },
  // Part 6
  CHUNK_SIZE: 16,
  RENDER_DISTANCE: 3,       // 내 청크에서 몇 청크까지 보일지 (1 이상)
  CHUNKS_PER_FRAME: 1,      // 한 프레임에 새로 만드는 청크 수
  // Part 7
  INVENTORY_BLOCK_TYPES: ['grass', 'wood', 'stone', 'brick'], // 인벤토리 칸 순서 = 숫자키 1~4
  // Part 8
  SAVE_KEY: 'voxelWorld:changedBlocks:v1', // 5-3의 저장 키
  SAVE_VERSION: 1,          // 5-3의 version 값
  PARTICLE_LIFETIME_SEC: 1,
  PARTICLE_COUNT: 8,        // 블록 하나에서 튀는 파편 수
  PARTICLE_SIZE: 0.2,       // 파편 한 변 (블록)
  PARTICLE_SPEED: 4,        // 파편이 튀는 빠르기 (블록/초)
  // Part 9
  SNOW_HEIGHT: 19,          // 지면이 이 높이 이상이면 맨 위가 눈 (땅의 약 8%)
  DIRT_DEPTH: 3,            // 잔디 아래 흙 두께
  ZOMBIE_COUNT: 5,
  ZOMBIE_SPEED: 1.5,
  ZOMBIE_SPAWN_MIN_DISTANCE: 10, // 좀비가 나타나는 거리 (블록)
  ZOMBIE_SPAWN_MAX_DISTANCE: 16, // 발밑 3×3 청크 안이라 땅이 꼭 있는 거리
  ZOMBIE_DESPAWN_DISTANCE: 32,   // 이보다 멀어지면 가까이로 다시 놓음. 렌더 거리(48) 안쪽
  ZOMBIE_STOP_DISTANCE: 0.7,     // 이만큼 가까워지면 멈춤 (몸이 겹치지 않게)
  // 밤 분위기: Part 1·2의 SKY_COLOR 0x2c3e66, LIGHT_INTENSITY 1.0, SUN_INTENSITY 1.2로 낮춤
  // Part 10
  ZOMBIE_HIT_DISTANCE: 0.8,
  ZOMBIE_DAMAGE: 10,
  INVINCIBLE_SECONDS: 1,
  PLAYER_MAX_HEALTH: 100,
};
```

> 값은 시작용 예시. 실행해 보고 조정한다.

---

## 10. Part별 설계표

| Part | 추가 | 바꾸는 파일 | 설계 주의 |
|---|---|---|---|
| 1 뼈대 | 하늘, 평지, 클릭 시작, 시점 회전, WASD | 3개 모두 | 게임 루프·`dt` 제한을 처음부터 |
| 2 지형 | 노이즈 산·계곡 | `main.js` | 높이는 `getTerrainHeight()` 하나로 |
| 3 설치·파괴 | 조준점, 좌·우클릭 | 3개 모두 | `contextmenu` 막기, 면 바깥쪽 설치 |
| 4 중력·점프 | 중력, 점프, 충돌 | `src/physics.js`, `src/player.js`, `src/config.js` | `moveWithCollision`을 entity 공용으로 |
| 5 텍스처 | 윗면 잔디·옆면 흙 | `src/world.js`, `src/config.js`, `assets/`, `docs/credits.md` | 실패 시 기본색, `NearestFilter` |
| 6 청크 | 무한 지형 | `src/world.js`, `src/config.js`, `src/player.js`, `main.js` | `chunkMap`으로 중복 방지, 멀어지면 `disposeChunk` |
| 7 인벤토리 | 1~4 키, 하단 4칸 | `index.html`, `style.css`, `src/ui.js`, `src/config.js`, `src/state.js`, `src/player.js`, `src/world.js`, `assets/` | `inventory-bar` ↔ `inventoryBar` 철자 |
| 8 저장·파편 | localStorage, R키, 파편 | `src/storage.js`, `src/effects.js`, `src/world.js`, `src/player.js`, `src/config.js`, `main.js`, `index.html` | 5-3 형식 그대로, 파편 1초 뒤 정리 |
| 9 높이별·좀비 | 눈·잔디·흙·돌, 좀비 | `src/terrain.js`, `src/config.js`, `main.js`, `assets/`, `docs/credits.md` | `getBlockTypeAt`만 수정, 좀비는 `moveWithCollision` 재사용 |
| 10 체력바 | 체력, 무적, GAME OVER | `index.html`, `style.css`, `src/ui.js`, `src/state.js`, `src/config.js`, `src/player.js`, `main.js` | `state.lastHitTimeSec`, Part 1~9 재점검 |

---

## 11. 설계 변경 기록

| 날짜 | 바꾼 내용 | 이유 |
|---|---|---|
| 2026-12-14 | 최초 작성 (importmap·InstancedMesh·직접 그린 텍스처 확정) | — |
| 2026-12-14 | 9장 CONFIG 초안 Part 1에 `EYE_HEIGHT`, `CAMERA_FOV_DEG`, `SKY_COLOR`, `GROUND_COLOR`, `GROUND_SIZE`, `LIGHT_INTENSITY` 추가 | Part 1의 하늘·평지·시점·빛 값도 매직 넘버 없이 `CONFIG`에 모으기 위해 |
| 2026-12-14 | 9장에 `TERRAIN_SEED`, `SUN_INTENSITY` 추가 | 새로고침해도 같은 지형이 나와야 저장한 블록 자리가 맞고(Part 8), 면마다 밝기가 달라야 블록이 구분됨 |
| 2026-12-14 | 9장에서 `GROUND_SIZE` 삭제, `LIGHT_INTENSITY` 3 → 1.5 | 초록 판이 블록 지형으로 바뀌어 필요 없어졌고, 햇빛이 더해진 만큼 기본 빛을 낮춤 |
| 2026-12-14 | 7장에 지형 생성은 `setBlock` 없이 `blockMap`에 바로 넣는다는 예외 추가 | 지형 생성은 플레이어 변경이 아니므로 `changedBlocks`에 기록하면 안 됨 |
| 2026-12-14 | Part 3 시험용으로 `REACH_DISTANCE`를 임시 30으로 둠, Part 4에서 5로 되돌릴 것 | 중력이 없어 높이 떠 있는 동안에는 5로 땅에 닿지 않음 (9장의 값 5는 그대로 둠) |
| 2026-12-14 | `main.js`를 `src/` 5개 파일로 나눔 (3·4·10장 수정). 2·3구역은 `state.js`·`scene.js`로, 5구역 중 클릭 처리는 `player.js`로 옮김 | 500줄에 가까워져 나눔. 원래 표대로면 `main`↔`world`, `world`↔`player`가 서로 부르게 되어(순환 import) 바꿈. 동작 변경 없음 |
| 2026-12-14 | `src/physics.js` 추가, `moveWithCollision`을 여기에 둠 (3·4·8·10장 수정) | 플레이어와 좀비(Part 9)가 함께 쓰고, `world.js`가 너무 커지지 않게 하기 위해 |
| 2026-12-14 | 9장에 `MAX_STEP_DISTANCE`, `FALL_LIMIT_Y` 추가 | 빨리 떨어질 때 블록을 뚫지 않게 나눠 움직이고, 지형 밖으로 떨어지면 속도를 비우고 시작 위치로 돌려보내기 위해 |
| 2026-12-14 | Part 3 시험용으로 30이던 `REACH_DISTANCE`를 5로 되돌림 | 중력이 생겨 땅에 설 수 있으므로 원래 설계값으로 복귀 |
| 2026-12-14 | 9장의 `GROUND_COLOR`를 없애고 `BLOCK_TYPES`(종류별 기본색·그림 경로) 추가, 7장에 `createBlockMaterials` 추가 | 그림을 바꾸거나 블록 종류를 늘릴 때 한곳만 고치고, Part 7·9에서 재질 함수를 다시 쓰기 위해 |
| 2026-12-14 | 8장 5번(블록 재질은 비우지 않음), 7번(축소용 필터) 보충. 1장에 스크립트로 그림 만드는 방법 추가 | 블록을 바꿀 때마다 그림을 다시 입히지 않고, 멀리 있는 블록의 지글거림을 줄이기 위해 |
| 2026-12-14 | `world.js`에서 높이·종류 계산을 `src/terrain.js`로, 재질을 `src/block-materials.js`로 떼어 냄 (3·4·10장 수정) | Part 6 청크가 들어오면 `world.js`가 500줄에 가까워지고, Part 7·9에서 종류 계산과 재질이 더 늘어나기 때문. 동작 변경 없음 |
| 2026-12-14 | 고정 지형을 청크로 바꿈. 9장에서 `WORLD_SIZE` 삭제, `CHUNKS_PER_FRAME` 추가. 5-1에 `chunkMap` 모양, 7장에 `buildNearbyChunks`·`updateChunks`·`refreshChunkAt` 추가 | 무한 지형을 위해. 한 프레임에 1개씩 만들어 걸을 때 멈칫하지 않게 하고, 블록을 바꾸면 그 청크만 다시 그리기 위해 |
| 2026-12-14 | 8장 4번에 옆 청크가 없을 때의 처리 추가 | 청크 경계의 땅속에 보이지 않는 벽을 그리지 않기 위해 |
| 2026-12-14 | `src/ui.js` 추가, 9장에 `INVENTORY_BLOCK_TYPES`와 `BLOCK_TYPES`의 나무·돌·벽돌 추가, 7장에 `updateInventoryBar` 추가 | Part 7 인벤토리. 칸 순서와 블록 종류를 `CONFIG`만 고쳐 바꿀 수 있게 하기 위해 |
| 2026-12-14 | 5-1의 청크 정보에서 `mesh`를 `meshes` 목록으로 바꿈 | 8장 4번대로 블록 종류마다 `InstancedMesh`를 하나씩 만들기 위해 |
| 2026-12-15 | 10구역(파편)을 `main.js` 대신 `src/effects.js`에 둠, `storage.js`·`effects.js`를 불러오는 방향의 둘째 단에 넣음 (3·4·7·10장 수정) | 블록을 부수는 코드가 `player.js`에 있어, `main.js`에 두면 `player`가 `main`을 부르게 됨(순환 import) |
| 2026-12-15 | 9장에 `SAVE_KEY`, `SAVE_VERSION`, `PARTICLE_COUNT`, `PARTICLE_SIZE`, `PARTICLE_SPEED` 추가. `removeBlock`이 부순 종류를 돌려주게 함 | 저장 키와 파편 모양을 한곳에서 바꾸고, 파편을 부순 블록과 같은 색으로 칠하기 위해 |
| 2026-12-15 | R키 초기화는 확인 창을 거친 뒤 저장을 지우고 새로고침하기로 정함 | R이 W 옆이라 잘못 누르기 쉽고, 새로고침이 모든 청크를 빠짐없이 처음으로 되돌리기 때문 |
| 2026-12-15 | 5-2에 맞춰 `BLOCK_TYPES`에 흙·눈 추가(눈 그림 2장 직접 제작), 9장 `SNOW_HEIGHT` 18 → 19, 좀비 거리 상수 4개 추가 | 18이면 땅의 14%가 눈이라 "산 정상"보다 넓어 보임. 좀비가 땅이 없는 곳에 생기거나 걸어 들어가지 않게 하기 위해 |
| 2026-12-15 | 밤 분위기로 `SKY_COLOR` 0x87ceeb → 0x2c3e66, `LIGHT_INTENSITY` 1.5 → 1.0, `SUN_INTENSITY` 2 → 1.2 | Part 9 요청(배경을 조금 어둡게) |
| 2026-12-15 | 좀비는 없애지 않고 자리만 옮겨 다시 씀. 모양·재질은 모든 좀비가 같이 쓰고 비우지 않음 (8장 5번 보충) | 좀비 수가 늘 `ZOMBIE_COUNT`로 같아서, 새로 만들고 비우는 것보다 짧고 메모리가 새지 않음 |
| 2026-12-17 | `state.js`가 `config.js`를 불러옴 (처음 체력 `PLAYER_MAX_HEALTH`) | 5-5의 `health: CONFIG.PLAYER_MAX_HEALTH`를 그대로 쓰기 위해. 같은 단 안에서 config → state 한 방향이라 순환 없음 |
| 2026-12-17 | 게임 오버 뒤 다시 시작은 새로고침 대신 그 자리에서 체력·위치·좀비만 되돌림. `player.js`에 `stopPlaying`·`respawnPlayer` 추가 | 바꾼 블록은 저장되어 있어 남기고, 땅을 처음부터 다시 만들지 않아 빨리 다시 시작하기 위해. 마우스 잠금은 클릭해야 되므로 게임 오버 화면 클릭에서 부름 |
| 2026-12-17 | 좀비 피해는 바닥 거리뿐 아니라 높이 차이(키 1.8 미만)도 봄 | 탑 위에 있는 플레이어가 아래 좀비에게 맞지 않게 하기 위해 |
