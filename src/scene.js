/**
 * scene.js
 * 역할: 그림을 그릴 무대(scene), 카메라, 렌더러, 빛을 준비한다.
 * 사용처: src/effects.js, src/world.js, src/player.js, main.js 에서 import 한다.
 * 의존: Three.js (주소와 버전은 index.html 의 importmap 에 적혀 있다), src/config.js
 */

import * as THREE from 'three';
import { CONFIG } from './config.js';

// ===== 3. 화면 준비 =====
// scene: 블록과 빛을 올려놓는 무대
export const scene = new THREE.Scene();
// 따로 하늘을 만들지 않고 무대의 배경색으로 하늘을 표현한다
scene.background = new THREE.Color(CONFIG.SKY_COLOR);

// camera: 플레이어의 눈. 두 번째 값은 화면의 가로/세로 비율이며, 틀리면 그림이 찌그러진다
export const camera = new THREE.PerspectiveCamera(
  CONFIG.CAMERA_FOV_DEG,
  window.innerWidth / window.innerHeight
);

// renderer: 무대를 사진 찍듯 화면에 그려 주는 사진사. antialias는 계단 현상을 줄인다
export const renderer = new THREE.WebGLRenderer({ antialias: true });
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
