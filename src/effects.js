/**
 * effects.js
 * 역할: 블록을 부술 때 튀는 파편을 만들고, 움직이고, 시간이 지나면 정리한다.
 * 사용처: src/player.js(파편 만들기), main.js(매 프레임 움직이기) 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js, src/state.js, src/scene.js
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { scene } from './scene.js';

// ===== 10. 효과 =====
// [NEW] 지금 날아가고 있는 파편 묶음 목록. 블록 하나를 부술 때마다 한 묶음이 생긴다
const particleBursts = [];

// [NEW] 모든 파편이 같이 쓰는 작은 상자 모양. 한 번만 만들고 비우지 않는다 (블록 재질과 같은 이유)
const particleGeometry = new THREE.BoxGeometry(
  CONFIG.PARTICLE_SIZE, CONFIG.PARTICLE_SIZE, CONFIG.PARTICLE_SIZE
);

/**
 * [NEW] (x, y, z) 자리에서 부순 블록과 같은 색의 파편을 사방으로 튀긴다.
 *
 * @param {number} x - 부순 블록의 좌표
 * @param {number} y
 * @param {number} z
 * @param {string} type - 부순 블록의 종류. 이 종류의 기본색으로 파편을 칠한다
 */
export function spawnBreakParticles(x, y, z, type) {
  // 한 번 부술 때 나온 파편들은 색이 같으므로 재질 하나를 같이 쓴다
  const material = new THREE.MeshLambertMaterial({ color: CONFIG.BLOCK_TYPES[type].color });
  const burst = { pieces: [], material, ageSec: 0 };

  for (let i = 0; i < CONFIG.PARTICLE_COUNT; i++) {
    const mesh = new THREE.Mesh(particleGeometry, material);
    // 블록 안 아무 곳에서나 시작한다. Math.random() - 0.5 는 -0.5 ~ 0.5 사이의 수
    mesh.position.set(x + Math.random() - 0.5, y + Math.random() - 0.5, z + Math.random() - 0.5);
    scene.add(mesh);
    burst.pieces.push({ mesh, velocity: createParticleVelocity() });
  }
  particleBursts.push(burst);
}

/** [NEW] 파편 하나가 처음 튀어 나가는 속도. 옆으로는 아무 방향이나, 위로는 조금 더 세게 튄다. */
function createParticleVelocity() {
  const speed = CONFIG.PARTICLE_SPEED;
  return new THREE.Vector3(
    (Math.random() - 0.5) * speed,
    Math.random() * speed, // 위쪽으로만 튀게 해서 땅속으로 바로 사라지지 않게 한다
    (Math.random() - 0.5) * speed
  );
}

/**
 * [NEW] 모든 파편을 dt초만큼 움직이고, 수명이 다한 묶음은 정리한다.
 *
 * @param {number} dt - 지난 프레임부터 흐른 시간(초)
 */
export function updateParticles(dt) {
  // ESC로 멈춘 동안에는 플레이어처럼 파편도 멈춘다
  if (!state.isPlaying) return;

  // NOTE: 목록에서 빼면서 돌 때는 뒤에서부터 돈다. 앞에서부터 돌면 빼는 순간 다음 것을 건너뛴다
  for (let i = particleBursts.length - 1; i >= 0; i--) {
    const burst = particleBursts[i];
    burst.ageSec += dt;
    if (burst.ageSec >= CONFIG.PARTICLE_LIFETIME_SEC) {
      disposeParticleBurst(burst);
      particleBursts.splice(i, 1); // i번째 하나를 목록에서 뺀다
    } else {
      moveParticleBurst(burst, dt);
    }
  }
}

/** [NEW] 묶음 안의 파편들에 중력을 주어 움직이고, 수명이 다해 갈수록 작게 만든다. */
function moveParticleBurst(burst, dt) {
  // 1에서 시작해 0으로 줄어드는 값. 갑자기 툭 사라지지 않고 점점 작아지다 사라지게 한다
  const remainingRatio = 1 - burst.ageSec / CONFIG.PARTICLE_LIFETIME_SEC;
  for (const { mesh, velocity } of burst.pieces) {
    velocity.y -= CONFIG.GRAVITY * dt; // 플레이어와 같은 중력
    mesh.position.addScaledVector(velocity, dt);
    mesh.scale.setScalar(remainingRatio);
  }
}

/** [NEW] 묶음의 파편을 무대에서 빼고 재질 메모리를 비운다. */
function disposeParticleBurst(burst) {
  for (const { mesh } of burst.pieces) scene.remove(mesh);
  // 이 묶음만 쓰던 재질이라 여기서 비운다. 모양(particleGeometry)은 모든 파편이 같이 쓰므로 비우지 않는다
  burst.material.dispose();
}
