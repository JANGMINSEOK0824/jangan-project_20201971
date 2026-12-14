/**
 * physics.js
 * 역할: 움직이는 것(플레이어, 좀비)에 중력을 주고, 블록에 부딪히면 멈추게 한다.
 * 사용처: src/player.js 에서 import 한다. (Part 9에서 좀비도 함께 쓴다)
 * 의존: src/config.js, src/world.js
 *
 * NOTE: 여기서 player.js를 import 하면 안 된다 (순환 import).
 *       누구를 움직일지는 항상 매개변수 entity로 받는다. 그래야 좀비도 그대로 쓸 수 있다.
 */
// [NEW] 파일 전체가 Part 4에서 새로 생겼다

import { CONFIG } from './config.js';
import { isSolidBlock } from './world.js';

// ===== 6. 플레이어 (중력·충돌, 공용) =====
const HALF_BLOCK = 0.5; // 블록 한 변(1)의 절반

// 부딪혔을 때 블록과 몸 사이에 남기는 아주 작은 틈 (블록).
// 컴퓨터의 소수 계산은 아주 조금씩 어긋난다. 틈 없이 딱 붙이면 서 있기만 해도 겹쳤다고 판단해 끼일 수 있다
const COLLISION_GAP = 0.001;

/**
 * 중력을 더하고, 블록에 막히면서 dt초만큼 움직인다.
 *
 * @param {object} entity - design.md 5-4 모양 (position, velocity, width, height, isOnGround)
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
export function moveWithCollision(entity, dt) {
  // 중력은 위치가 아니라 속도를 바꾼다. 그래서 오래 떨어질수록 점점 빨라진다
  entity.velocity.y -= CONFIG.GRAVITY * dt;
  // 일단 공중에 있다고 보고, 아래로 움직이다 막히면 다시 true로 바꾼다
  entity.isOnGround = false;

  // 한 번에 멀리 움직이면 블록을 건너뛸 수 있다. 짧게 나눠 매번 부딪혔는지 검사한다
  const stepCount = getStepCount(entity.velocity, dt);
  const stepSec = dt / stepCount;
  for (let i = 0; i < stepCount; i++) {
    // NOTE: 세 방향을 한꺼번에 움직이면 어느 쪽에서 막혔는지 알 수 없어 벽에 끼인다.
    //       하나씩 움직이면 벽에 비스듬히 걸어도 막히지 않은 방향으로는 미끄러져 간다
    moveAlongAxis(entity, 'x', stepSec);
    moveAlongAxis(entity, 'y', stepSec);
    moveAlongAxis(entity, 'z', stepSec);
  }
}

/**
 * 한 번에 MAX_STEP_DISTANCE보다 멀리 가지 않으려면 몇 번에 나눠야 하는지 계산한다.
 *
 * @returns {number} 나눌 횟수 (1 이상)
 */
function getStepCount(velocity, dt) {
  // 세 방향 중 가장 빠른 쪽을 기준으로 나누면 나머지 방향도 안전하다
  const fastestSpeed = Math.max(
    Math.abs(velocity.x),
    Math.abs(velocity.y),
    Math.abs(velocity.z)
  );
  const stepCount = Math.ceil((fastestSpeed * dt) / CONFIG.MAX_STEP_DISTANCE);
  // 멈춰 있으면 0이 나온다. 0으로 나누는 일이 없도록 최소 1로 맞춘다
  return Math.max(stepCount, 1);
}

/**
 * 한 방향으로만 움직이고, 블록과 겹치면 블록 바로 앞으로 되돌린다.
 *
 * @param {object} entity - 움직일 대상
 * @param {'x'|'y'|'z'} axis - 움직일 방향
 * @param {number} stepSec - 움직일 시간(초)
 */
function moveAlongAxis(entity, axis, stepSec) {
  // position[axis]는 axis가 'x'면 position.x와 같다. 덕분에 세 방향이 같은 코드를 쓴다
  const speed = entity.velocity[axis];
  entity.position[axis] += speed * stepSec;

  const hitBlock = findOverlappingBlock(entity);
  if (!hitBlock) return;

  // 움직인 쪽의 부호: 오른쪽·위·뒤는 1, 왼쪽·아래·앞은 -1
  const direction = Math.sign(speed);
  // 블록에서 내 쪽을 향한 면의 위치. 여기에 몸의 앞부분을 맞춰 세운다
  const blockFace = hitBlock[axis] - direction * (HALF_BLOCK + COLLISION_GAP);
  entity.position[axis] = blockFace - getFrontOffset(entity, axis, direction);

  // 아래로 가다 막혔다면 바닥에 선 것이다. 위로 가다 막힌 것은 머리를 부딪힌 것이라 제외한다
  if (axis === 'y' && direction < 0) entity.isOnGround = true;
  // 속도를 비우지 않으면 서 있는 동안에도 중력이 계속 쌓여, 절벽에서 나가는 순간 총알처럼 떨어진다
  entity.velocity[axis] = 0;
}

/**
 * position에서 움직이는 쪽 몸 끝까지의 거리를 부호와 함께 돌려준다.
 *
 * @returns {number} 오른쪽·위·뒤로 움직이면 양수, 왼쪽·앞이면 음수, 아래면 0
 */
function getFrontOffset(entity, axis, direction) {
  // position은 발바닥 위치다. 그래서 위로 갈 때는 키만큼 위가 머리이고, 아래로 갈 때는 바로 그 자리가 발이다
  if (axis === 'y') return direction > 0 ? entity.height : 0;
  return (direction * entity.width) / 2;
}

/**
 * entity의 몸과 겹치는 블록을 하나 찾는다.
 *
 * @param {object} entity - 검사할 대상
 * @returns {{x:number, y:number, z:number} | null} 겹친 블록의 좌표. 없으면 null
 *
 * PERF: 월드 전체가 아니라 몸이 걸쳐 있는 몇 칸만 확인하므로 매 프레임 여러 번 불러도 빠르다.
 */
export function findOverlappingBlock(entity) {
  const { position, width, height } = entity;
  const halfWidth = width / 2;
  // 블록은 정수 좌표에서 양쪽으로 0.5씩 차지한다. 그래서 반올림하면 그 위치가 속한 블록 번호가 된다
  const maxX = Math.round(position.x + halfWidth);
  const maxY = Math.round(position.y + height);
  const maxZ = Math.round(position.z + halfWidth);

  for (let x = Math.round(position.x - halfWidth); x <= maxX; x++) {
    for (let y = Math.round(position.y); y <= maxY; y++) {
      for (let z = Math.round(position.z - halfWidth); z <= maxZ; z++) {
        if (isSolidBlock(x, y, z)) return { x, y, z };
      }
    }
  }
  return null;
}
