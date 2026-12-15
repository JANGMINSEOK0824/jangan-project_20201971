/**
 * main.js
 * 역할: 게임의 시작점. 매 프레임 입력 → 갱신 → 그리기를 반복하는 게임 루프를 담당한다.
 * 사용처: index.html 에서 <script type="module" src="main.js"> 로 불러온다.
 * 의존: src/config.js, src/scene.js, src/effects.js, src/world.js, src/player.js
 *
 * NOTE: 파일은 config·state → scene·terrain·block-materials·ui·storage·effects → world → physics → player → main 순서로만 불러온다.
 *       거꾸로 불러오면 두 파일이 서로를 부르며 꼬인다 (순환 import).
 * NOTE: 구역 번호는 design.md 4장을 따른다. 어느 구역이 어느 파일에 있는지도 거기 적혀 있다.
 */

import { CONFIG } from './src/config.js';
import { renderer, scene, camera } from './src/scene.js';
import { updateParticles } from './src/effects.js'; // [NEW]
import { updateChunks } from './src/world.js';
import { handleInput, player, updatePlayer } from './src/player.js'; // player 추가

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
  updateParticles(dt); // [NEW] 파편을 움직이고, 수명이 다한 것은 정리한다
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

// 화면을 새로 그릴 때마다 animate를 불러 달라고 부탁한다
renderer.setAnimationLoop(animate);
