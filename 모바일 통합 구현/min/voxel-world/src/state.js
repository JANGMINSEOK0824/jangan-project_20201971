/**
 * state.js
 * 역할: 게임이 진행되면서 바뀌는 값(state)을 모아 둔다.
 * 사용처: src/ui.js, src/effects.js, src/player.js, main.js 에서 import 한다.
 * 의존: src/config.js
 */

import { CONFIG } from './config.js'; // [NEW] 처음 체력을 정하는 데 쓴다

// ===== 2. 상태 =====
// 게임이 진행되면서 바뀌는 값을 한곳에 모은 "게임 기록장"
export const state = {
  isPlaying: false, // 마우스가 화면에 잠겨 있는 동안만 true
  selectedBlockType: 'grass', // 우클릭으로 놓을 블록 종류. 숫자키로 바꾼다
  health: CONFIG.PLAYER_MAX_HEALTH, // [NEW] 지금 체력. 0이 되면 게임 오버
  lastHitTimeSec: -Infinity, // [NEW] 마지막으로 피해를 입은 시각(초). 처음엔 아주 먼 과거로 두어 바로 맞을 수 있게 한다
  isGameOver: false,         // [NEW] 체력이 0이 되어 게임 오버 화면을 보여 주는 중인가
};
