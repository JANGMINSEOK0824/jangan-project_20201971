# Voxel World

브라우저에서 바로 실행되는 3D 복셀(블록) 게임입니다. 마인크래프트풍 게임을 직접 설계하고, Part 1~10의 단계로 나누어 구현했습니다.

> 모바일 통합구현 기말과제

![기술](https://img.shields.io/badge/HTML·CSS·JavaScript-ES%20Modules-f7df1e) ![Three.js](https://img.shields.io/badge/Three.js-0.187.0-black)

## 주요 기능

| 기능 | 내용 |
|---|---|
| 무한 지형 | 노이즈로 산과 계곡을 만들고, 16×16 청크 단위로 플레이어 주변만 만들고 멀어지면 정리 |
| 높이별 블록 | 산꼭대기는 눈, 표면은 잔디, 그 아래 흙, 깊은 곳은 돌 |
| 블록 설치·파괴 | 조준한 블록을 좌클릭으로 부수고, 우클릭으로 조준한 면 바깥쪽에 설치 |
| 인벤토리 | 숫자키 1~4로 잔디·나무·돌·벽돌 선택 |
| 중력·점프·충돌 | 축별로 나누어 움직이며 블록 충돌 검사 (플레이어와 좀비가 같은 코드 사용) |
| 저장·불러오기 | 바꾼 블록만 `localStorage`에 자동 저장, 새로고침해도 유지, R키로 초기화 |
| 파괴 효과 | 부순 블록과 같은 색의 파편이 튀고 1초 뒤 사라짐 |
| 좀비 | 밤 분위기 속에서 좀비 5마리가 플레이어를 추격, 1칸 턱은 점프로 넘음 |
| 체력·게임 오버 | 좀비에 닿으면 체력 감소(피해 후 1초 무적), 0이 되면 GAME OVER 후 클릭으로 다시 시작 |

## 실행 방법

ES 모듈을 쓰기 때문에 파일을 더블클릭해서 열면 동작하지 않고, 웹 서버가 필요합니다.

1. 저장소를 내려받습니다. 게임은 `모바일 통합 구현/min/voxel-world` 폴더에 있습니다.
   ```bash
   git clone https://github.com/JANGMINSEOK0824/jangan-project_20201971.git
   ```
2. VS Code에서 `voxel-world` 폴더를 열고, **Live Server** 확장으로 `index.html`을 엽니다.
   (다른 방법: 폴더에서 `python -m http.server` 실행 후 `http://localhost:8000` 접속)
3. 화면을 클릭하면 게임이 시작됩니다.

Three.js는 CDN(jsDelivr)에서 불러오므로 인터넷 연결이 필요합니다. 빌드 도구나 설치할 패키지는 없습니다.

## 조작법

| 키 | 동작 |
|---|---|
| W A S D | 이동 |
| 스페이스바 | 점프 (바닥에서만) |
| 마우스 | 시야 회전 |
| 좌클릭 / 우클릭 | 블록 부수기 / 블록 놓기 |
| 1 ~ 4 | 블록 고르기 (잔디·나무·돌·벽돌) |
| R | 저장 초기화 (확인 창이 뜸) |
| ESC | 일시정지 |

## 기술 구성

- **HTML / CSS / JavaScript (ES 모듈)**: 빌드 도구 없이 브라우저에서 바로 실행
- **Three.js 0.187.0**: importmap으로 버전을 고정해 불러옴. `PointerLockControls`(시점), `SimplexNoise`(지형)
- **InstancedMesh**: 청크마다, 블록 종류마다 하나씩 만들고 겉으로 드러난 블록만 그려 수만 개의 블록을 60fps로 표시
- **localStorage**: 플레이어가 바꾼 블록만 `voxelWorld:changedBlocks:v1` 키에 저장. 깨진 데이터는 항목별로 검사해 버림

## 파일 구조

```
voxel-world/
├─ index.html            # 화면 뼈대, importmap
├─ style.css             # 시작 화면·조준점·인벤토리·체력바·게임 오버 화면
├─ main.js               # 게임 루프, 좀비, 체력·게임 오버
├─ src/
│   ├─ config.js         # 설정값 (CONFIG)
│   ├─ state.js          # 게임 상태 (state)
│   ├─ scene.js          # 무대·카메라·렌더러·빛
│   ├─ terrain.js        # 땅 높이·블록 종류 계산
│   ├─ block-materials.js# 블록 텍스처·재질
│   ├─ ui.js             # 인벤토리, 체력바, 게임 오버 화면
│   ├─ storage.js        # 저장·불러오기
│   ├─ effects.js        # 파괴 파편
│   ├─ world.js          # 블록 지도, 청크, 블록 찾기·바꾸기
│   ├─ physics.js        # 중력·충돌 (플레이어·좀비 공용)
│   └─ player.js         # 입력, 이동, 클릭으로 블록 조작
├─ assets/textures/      # 16×16 블록 그림 (직접 제작)
├─ docs/credits.md       # 자료 출처·라이선스
├─ design.md             # 설계서 (데이터 구조, 함수, 설계 변경 기록)
├─ game-project-guide.md # 단계별 개발 계획과 완료 기준 (Part 1~10)
└─ coding-conventions.md # 이름·주석·코드 품질 규칙
```

파일은 `config·state → scene·terrain·block-materials·ui·storage·effects → world → physics → player → main` 한 방향으로만 불러와 순환 참조가 생기지 않게 했습니다.

## 개발 과정

`game-project-guide.md`의 Part 1~10을 한 단계씩 진행했습니다. 각 단계는 완료 기준을 브라우저에서 시험한 뒤 커밋했고, 설계를 바꿀 때는 `design.md` 11장에 이유를 남겼습니다. 커밋 기록에서 단계별 변화를 볼 수 있습니다.

AI 코딩 도구 Claude Code와 함께 개발했습니다. 커밋 메시지의 `Co-Authored-By` 줄이 그 표시입니다.

## 출처

- 블록 그림(`assets/textures/`)은 모두 직접 제작했습니다 (CC0 1.0). 자세한 내용은 [docs/credits.md](docs/credits.md)를 보세요.
- [Three.js](https://threejs.org/) — MIT License
