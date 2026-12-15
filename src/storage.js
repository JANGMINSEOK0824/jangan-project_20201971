/**
 * storage.js
 * 역할: 플레이어가 바꾼 블록(changedBlocks)을 브라우저 저장소(localStorage)에 쓰고 읽는다.
 * 사용처: src/world.js, src/player.js 에서 import 한다.
 * 의존: src/config.js
 *
 * NOTE: 저장 모양(design.md 5-3)을 바꾸면 이미 저장된 기록을 읽지 못한다.
 *       바꿔야 하면 CONFIG.SAVE_KEY의 v1을 v2로 올리고 사용자에게 먼저 알린다.
 */

import { CONFIG } from './config.js';

// ===== 9. 저장 =====
// [NEW] 블록 좌표 키 모양: 정수 세 개를 쉼표로 이은 것. 예: "10,5,-3"
// 정규식(RegExp)은 글자 모양을 검사하는 틀이다. -? 는 "빼기 기호가 있어도 되고 없어도 됨", \d+ 는 "숫자 한 개 이상"
const BLOCK_KEY_PATTERN = /^-?\d+,-?\d+,-?\d+$/;

/**
 * [NEW] 바꾼 블록 기록을 저장한다.
 *
 * @param {Map<string, string|null>} changedBlocks - "x,y,z" → 블록 종류 또는 null(부숨)
 *
 * PERF: 블록을 바꿀 때마다 기록 전체를 글자로 바꿔 저장한다. 바꾼 블록이 수천 개일 때까지는 1ms 안팎이다.
 */
export function saveChangedBlocks(changedBlocks) {
  // Map은 그대로 글자로 바꿀 수 없어서 보통 객체 { 키: 값 }로 옮긴다
  const saveData = {
    version: CONFIG.SAVE_VERSION,
    blocks: Object.fromEntries(changedBlocks),
  };
  // 저장소가 꽉 찼거나(QuotaExceededError) 브라우저가 저장을 막아 두면 오류가 난다.
  // 저장을 못 해도 게임은 계속할 수 있으므로 멈추지 않고 경고만 남긴다
  try {
    localStorage.setItem(CONFIG.SAVE_KEY, JSON.stringify(saveData));
  } catch (error) {
    console.warn('블록 기록을 저장하지 못했습니다:', error);
  }
}

/**
 * [NEW] 저장된 블록 기록을 읽어 온다. 기록이 없거나 깨져 있으면 빈 기록을 돌려준다.
 *
 * @returns {Map<string, string|null>} "x,y,z" → 블록 종류 또는 null(부숨)
 */
export function loadChangedBlocks() {
  try {
    const savedText = localStorage.getItem(CONFIG.SAVE_KEY);
    // 처음 하는 게임이면 저장된 것이 없다 (null)
    if (savedText === null) return new Map();
    return parseSaveData(JSON.parse(savedText));
  } catch (error) {
    // JSON.parse는 글자가 중간에 잘렸거나 손으로 고쳐 깨졌으면 오류를 낸다
    console.warn('저장된 블록 기록이 깨져 있어 처음 지형으로 시작합니다:', error);
    return new Map();
  }
}

/** [NEW] 저장된 블록 기록을 지운다. R키로 초기화할 때 쓴다. */
export function clearSavedBlocks() {
  try {
    localStorage.removeItem(CONFIG.SAVE_KEY);
  } catch (error) {
    console.warn('저장된 블록 기록을 지우지 못했습니다:', error);
  }
}

/**
 * [NEW] 읽어 온 저장 데이터를 검사해, 올바른 항목만 Map에 담는다.
 *
 * 저장소는 누구나 F12로 고칠 수 있다. 믿지 않고 하나씩 검사해야,
 * 이상한 값이 섞여도 그 항목만 버리고 나머지는 살릴 수 있다.
 */
function parseSaveData(saveData) {
  const isValidShape = saveData !== null && typeof saveData === 'object'
    && saveData.version === CONFIG.SAVE_VERSION
    && saveData.blocks !== null && typeof saveData.blocks === 'object';
  if (!isValidShape) {
    console.warn('저장된 블록 기록의 모양이 달라 처음 지형으로 시작합니다:', saveData);
    return new Map();
  }

  const changedBlocks = new Map();
  let skippedCount = 0; // 버린 항목 수. 마지막에 한 번만 알려 콘솔이 넘치지 않게 한다
  for (const [blockKey, type] of Object.entries(saveData.blocks)) {
    if (isValidSavedBlock(blockKey, type)) changedBlocks.set(blockKey, type);
    else skippedCount += 1;
  }
  if (skippedCount > 0) {
    console.warn(`저장된 블록 기록 중 ${skippedCount}개가 잘못되어 버렸습니다.`);
  }
  return changedBlocks;
}

/** [NEW] 키가 "x,y,z" 모양이고, 값이 null(부숨)이거나 있는 블록 종류이면 true를 돌려준다. */
function isValidSavedBlock(blockKey, type) {
  if (!BLOCK_KEY_PATTERN.test(blockKey)) return false;
  if (type === null) return true;
  // Object.hasOwn: 그 이름이 BLOCK_TYPES에 직접 적혀 있는가. 'toString' 같은 숨은 이름은 걸러진다
  return typeof type === 'string' && Object.hasOwn(CONFIG.BLOCK_TYPES, type);
}
