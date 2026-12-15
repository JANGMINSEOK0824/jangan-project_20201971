/**
 * state.js
 * 역할: 게임이 진행되면서 바뀌는 값(state)을 모아 둔다.
 * 사용처: src/ui.js, src/effects.js, src/player.js, main.js 에서 import 한다.
 * 의존: 없음
 */

// ===== 2. 상태 =====
// 게임이 진행되면서 바뀌는 값을 한곳에 모은 "게임 기록장"
export const state = {
  isPlaying: false, // 마우스가 화면에 잠겨 있는 동안만 true
  selectedBlockType: 'grass', // 우클릭으로 놓을 블록 종류. 숫자키로 바꾼다
};
