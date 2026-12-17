/**
 * ui.js
 * 역할: 게임 화면 위에 겹쳐 보이는 UI(인벤토리, 체력바, 게임 오버 화면)를 만들고 갱신한다.
 * 사용처: src/player.js, main.js 에서 import 한다.
 * 의존: src/config.js, src/state.js (index.html 에 id가 inventory-bar, health-bar, health-bar-fill, game-over-screen 인 요소가 있어야 한다)
 */

import { CONFIG } from './config.js';
import { state } from './state.js';

// ===== 8. 화면 UI =====
// NOTE: 따옴표 안의 이름은 index.html의 id와 철자가 같아야 한다. 다르면 null이 되어 오류가 난다
const inventoryBar = document.getElementById('inventory-bar');
const healthBar = document.getElementById('health-bar'); // [NEW] 체력바 바깥 틀
const healthBarFill = document.getElementById('health-bar-fill'); // [NEW] 체력만큼 채워지는 빨간 막대
// [NEW] main.js가 클릭하면 다시 시작하도록 연결하므로 내보낸다
export const gameOverScreen = document.getElementById('game-over-screen');

// 블록 종류 → 그 종류를 보여 주는 칸. 예: 'wood' → 두 번째 칸
const slotByType = new Map();

createInventorySlots();
updateInventoryBar(); // 시작할 때 고른 종류(잔디)에도 테두리가 보이게 한다

/** CONFIG.INVENTORY_BLOCK_TYPES 순서대로 인벤토리 칸을 만들어 화면에 넣는다. */
function createInventorySlots() {
  CONFIG.INVENTORY_BLOCK_TYPES.forEach((blockType, index) => {
    const slot = createInventorySlot(blockType, index + 1); // 사람은 1번부터 세므로 1을 더한다
    slotByType.set(blockType, slot);
    inventoryBar.appendChild(slot);
  });
}

/**
 * 인벤토리 칸 하나를 만든다.
 *
 * @param {string} blockType - 칸에 보여 줄 블록 종류
 * @param {number} slotNumber - 칸에 적을 숫자키 번호
 * @returns {HTMLDivElement} 아직 화면에 넣지 않은 칸
 */
function createInventorySlot(blockType, slotNumber) {
  const { color, textures } = CONFIG.BLOCK_TYPES[blockType];
  const slot = document.createElement('div');
  slot.className = 'inventory-slot';
  slot.textContent = slotNumber;
  // 기본색을 그림 뒤에 깔아 둔다. 그림을 못 불러오면 이 색이 그대로 보인다
  slot.style.backgroundColor = getCssColor(color);
  // 윗면보다 옆면이 블록의 특징을 잘 보여 준다 (잔디는 초록과 흙이 함께 보임)
  slot.style.backgroundImage = `url("${textures.side}")`;
  return slot;
}

/**
 * 숫자로 된 색을 CSS가 알아듣는 글자로 바꾼다. 예: 0x5fa83f → "#5fa83f"
 */
function getCssColor(color) {
  // 16은 16진수라는 뜻이다. 앞자리가 0이면 사라지므로 여섯 자리가 되게 0을 채운다
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** state.selectedBlockType에 해당하는 칸에만 고른 표시(is-selected)를 붙인다. */
export function updateInventoryBar() {
  for (const [blockType, slot] of slotByType) {
    // toggle의 두 번째 값이 true면 클래스를 붙이고, false면 뗀다
    slot.classList.toggle('is-selected', blockType === state.selectedBlockType);
  }
}

/** 인벤토리와 체력바를 보여 주거나 숨긴다. 둘 다 게임 중에만 보인다. */
export function setInventoryVisible(isVisible) {
  inventoryBar.classList.toggle('is-hidden', !isVisible);
  healthBar.classList.toggle('is-hidden', !isVisible); // [NEW]
}

/** [NEW] state.health에 맞춰 빨간 막대의 길이를 바꾼다. */
export function updateHealthBar() {
  // 체력을 최대 체력에 대한 백분율로 바꾼다. 예: 70 / 100 → 70%
  const healthPercent = (state.health / CONFIG.PLAYER_MAX_HEALTH) * 100;
  // 0 ~ 100% 사이로 자른다. 체력이 0보다 작아지거나 최대보다 커져도 막대가 틀을 벗어나지 않는다
  const clampedPercent = Math.min(Math.max(healthPercent, 0), 100);
  healthBarFill.style.width = `${clampedPercent}%`;
}

/** [NEW] 게임 오버 화면을 보여 주거나 숨긴다. */
export function setGameOverVisible(isVisible) {
  gameOverScreen.classList.toggle('is-hidden', !isVisible);
}
