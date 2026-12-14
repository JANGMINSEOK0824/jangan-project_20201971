/* =========================================================
   오늘 날씨 한눈에 - 동작 스크립트
   ---------------------------------------------------------
   [파일 구성 순서]
   1. 설정값 (APP_CONFIG)          : 주소·시간 등 바꾸기 쉬운 값
   2. 날씨 코드 표 (WEATHER_CODE_TABLE) : 숫자 코드 → 쉬운 말/아이콘
   3. 앱 상태 (appState)           : 지금 선택된 장소 등
   4. 화면 요소 모음 (pageElements)
   5. 공통 도우미 함수
   6. 외부 데이터 요청 함수 (날씨 / 장소 검색 / 좌표 → 지역명)
   7. 화면 그리기 함수 (현재 날씨 / 예보 / 검색 / 지도 / 안내)
   8. 사용자 동작 처리 함수 (내 위치 / 검색 / 지도 클릭)
   9. 시작 함수
   ---------------------------------------------------------
   [확장 방법 예시]
   - 표시할 날씨 항목 추가 → APP_CONFIG.CURRENT_WEATHER_FIELDS 와 buildWeatherDetailItems() 수정
   - 예보 간격 변경       → APP_CONFIG.FORECAST_HOUR_STEP 값 변경
   - 다른 날씨 API 사용    → fetchWeatherByCoordinates() 한 곳만 교체
   ========================================================= */

'use strict'; // 실수(선언 안 한 변수 사용 등)를 오류로 알려주는 엄격 모드를 켭니다


/* ---------- 1. 설정값 ---------- */
const APP_CONFIG = {                                                    // 앱 전체에서 쓰는 설정을 한곳에 모읍니다
  WEATHER_API_URL: 'https://api.open-meteo.com/v1/forecast',           // 날씨 데이터 주소 (Open-Meteo, 키 필요 없음)
  PLACE_SEARCH_API_URL: 'https://geocoding-api.open-meteo.com/v1/search', // 장소 이름 검색 주소 (Open-Meteo)
  OSM_PLACE_SEARCH_API_URL: 'https://nominatim.openstreetmap.org/search', // 장소 이름 검색 주소 (OpenStreetMap, 한글 지원)
  REVERSE_PLACE_API_URL: 'https://nominatim.openstreetmap.org/reverse', // 좌표 → 지역명 변환 주소
  MAP_TILE_URL: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', // 지도 그림(타일) 주소 (Esri: API 키 없이 사용 가능, 순서가 z/y/x 인 점 주의)
  MAP_ATTRIBUTION: 'Tiles © Esri',                                      // 지도 출처 표시 문구 (사용 조건상 꼭 표시해야 함)
  DEFAULT_MAP_CENTER: [36.5, 127.8],                                    // 처음 지도 중심 (대한민국 가운데쯤)
  DEFAULT_MAP_ZOOM: 7,                                                  // 처음 지도 확대 정도
  SELECTED_MAP_ZOOM: 11,                                                // 장소를 고른 뒤 지도 확대 정도
  LANGUAGE: 'ko',                                                       // 검색 결과·지역명 언어
  REQUEST_TIMEOUT_MS: 10000,                                            // 요청을 기다리는 최대 시간 (10초)
  LOCATION_TIMEOUT_MS: 10000,                                           // 위치 확인을 기다리는 최대 시간 (10초)
  SEARCH_DELAY_MS: 700,                                                 // 입력이 멈춘 뒤 자동 검색까지 기다리는 시간 (무료 검색 서버 부담을 줄이기 위해 여유 있게)
  SEARCH_MIN_LENGTH: 2,                                                 // 자동 검색을 시작할 최소 글자 수
  SEARCH_RESULT_COUNT: 10,                                              // 검색 결과 최대 개수
  FORECAST_HOUR_STEP: 3,                                                // 예보를 몇 시간 간격으로 보여줄지 (1로 바꾸면 매시간)
  CURRENT_WEATHER_FIELDS: [                                             // 현재 날씨로 요청할 항목 목록
    'temperature_2m',                                                   // 기온
    'apparent_temperature',                                             // 체감 기온
    'relative_humidity_2m',                                             // 습도
    'precipitation',                                                    // 강수량
    'weather_code',                                                     // 날씨 상태 코드
    'wind_speed_10m',                                                   // 바람 속도
  ],
  HOURLY_WEATHER_FIELDS: [                                              // 시간대별 예보로 요청할 항목 목록
    'temperature_2m',                                                   // 기온
    'precipitation_probability',                                        // 비 올 확률
    'precipitation',                                                    // 강수량
    'weather_code',                                                     // 날씨 상태 코드
  ],
};                                                                      // 설정 끝


/* ---------- 2. 날씨 코드 표 (WMO 국제 기준 코드 → 쉬운 말) ---------- */
const WEATHER_CODE_TABLE = {                                            // 숫자 코드별로 이름·아이콘·쉬운 문장·비 여부를 정리합니다
  0:  { label: '맑음',          icon: '☀️', sentence: '하늘이 맑아요. 햇볕이 강할 수 있어요.',           isWet: false }, // 맑음
  1:  { label: '대체로 맑음',   icon: '🌤️', sentence: '대체로 맑고 구름이 조금 있어요.',                  isWet: false }, // 대체로 맑음
  2:  { label: '구름 조금',     icon: '⛅', sentence: '구름이 조금 끼어 있어요.',                         isWet: false }, // 구름 조금
  3:  { label: '흐림',          icon: '☁️', sentence: '하늘이 흐려요.',                                   isWet: false }, // 흐림
  45: { label: '안개',          icon: '🌫️', sentence: '안개가 있어 앞이 잘 안 보일 수 있어요. 운전 조심하세요.', isWet: false }, // 안개
  48: { label: '짙은 안개',     icon: '🌫️', sentence: '짙은 안개가 끼었어요. 이동할 때 조심하세요.',       isWet: false }, // 서리 안개
  51: { label: '약한 이슬비',   icon: '🌦️', sentence: '아주 가는 비가 조금 내려요.',                       isWet: true },  // 약한 이슬비
  53: { label: '이슬비',        icon: '🌦️', sentence: '가는 비가 내려요. 작은 우산이 있으면 좋아요.',      isWet: true },  // 보통 이슬비
  55: { label: '강한 이슬비',   icon: '🌧️', sentence: '가는 비가 꽤 내려요. 우산을 챙기세요.',             isWet: true },  // 강한 이슬비
  56: { label: '어는 이슬비',   icon: '🌧️', sentence: '차가운 비가 내려 길이 미끄러울 수 있어요.',         isWet: true },  // 약한 어는 이슬비
  57: { label: '강한 어는 이슬비', icon: '🌧️', sentence: '차가운 비로 길이 얼 수 있어요. 미끄럼 조심!',   isWet: true },  // 강한 어는 이슬비
  61: { label: '약한 비',       icon: '🌦️', sentence: '비가 조금 내려요. 우산을 챙기세요.',                isWet: true },  // 약한 비
  63: { label: '비',            icon: '🌧️', sentence: '비가 내려요. 우산이 꼭 필요해요.',                  isWet: true },  // 보통 비
  65: { label: '강한 비',       icon: '🌧️', sentence: '비가 많이 내려요. 외출 시 각별히 조심하세요.',      isWet: true },  // 강한 비
  66: { label: '어는 비',       icon: '🌧️', sentence: '차가운 비가 내려 길이 미끄러울 수 있어요.',         isWet: true },  // 약한 어는 비
  67: { label: '강한 어는 비',  icon: '🌧️', sentence: '차가운 비가 많이 와요. 길이 얼 수 있어요.',         isWet: true },  // 강한 어는 비
  71: { label: '약한 눈',       icon: '🌨️', sentence: '눈이 조금 내려요.',                                isWet: true },  // 약한 눈
  73: { label: '눈',            icon: '🌨️', sentence: '눈이 내려요. 따뜻하게 입으세요.',                   isWet: true },  // 보통 눈
  75: { label: '많은 눈',       icon: '❄️', sentence: '눈이 많이 내려요. 이동할 때 조심하세요.',           isWet: true },  // 강한 눈
  77: { label: '싸락눈',        icon: '🌨️', sentence: '작은 눈알갱이가 내려요.',                           isWet: true },  // 싸락눈
  80: { label: '약한 소나기',   icon: '🌦️', sentence: '잠깐씩 비가 내릴 수 있어요.',                       isWet: true },  // 약한 소나기
  81: { label: '소나기',        icon: '🌧️', sentence: '갑자기 비가 쏟아질 수 있어요. 우산을 챙기세요.',    isWet: true },  // 보통 소나기
  82: { label: '강한 소나기',   icon: '⛈️', sentence: '세찬 소나기가 내려요. 실내에 머무는 게 좋아요.',    isWet: true },  // 강한 소나기
  85: { label: '눈 소나기',     icon: '🌨️', sentence: '잠깐씩 눈이 내릴 수 있어요.',                       isWet: true },  // 약한 눈 소나기
  86: { label: '강한 눈 소나기', icon: '❄️', sentence: '갑자기 눈이 많이 내릴 수 있어요.',                 isWet: true },  // 강한 눈 소나기
  95: { label: '뇌우',          icon: '⛈️', sentence: '천둥·번개가 쳐요. 야외 활동은 피하세요.',           isWet: true },  // 뇌우
  96: { label: '우박 동반 뇌우', icon: '⛈️', sentence: '천둥·번개와 우박이 올 수 있어요. 실내에 머무세요.', isWet: true }, // 약한 우박 뇌우
  99: { label: '강한 우박 뇌우', icon: '⛈️', sentence: '천둥·번개와 큰 우박이 올 수 있어요. 실내에 머무세요.', isWet: true }, // 강한 우박 뇌우
};                                                                      // 날씨 코드 표 끝

const UNKNOWN_WEATHER = { label: '알 수 없음', icon: '❔', sentence: '날씨 상태를 확인할 수 없어요.', isWet: false }; // 표에 없는 코드일 때 쓰는 기본값

const PLACE_SOURCE_LABELS = {                                           // 장소를 어떻게 골랐는지에 따른 꼬리표 문구
  current: '📍 현재 위치',                                              // 내 위치로 고른 경우
  search: '🔍 검색한 장소',                                             // 검색으로 고른 경우
  map: '🗺️ 지도에서 선택',                                              // 지도에서 고른 경우
};                                                                      // 꼬리표 문구 끝


/* ---------- 3. 앱 상태 (지금 화면이 기억하고 있는 값) ---------- */
const appState = {                                                      // 화면 상태를 한곳에 보관합니다
  selectedPlace: null,                                                  // 지금 선택된 장소 { name, region, latitude, longitude, source }
  weatherRequestNumber: 0,                                              // 날씨 요청 번호 (늦게 도착한 옛 응답을 무시하기 위함)
  searchRequestNumber: 0,                                               // 검색 요청 번호 (위와 같은 이유)
  searchTimerId: null,                                                  // 자동 검색 대기 타이머 번호
  lastSearchResults: [],                                                // 마지막 검색 결과 목록
  retryLastAction: null,                                                // "다시 시도" 버튼을 눌렀을 때 실행할 함수
  map: null,                                                            // 지도 객체
  mapMarker: null,                                                      // 지도 위 선택 표시(핀)
  hasShownMapTileError: false,                                          // 지도 그림 오류 안내를 이미 보여줬는지
};                                                                      // 앱 상태 끝


/* ---------- 4. 화면 요소 모음 (HTML에서 자주 쓰는 요소를 미리 찾아둡니다) ---------- */
const pageElements = {                                                  // id 로 요소를 찾아 이름을 붙여 둡니다
  myLocationButton: document.getElementById('my-location-button'),     // "내 위치 날씨" 버튼
  currentWeatherTitle: document.getElementById('current-weather-title'), // 현재 날씨 카드 제목
  currentWeatherContent: document.getElementById('current-weather-content'), // 현재 날씨 내용 상자
  lastUpdatedText: document.getElementById('last-updated-text'),       // 마지막 갱신 시각 문구
  searchForm: document.getElementById('search-form'),                  // 검색 양식
  searchInput: document.getElementById('search-input'),                // 검색어 입력칸
  searchMessage: document.getElementById('search-message'),            // 검색 안내 문구
  searchResultList: document.getElementById('search-result-list'),     // 검색 결과 목록
  mapContainer: document.getElementById('weather-map'),                // 지도 상자
  mapMessage: document.getElementById('map-message'),                  // 지도 안내 문구
  forecastPlaceText: document.getElementById('forecast-place-text'),   // 예보 대상 장소 문구
  forecastList: document.getElementById('forecast-list'),              // 예보 목록 상자
};                                                                      // 화면 요소 모음 끝


/* =========================================================
   5. 공통 도우미 함수
   ========================================================= */

/** 외부에서 받은 글자를 HTML에 안전하게 넣기 위해 특수문자를 바꿉니다 (보안) */
function escapeHtml(text) {                                             // text: 화면에 넣을 글자
  return String(text ?? '')                                             // 값이 없으면 빈 글자로 바꿉니다
    .replace(/&/g, '&amp;')                                             // & 를 안전한 글자로
    .replace(/</g, '&lt;')                                              // < 를 안전한 글자로
    .replace(/>/g, '&gt;')                                              // > 를 안전한 글자로
    .replace(/"/g, '&quot;')                                            // " 를 안전한 글자로
    .replace(/'/g, '&#39;');                                            // ' 를 안전한 글자로
}                                                                       // escapeHtml 끝

/** 날씨 코드 숫자를 쉬운 말·아이콘 정보로 바꿉니다 */
function getWeatherDescription(weatherCode) {                           // weatherCode: API가 준 날씨 코드
  return WEATHER_CODE_TABLE[weatherCode] || UNKNOWN_WEATHER;            // 표에 있으면 그 값, 없으면 기본값
}                                                                       // getWeatherDescription 끝

/** 숫자를 소수점 없이 반올림해서 "12°" 처럼 기온 글자로 만듭니다 */
function formatTemperature(value) {                                     // value: 기온 숫자
  if (typeof value !== 'number') return '-';                            // 숫자가 아니면 "-" 표시
  return `${Math.round(value)}°`;                                       // 반올림 후 ° 붙이기
}                                                                       // formatTemperature 끝

/** Date 객체를 "2026-11-16 14:05" 형태의 글자로 바꿉니다 */
function formatDateTime(date) {                                         // date: 바꿀 날짜·시간
  const twoDigits = (number) => String(number).padStart(2, '0');        // 한 자리 숫자 앞에 0 을 붙이는 작은 함수
  const datePart = `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`; // 날짜 부분
  const timePart = `${twoDigits(date.getHours())}:${twoDigits(date.getMinutes())}`; // 시간 부분
  return `${datePart} ${timePart}`;                                     // 날짜와 시간을 합칩니다
}                                                                       // formatDateTime 끝

/** API가 준 "2026-11-16T14:00" 같은 시각 글자에서 시(hour) 숫자만 꺼냅니다 */
function getHourFromTimeText(timeText) {                                // timeText: API 시각 글자
  return Number(timeText.slice(11, 13));                                // 12~13번째 글자가 시(hour) 입니다
}                                                                       // getHourFromTimeText 끝

/** 여러 지역 이름 조각을 중복 없이 " · " 로 이어 붙입니다 (예: "강남구 · 서울 · 대한민국") */
function joinRegionParts(parts) {                                       // parts: 지역 이름 배열
  const uniqueParts = [];                                               // 중복을 뺀 결과를 담을 배열
  parts.forEach((part) => {                                             // 조각을 하나씩 확인합니다
    if (part && !uniqueParts.includes(part)) uniqueParts.push(part);    // 비어 있지 않고 처음 나온 것만 담습니다
  });                                                                   // 반복 끝
  return uniqueParts.join(' · ');                                       // 점으로 이어 붙여 돌려줍니다
}                                                                       // joinRegionParts 끝

/** 정해진 시간 안에 응답이 없으면 포기하는 기능을 넣어 JSON 데이터를 가져옵니다 */
async function fetchJsonWithTimeout(url) {                              // url: 요청할 주소
  const abortController = new AbortController();                        // 요청을 중간에 취소할 수 있는 도구
  const timeoutId = setTimeout(() => abortController.abort(), APP_CONFIG.REQUEST_TIMEOUT_MS); // 시간이 지나면 취소
  try {                                                                 // 요청을 시도합니다
    const response = await fetch(url, { signal: abortController.signal }); // 실제로 서버에 요청합니다
    if (!response.ok) {                                                 // 서버가 실패 응답을 주면
      throw new Error(`SERVER_ERROR_${response.status}`);               // 서버 오류로 처리합니다
    }                                                                   // 실패 확인 끝
    return await response.json();                                       // 성공하면 JSON 으로 바꿔 돌려줍니다
  } catch (error) {                                                     // 오류가 나면
    if (error.name === 'AbortError') throw new Error('TIMEOUT');        // 시간 초과 오류로 바꿉니다
    if (!navigator.onLine) throw new Error('OFFLINE');                  // 인터넷이 끊긴 경우
    throw error;                                                        // 그 밖의 오류는 그대로 넘깁니다
  } finally {                                                           // 성공·실패와 관계없이
    clearTimeout(timeoutId);                                            // 시간 초과 타이머를 정리합니다
  }                                                                     // try 끝
}                                                                       // fetchJsonWithTimeout 끝

/** 오류 종류를 사용자가 이해하기 쉬운 문장으로 바꿉니다 */
function getFriendlyErrorMessage(error) {                               // error: 발생한 오류
  const errorCode = error && error.message ? error.message : '';        // 오류 이름(코드)을 꺼냅니다
  if (errorCode === 'OFFLINE') return '인터넷 연결이 끊어진 것 같아요. 연결을 확인한 뒤 다시 시도해 주세요.'; // 인터넷 끊김
  if (errorCode === 'TIMEOUT') return '날씨 서버의 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.';     // 시간 초과
  if (errorCode.startsWith('SERVER_ERROR')) return '날씨 서버에 일시적인 문제가 있어요. 잠시 후 다시 시도해 주세요.'; // 서버 오류
  if (errorCode === 'EMPTY_DATA') return '받은 날씨 정보가 비어 있어요. 잠시 후 다시 시도해 주세요.';       // 빈 데이터
  return '날씨 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';                                       // 그 밖의 오류
}                                                                       // getFriendlyErrorMessage 끝


/* =========================================================
   6. 외부 데이터 요청 함수
   (다른 서비스로 바꾸고 싶으면 이 부분만 고치면 됩니다)
   ========================================================= */

/** 위도·경도로 현재 날씨와 오늘 시간대별 예보를 가져옵니다 */
async function fetchWeatherByCoordinates(latitude, longitude) {         // latitude: 위도, longitude: 경도
  const queryParams = new URLSearchParams({                             // 주소 뒤에 붙일 요청 조건을 만듭니다
    latitude: String(latitude),                                         // 위도
    longitude: String(longitude),                                       // 경도
    current: APP_CONFIG.CURRENT_WEATHER_FIELDS.join(','),               // 현재 날씨 항목들
    hourly: APP_CONFIG.HOURLY_WEATHER_FIELDS.join(','),                 // 시간대별 항목들
    timezone: 'auto',                                                   // 그 장소의 현지 시간 기준으로 받기
    forecast_days: '1',                                                 // 오늘 하루치만 받기 (주간 예보 제외)
  });                                                                   // 요청 조건 끝
  const weatherData = await fetchJsonWithTimeout(`${APP_CONFIG.WEATHER_API_URL}?${queryParams}`); // 날씨를 요청합니다
  if (!weatherData || !weatherData.current) throw new Error('EMPTY_DATA'); // 현재 날씨가 없으면 빈 데이터 오류
  return weatherData;                                                   // 받은 날씨 데이터를 돌려줍니다
}                                                                       // fetchWeatherByCoordinates 끝

/** [검색 공급자 1] OpenStreetMap(Nominatim)으로 장소를 검색합니다 (한글 검색에 강함) */
async function searchPlacesWithOpenStreetMap(keyword) {                 // keyword: 검색어
  const queryParams = new URLSearchParams({                             // 요청 조건을 만듭니다
    q: keyword,                                                         // 검색어
    format: 'jsonv2',                                                   // 결과 형식
    addressdetails: '1',                                                // 주소 상세 정보도 받기
    limit: String(APP_CONFIG.SEARCH_RESULT_COUNT),                      // 최대 결과 수
    'accept-language': APP_CONFIG.LANGUAGE,                             // 한국어 이름으로 받기
  });                                                                   // 요청 조건 끝
  const results = await fetchJsonWithTimeout(`${APP_CONFIG.OSM_PLACE_SEARCH_API_URL}?${queryParams}`); // 검색을 요청합니다
  if (!Array.isArray(results)) return [];                               // 목록이 아니면 빈 결과로 처리
  return results.map((result) => {                                      // 화면에서 쓰기 쉬운 모양으로 바꿉니다
    const placeName = result.name || result.display_name.split(', ')[0]; // 장소 이름 (없으면 전체 주소의 첫 부분)
    const regionParts = result.display_name.split(', ')                 // 전체 주소를 쉼표로 나눠서
      .filter((part) => part !== placeName)                             // 장소 이름과 같은 조각은 빼고
      .slice(-3);                                                       // 큰 지역 3개(구·시·나라 등)만 남깁니다
    return {                                                            // 변환된 장소 정보
      name: placeName,                                                  // 장소 이름
      region: joinRegionParts(regionParts),                             // 같은 이름 구분용 지역 정보
      latitude: Number(result.lat),                                     // 위도 (글자 → 숫자)
      longitude: Number(result.lon),                                    // 경도 (글자 → 숫자)
      source: 'search',                                                 // 검색으로 찾은 장소라는 표시
    };                                                                  // 반환 끝
  });                                                                   // 변환 끝
}                                                                       // searchPlacesWithOpenStreetMap 끝

/** [검색 공급자 2] Open-Meteo 지명 검색으로 장소를 찾습니다 (영문 도시명에 강함) */
async function searchPlacesWithOpenMeteo(keyword) {                     // keyword: 검색어
  const queryParams = new URLSearchParams({                             // 요청 조건을 만듭니다
    name: keyword,                                                      // 검색어
    count: String(APP_CONFIG.SEARCH_RESULT_COUNT),                      // 최대 결과 수
    language: APP_CONFIG.LANGUAGE,                                      // 결과 언어 (한국어)
    format: 'json',                                                     // JSON 형식으로 받기
  });                                                                   // 요청 조건 끝
  const searchData = await fetchJsonWithTimeout(`${APP_CONFIG.PLACE_SEARCH_API_URL}?${queryParams}`); // 검색을 요청합니다
  const results = Array.isArray(searchData.results) ? searchData.results : []; // 결과가 없으면 빈 배열로
  return results.map((result) => ({                                     // 화면에서 쓰기 쉬운 모양으로 바꿉니다
    name: result.name,                                                  // 장소 이름
    region: joinRegionParts([result.admin2, result.admin1, result.country]), // 같은 이름 구분용 지역 정보
    latitude: result.latitude,                                          // 위도
    longitude: result.longitude,                                        // 경도
    source: 'search',                                                   // 검색으로 찾은 장소라는 표시
  }));                                                                  // 변환 끝
}                                                                       // searchPlacesWithOpenMeteo 끝

/** 사용할 검색 공급자 목록 (위에서부터 차례로 시도합니다. 새 검색 서비스는 여기에 추가하세요) */
const PLACE_SEARCH_PROVIDERS = [                                        // 검색 함수 목록
  searchPlacesWithOpenStreetMap,                                        // 1순위: OpenStreetMap
  searchPlacesWithOpenMeteo,                                            // 2순위: Open-Meteo (1순위가 실패하거나 결과가 없을 때)
];                                                                      // 공급자 목록 끝

/** 장소 이름으로 검색해 후보 장소 목록을 가져옵니다 (공급자를 차례로 시도) */
async function searchPlacesByName(keyword) {                            // keyword: 사용자가 입력한 검색어
  let lastError = null;                                                 // 마지막으로 난 오류를 기억합니다
  for (const searchProvider of PLACE_SEARCH_PROVIDERS) {                // 공급자를 하나씩 시도합니다
    try {                                                               // 검색을 시도합니다
      const places = await searchProvider(keyword);                     // 이 공급자로 검색
      if (places.length > 0) return places;                             // 결과가 있으면 바로 돌려줍니다
    } catch (error) {                                                   // 이 공급자가 실패하면
      lastError = error;                                                // 오류를 기억하고 다음 공급자로 넘어갑니다
    }                                                                   // try 끝
  }                                                                     // 반복 끝
  if (lastError) throw lastError;                                       // 모두 실패했으면 오류를 알립니다
  return [];                                                            // 모두 성공했지만 결과가 없으면 빈 목록
}                                                                       // searchPlacesByName 끝

/** 위도·경도로 지역 이름을 찾습니다 (실패해도 앱이 멈추지 않도록 기본 이름을 돌려줍니다) */
async function findPlaceNameByCoordinates(latitude, longitude) {        // latitude: 위도, longitude: 경도
  const fallbackPlaceName = {                                           // 이름을 못 찾았을 때 쓸 기본값
    name: '선택한 위치',                                                // 기본 이름
    region: `위도 ${latitude.toFixed(2)}, 경도 ${longitude.toFixed(2)}`, // 좌표를 대신 보여줍니다
  };                                                                    // 기본값 끝
  try {                                                                 // 이름 찾기를 시도합니다
    const queryParams = new URLSearchParams({                           // 요청 조건을 만듭니다
      format: 'jsonv2',                                                 // 결과 형식
      lat: String(latitude),                                            // 위도
      lon: String(longitude),                                           // 경도
      zoom: '12',                                                       // 시·구 정도 크기의 이름을 받기
      'accept-language': APP_CONFIG.LANGUAGE,                           // 한국어 이름으로 받기
    });                                                                 // 요청 조건 끝
    const placeData = await fetchJsonWithTimeout(`${APP_CONFIG.REVERSE_PLACE_API_URL}?${queryParams}`); // 지역명을 요청합니다
    const address = placeData && placeData.address;                     // 주소 정보만 꺼냅니다
    if (!address) return fallbackPlaceName;                             // 주소가 없으면 (바다 등) 기본값 사용
    const bigArea = address.city || address.town || address.village || address.county || address.state; // 큰 지역 (시·군 등)
    const smallArea = address.borough || address.city_district || address.suburb; // 작은 지역 (구 등)
    const placeName = joinRegionParts([bigArea, smallArea]).replace(' · ', ' ') || fallbackPlaceName.name; // "서울특별시 강남구" 형태
    return {                                                            // 찾은 이름을 돌려줍니다
      name: placeName,                                                  // 화면에 크게 보일 이름
      region: joinRegionParts([address.state, address.country]),        // 아래에 작게 보일 지역 정보
    };                                                                  // 반환 끝
  } catch (error) {                                                     // 이름 찾기에 실패하면
    console.warn('지역 이름을 찾지 못했어요:', error);                  // 개발자용 기록만 남기고
    return fallbackPlaceName;                                           // 기본 이름을 사용합니다
  }                                                                     // try 끝
}                                                                       // findPlaceNameByCoordinates 끝


/* =========================================================
   7. 화면 그리기 함수
   ========================================================= */

/** 현재 날씨 카드에 "불러오는 중" 문구를 보여줍니다 */
function showCurrentWeatherLoading(message) {                           // message: 보여줄 문구
  pageElements.currentWeatherContent.innerHTML =                        // 현재 날씨 상자 내용을 바꿉니다
    `<p class="status-message status-message--loading">${escapeHtml(message)}</p>`; // 로딩 문구
}                                                                       // showCurrentWeatherLoading 끝

/** 현재 날씨 카드 제목을 장소 종류에 맞게 바꿉니다 */
function updateCurrentWeatherTitle(placeSource) {                       // placeSource: current / search / map
  const titleText = placeSource === 'current' ? '📍 현재 위치 날씨' : '📌 선택한 장소 날씨'; // 종류별 제목
  pageElements.currentWeatherTitle.textContent = titleText;             // 제목 글자를 바꿉니다
}                                                                       // updateCurrentWeatherTitle 끝

/** 현재 날씨 아래에 보여줄 상세 항목(체감·습도·강수·바람) 목록을 만듭니다 */
function buildWeatherDetailItems(currentWeather, units) {               // currentWeather: 현재 날씨, units: 단위 정보
  return [                                                              // 항목을 추가하고 싶으면 이 배열에 한 줄만 더하면 됩니다
    { label: '체감 기온', value: formatTemperature(currentWeather.apparent_temperature) },              // 체감 기온
    { label: '습도', value: `${currentWeather.relative_humidity_2m ?? '-'}%` },                         // 습도
    { label: '강수량', value: `${currentWeather.precipitation ?? 0}${units.precipitation || 'mm'}` },   // 강수량
    { label: '바람', value: `${currentWeather.wind_speed_10m ?? '-'}${units.wind_speed_10m || 'km/h'}` }, // 바람 속도
  ];                                                                    // 목록 끝
}                                                                       // buildWeatherDetailItems 끝

/** 지금 비(눈)가 오는지 쉬운 문장으로 알려줍니다 */
function buildRainStatusText(currentWeather) {                          // currentWeather: 현재 날씨
  const weatherInfo = getWeatherDescription(currentWeather.weather_code); // 날씨 코드 정보를 가져옵니다
  const isRainingNow = weatherInfo.isWet || (currentWeather.precipitation || 0) > 0; // 코드나 강수량으로 비 여부 판단
  return isRainingNow ? '☔ 지금 비나 눈이 내리고 있어요' : '🌂 지금은 비가 오지 않아요'; // 결과 문장
}                                                                       // buildRainStatusText 끝

/** 현재 날씨 카드에 선택한 장소의 날씨를 그립니다 */
function showCurrentWeather(place, weatherData) {                       // place: 장소 정보, weatherData: 날씨 데이터
  const currentWeather = weatherData.current;                           // 현재 날씨 부분만 꺼냅니다
  const units = weatherData.current_units || {};                        // 단위 정보 (없으면 빈 객체)
  const weatherInfo = getWeatherDescription(currentWeather.weather_code); // 날씨 상태를 쉬운 말로 바꿉니다
  const detailItemsHtml = buildWeatherDetailItems(currentWeather, units) // 상세 항목 목록을
    .map((item) => `
      <li class="weather-detail-list__item">
        <span class="weather-detail-list__label">${escapeHtml(item.label)}</span>
        <span class="weather-detail-list__value">${escapeHtml(item.value)}</span>
      </li>`)                                                           // 항목마다 HTML 조각으로 바꾸고
    .join('');                                                          // 하나로 이어 붙입니다

  updateCurrentWeatherTitle(place.source);                              // 카드 제목을 장소 종류에 맞게 바꿉니다
  pageElements.currentWeatherContent.innerHTML = `
    <div class="current-weather__place">
      <span class="current-weather__place-name">${escapeHtml(place.name)}</span>
      <span class="place-badge">${escapeHtml(PLACE_SOURCE_LABELS[place.source] || '')}</span>
    </div>
    <p class="current-weather__region">${escapeHtml(place.region || '')}</p>
    <div class="current-weather__main">
      <span class="current-weather__icon" aria-hidden="true">${weatherInfo.icon}</span>
      <div>
        <div class="current-weather__temperature">${formatTemperature(currentWeather.temperature_2m)}</div>
        <p class="current-weather__condition">${escapeHtml(weatherInfo.label)}</p>
      </div>
    </div>
    <p class="current-weather__sentence">
      <span class="rain-status">${buildRainStatusText(currentWeather)}</span><br />
      ${escapeHtml(weatherInfo.sentence)}
    </p>
    <ul class="weather-detail-list">${detailItemsHtml}</ul>
  `;                                                                    // 장소명·아이콘·기온·상태·비 여부·상세 정보를 한 번에 그립니다
}                                                                       // showCurrentWeather 끝

/** [기능 5.4] 마지막 갱신 시각을 보여줍니다 */
function showLastUpdatedTime(weatherData) {                             // weatherData: 날씨 데이터
  const receivedTimeText = formatDateTime(new Date());                  // 내 기기 기준으로 데이터를 받은 시각
  const dataTimeText = weatherData.current.time                         // 날씨 서버가 알려준 관측 기준 시각을
    ? weatherData.current.time.replace('T', ' ')                        // "2026-11-16 14:00" 형태로 바꿉니다
    : '';                                                               // 없으면 빈 글자
  pageElements.lastUpdatedText.textContent = dataTimeText               // 관측 기준 시각이 있으면
    ? `🔄 마지막 갱신: ${receivedTimeText} (현지 기준 ${dataTimeText} 자료)` // 두 시각을 함께 표시
    : `🔄 마지막 갱신: ${receivedTimeText}`;                            // 없으면 받은 시각만 표시
}                                                                       // showLastUpdatedTime 끝

/** [기능 5.1] 위치 권한이 없을 때 다시 허용하는 방법과 검색 방법을 안내합니다 */
function showLocationPermissionGuide(reason) {                          // reason: denied(거부) / unsupported(미지원)
  const titleText = reason === 'unsupported'                            // 이유에 따라 제목을 고릅니다
    ? '이 브라우저는 위치 확인을 지원하지 않아요'                       // 위치 기능이 없는 브라우저
    : '현재 위치 날씨를 보려면 위치 권한이 필요해요';                   // 권한을 거부한 경우
  pageElements.currentWeatherTitle.textContent = '📍 현재 위치 날씨';   // 카드 제목을 기본으로 되돌립니다
  pageElements.currentWeatherContent.innerHTML = `
    <div class="status-box status-box--warning" role="alert">
      <p class="status-box__title">🔒 ${escapeHtml(titleText)}</p>
      <p class="status-box__text">위치 정보는 날씨를 찾는 데 한 번만 쓰이고, 저장하거나 추적하지 않아요.</p>
      ${reason === 'unsupported' ? '' : `
      <ol class="status-box__steps">
        <li>주소창 왼쪽의 <strong>자물쇠(🔒) 또는 설정 아이콘</strong>을 누르세요.</li>
        <li><strong>위치</strong> 항목을 <strong>허용</strong>으로 바꾸세요.</li>
        <li>아래 <strong>다시 시도</strong> 버튼을 누르세요.</li>
      </ol>`}
      <p class="status-box__text">또는 장소 이름을 검색하거나 지도에서 원하는 곳을 눌러 날씨를 볼 수 있어요.</p>
      <div class="status-box__actions">
        ${reason === 'unsupported' ? '' : '<button type="button" class="button button--primary" data-action="retry-location">다시 시도</button>'}
        <button type="button" class="button" data-action="go-to-search">🔍 장소 검색하기</button>
      </div>
    </div>
  `;                                                                    // 안내 상자를 그립니다
  pageElements.lastUpdatedText.textContent = '';                        // 갱신 시각은 지웁니다
}                                                                       // showLocationPermissionGuide 끝

/** [기능 5.2] 날씨를 불러오지 못했을 때 이유와 다시 시도 버튼을 보여줍니다 */
function showWeatherErrorWithRetry(message) {                           // message: 사용자에게 보여줄 오류 문장
  pageElements.currentWeatherContent.innerHTML = `
    <div class="status-box status-box--error" role="alert">
      <p class="status-box__title">⚠️ 날씨 정보를 불러오지 못했어요</p>
      <p class="status-box__text">${escapeHtml(message)}</p>
      <div class="status-box__actions">
        <button type="button" class="button button--primary" data-action="retry-weather">다시 시도</button>
        <button type="button" class="button" data-action="go-to-search">🔍 다른 장소 검색</button>
      </div>
    </div>
  `;                                                                    // 오류 상자를 그립니다
}                                                                       // showWeatherErrorWithRetry 끝

/** 예보 카드에 "불러오는 중" 문구를 보여줍니다 */
function showForecastLoading() {                                        // 매개변수 없음
  pageElements.forecastList.innerHTML =                                 // 예보 상자 내용을 바꿉니다
    '<p class="status-message status-message--loading">오늘 예보를 불러오고 있어요...</p>'; // 로딩 문구
}                                                                       // showForecastLoading 끝

/** [기능 3 예외] 예보를 보여줄 수 없을 때 빈 화면 대신 안내 문구를 보여줍니다 */
function showForecastUnavailable(message) {                             // message: 보여줄 문구
  pageElements.forecastList.innerHTML =                                 // 예보 상자 내용을 바꿉니다
    `<div class="status-box status-box--warning"><p class="status-box__text">📭 ${escapeHtml(message)}</p></div>`; // 안내 상자
}                                                                       // showForecastUnavailable 끝

/** 시간대별 예보 데이터에서 오늘 보여줄 시간들만 골라 정리합니다 */
function pickTodayHourlyForecast(weatherData) {                         // weatherData: 날씨 데이터
  const hourly = weatherData.hourly;                                    // 시간대별 데이터 부분
  if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return []; // 데이터가 없으면 빈 배열
  const todayText = (weatherData.current.time || hourly.time[0]).slice(0, 10); // 현지 기준 오늘 날짜 "2026-11-16"
  return hourly.time                                                    // 시각 목록을 하나씩 보면서
    .map((timeText, index) => ({                                        // 한 시간 단위 정보로 묶습니다
      timeText,                                                         // 시각 글자
      hour: getHourFromTimeText(timeText),                              // 시(hour) 숫자
      temperature: hourly.temperature_2m?.[index],                      // 그 시각의 기온
      rainChance: hourly.precipitation_probability?.[index],            // 그 시각의 비 올 확률
      precipitation: hourly.precipitation?.[index],                     // 그 시각의 강수량
      weatherCode: hourly.weather_code?.[index],                        // 그 시각의 날씨 코드
    }))                                                                 // 묶기 끝
    .filter((item) => item.timeText.startsWith(todayText))              // 오늘 날짜만 남깁니다
    .filter((item) => item.hour % APP_CONFIG.FORECAST_HOUR_STEP === 0); // 설정한 간격(예: 3시간)마다 하나씩 남깁니다
}                                                                       // pickTodayHourlyForecast 끝

/** [기능 3.1] 오늘 시간대별 예보를 그립니다 */
function showTodayForecast(place, weatherData) {                        // place: 장소 정보, weatherData: 날씨 데이터
  pageElements.forecastPlaceText.textContent = `${place.name}의 오늘 예보 (${APP_CONFIG.FORECAST_HOUR_STEP}시간 간격)`; // 어느 장소 예보인지 표시
  const forecastItems = pickTodayHourlyForecast(weatherData);           // 보여줄 시간대만 골라옵니다
  if (forecastItems.length === 0) {                                     // 보여줄 예보가 하나도 없으면
    showForecastUnavailable('이 장소는 지금 예보를 표시할 수 없어요. 잠시 후 다시 시도해 주세요.'); // 안내 문구 표시
    return;                                                             // 함수를 끝냅니다
  }                                                                     // 빈 예보 확인 끝
  const currentHour = getHourFromTimeText(weatherData.current.time || forecastItems[0].timeText); // 현지 기준 지금 몇 시인지
  const currentSlotHour = currentHour - (currentHour % APP_CONFIG.FORECAST_HOUR_STEP); // 지금이 포함된 예보 칸의 시각
  pageElements.forecastList.innerHTML = forecastItems                   // 예보 항목마다
    .map((item) => {                                                    // HTML 카드로 바꿉니다
      const weatherInfo = getWeatherDescription(item.weatherCode);      // 날씨 상태를 쉬운 말로
      const isNow = item.hour === currentSlotHour;                      // 지금 시간대인지
      const isPast = item.hour < currentSlotHour;                       // 이미 지난 시간대인지
      const stateClass = isNow ? 'forecast-item--now' : (isPast ? 'forecast-item--past' : ''); // 상태별 꾸밈 이름
      const timeLabel = isNow ? '지금' : `${item.hour}시`;              // 시간 표시 글자
      const rainChanceText = typeof item.rainChance === 'number' ? `☔ ${item.rainChance}%` : '☔ -'; // 비 올 확률 글자
      const precipitationText = item.precipitation > 0 ? ` · ${item.precipitation}mm` : ''; // 강수량이 있을 때만 표시
      return `
        <div class="forecast-item ${stateClass}">
          <div class="forecast-item__time">${timeLabel}</div>
          <div class="forecast-item__icon" aria-hidden="true">${weatherInfo.icon}</div>
          <div class="forecast-item__condition">${escapeHtml(weatherInfo.label)}</div>
          <div class="forecast-item__temperature">${formatTemperature(item.temperature)}</div>
          <div class="forecast-item__rain">${rainChanceText}${precipitationText}</div>
        </div>`;                                                        // 시간·아이콘·상태·기온·강수 정보를 담은 카드
    })                                                                  // 변환 끝
    .join('');                                                          // 카드들을 하나로 이어 붙입니다
}                                                                       // showTodayForecast 끝

/** 검색 카드 아래 안내 문구를 보여줍니다 (type: info / warning / error) */
function showSearchMessage(message, type) {                             // message: 문구, type: 문구 종류
  pageElements.searchMessage.textContent = message;                     // 문구를 넣습니다
  pageElements.searchMessage.className = `inline-message inline-message--${type || 'info'}`; // 종류에 맞는 색을 입힙니다
}                                                                       // showSearchMessage 끝

/** 검색 결과 목록과 안내 문구를 모두 지웁니다 */
function clearSearchResults() {                                         // 매개변수 없음
  pageElements.searchResultList.innerHTML = '';                         // 목록을 비웁니다
  appState.lastSearchResults = [];                                      // 저장된 결과도 비웁니다
  showSearchMessage('', 'info');                                        // 안내 문구도 지웁니다
}                                                                       // clearSearchResults 끝

/** [기능 2.1] 검색 결과 목록을 그립니다 (이름 + 구분용 지역 정보) */
function showSearchResults(places) {                                    // places: 검색된 장소 목록
  appState.lastSearchResults = places;                                  // 나중에 클릭했을 때 쓰려고 저장합니다
  pageElements.searchResultList.innerHTML = places                      // 장소마다
    .map((place, index) => `
      <li>
        <button type="button" class="search-result-list__button" data-result-index="${index}">
          <span class="search-result-list__name">${escapeHtml(place.name)}</span>
          <span class="search-result-list__region">${escapeHtml(place.region || '지역 정보 없음')}</span>
        </button>
      </li>`)                                                           // 누를 수 있는 버튼 항목으로 만들고
    .join('');                                                          // 하나로 이어 붙입니다
  showSearchMessage(`${places.length}개의 장소를 찾았어요. 원하는 곳을 눌러주세요.`, 'info'); // 결과 개수 안내
}                                                                       // showSearchResults 끝

/** 지도 카드 아래 안내 문구를 보여줍니다 (type: info / warning / error) */
function showMapMessage(message, type) {                                // message: 문구, type: 문구 종류
  pageElements.mapMessage.textContent = message;                        // 문구를 넣습니다
  pageElements.mapMessage.className = `inline-message inline-message--${type || 'info'}`; // 종류에 맞는 색을 입힙니다
}                                                                       // showMapMessage 끝

/** 지도를 선택한 장소로 옮기고 핀을 꽂습니다 */
function moveMapToPlace(place) {                                        // place: 장소 정보
  if (!appState.map) return;                                            // 지도가 없으면 아무것도 하지 않습니다
  const position = [place.latitude, place.longitude];                   // 지도에 쓸 좌표
  if (appState.mapMarker) {                                             // 이미 핀이 있으면
    appState.mapMarker.setLatLng(position);                             // 위치만 옮깁니다
  } else {                                                              // 핀이 없으면
    appState.mapMarker = L.marker(position).addTo(appState.map);        // 새로 만들어 지도에 올립니다
  }                                                                     // 핀 처리 끝
  appState.mapMarker.bindPopup(escapeHtml(place.name));                 // 핀을 누르면 장소 이름이 보이게 합니다
  appState.map.setView(position, Math.max(appState.map.getZoom(), APP_CONFIG.SELECTED_MAP_ZOOM)); // 지도를 그곳으로 이동
}                                                                       // moveMapToPlace 끝


/* =========================================================
   8. 사용자 동작 처리 함수
   ========================================================= */

/** [핵심] 장소 하나의 날씨를 불러와 현재 날씨·예보·지도·갱신 시각을 한 번에 갱신합니다 */
async function loadWeatherForPlace(place) {                             // place: { name, region, latitude, longitude, source }
  appState.selectedPlace = place;                                       // 선택된 장소를 기억합니다
  appState.retryLastAction = () => loadWeatherForPlace(place);          // 실패하면 "다시 시도"로 같은 장소를 다시 부릅니다
  const requestNumber = ++appState.weatherRequestNumber;                // 이번 요청 번호를 하나 올려 기록합니다
  showCurrentWeatherLoading(`${place.name}의 날씨를 불러오고 있어요...`); // 현재 날씨 로딩 표시
  showForecastLoading();                                                // 예보 로딩 표시
  pageElements.forecastPlaceText.textContent = `${place.name}의 오늘 예보`; // 예보 대상 장소 표시
  moveMapToPlace(place);                                                // 지도도 그 장소로 옮깁니다
  try {                                                                 // 날씨 요청을 시도합니다
    const weatherData = await fetchWeatherByCoordinates(place.latitude, place.longitude); // 날씨를 가져옵니다
    if (requestNumber !== appState.weatherRequestNumber) return;        // 그사이 다른 장소를 골랐다면 옛 결과는 버립니다
    showCurrentWeather(place, weatherData);                             // 현재 날씨를 그립니다
    showTodayForecast(place, weatherData);                              // 오늘 예보를 그립니다
    showLastUpdatedTime(weatherData);                                   // 갱신 시각을 표시합니다
  } catch (error) {                                                     // 실패하면
    if (requestNumber !== appState.weatherRequestNumber) return;        // 옛 요청의 실패라면 무시합니다
    console.error('날씨 요청 실패:', error);                            // 개발자용 기록
    showWeatherErrorWithRetry(getFriendlyErrorMessage(error));          // 쉬운 오류 안내와 다시 시도 버튼
    showForecastUnavailable('날씨 정보를 불러오지 못해 예보를 표시할 수 없어요.'); // 예보에도 안내 표시
  }                                                                     // try 끝
}                                                                       // loadWeatherForPlace 끝

/** [기능 1.1] 브라우저에게 현재 위치를 한 번만 물어보고 그 위치의 날씨를 불러옵니다 */
function loadWeatherForMyLocation() {                                   // 매개변수 없음
  appState.retryLastAction = loadWeatherForMyLocation;                  // 실패 시 다시 시도할 동작을 기억합니다
  if (!('geolocation' in navigator)) {                                  // 브라우저가 위치 기능을 지원하지 않으면
    showLocationPermissionGuide('unsupported');                         // 미지원 안내를 보여주고
    showForecastUnavailable('장소를 검색하거나 지도에서 선택하면 오늘 예보를 보여드려요.'); // 예보 자리에도 안내
    return;                                                             // 함수를 끝냅니다
  }                                                                     // 지원 여부 확인 끝
  const requestNumber = ++appState.weatherRequestNumber;                // 이번 요청 번호 기록
  showCurrentWeatherLoading('현재 위치를 확인하고 있어요...');          // 위치 확인 중 표시
  showForecastLoading();                                                // 예보 로딩 표시
  navigator.geolocation.getCurrentPosition(                             // 위치를 "한 번만" 요청합니다 (계속 추적하지 않음)
    async (position) => {                                               // 위치를 받으면 실행되는 함수
      if (requestNumber !== appState.weatherRequestNumber) return;      // 그사이 다른 장소를 골랐다면 무시
      const latitude = position.coords.latitude;                        // 위도
      const longitude = position.coords.longitude;                      // 경도
      showCurrentWeatherLoading('현재 위치의 지역 이름을 찾고 있어요...'); // 지역명 찾는 중 표시
      const placeName = await findPlaceNameByCoordinates(latitude, longitude); // 좌표로 지역 이름 찾기
      if (requestNumber !== appState.weatherRequestNumber) return;      // 그사이 다른 장소를 골랐다면 무시
      loadWeatherForPlace({                                             // 찾은 정보로 날씨를 불러옵니다
        name: placeName.name,                                           // 지역 이름
        region: placeName.region,                                       // 지역 정보
        latitude,                                                       // 위도
        longitude,                                                      // 경도
        source: 'current',                                              // 현재 위치라는 표시
      });                                                               // 호출 끝
    },                                                                  // 성공 함수 끝
    (positionError) => {                                                // 위치를 못 받으면 실행되는 함수
      if (requestNumber !== appState.weatherRequestNumber) return;      // 옛 요청이면 무시
      if (positionError.code === positionError.PERMISSION_DENIED) {     // 사용자가 권한을 거부했다면
        showLocationPermissionGuide('denied');                          // 권한 안내를 보여줍니다
      } else {                                                          // 위치를 못 찾았거나 시간이 초과됐다면
        showWeatherErrorWithRetry('현재 위치를 확인하지 못했어요. 잠시 후 다시 시도하거나 장소를 직접 검색해 주세요.'); // 오류 안내
      }                                                                 // 오류 종류 확인 끝
      showForecastUnavailable('장소를 검색하거나 지도에서 선택하면 오늘 예보를 보여드려요.'); // 예보 자리 안내
    },                                                                  // 실패 함수 끝
    {                                                                   // 위치 요청 옵션
      enableHighAccuracy: false,                                        // 날씨용이라 대략적인 위치면 충분합니다 (빠르고 배터리 절약)
      timeout: APP_CONFIG.LOCATION_TIMEOUT_MS,                          // 최대 대기 시간
      maximumAge: 5 * 60 * 1000,                                        // 5분 안에 확인한 위치는 다시 사용
    },                                                                  // 옵션 끝
  );                                                                    // 위치 요청 끝
}                                                                       // loadWeatherForMyLocation 끝

/** [기능 2.1] 검색어로 장소를 찾아 목록을 보여줍니다 */
async function runPlaceSearch(keyword) {                                // keyword: 검색어
  const trimmedKeyword = keyword.trim();                                // 앞뒤 공백을 지웁니다
  if (!trimmedKeyword) {                                                // 검색어가 비어 있으면
    clearSearchResults();                                               // 결과를 지우고
    showSearchMessage('검색할 장소 이름을 입력해 주세요.', 'warning');  // 입력 안내를 보여줍니다
    return;                                                             // 함수를 끝냅니다
  }                                                                     // 빈 검색어 확인 끝
  const requestNumber = ++appState.searchRequestNumber;                 // 이번 검색 요청 번호 기록
  showSearchMessage('장소를 찾고 있어요...', 'info');                   // 검색 중 표시
  try {                                                                 // 검색을 시도합니다
    const places = await searchPlacesByName(trimmedKeyword);            // 장소 검색 요청
    if (requestNumber !== appState.searchRequestNumber) return;         // 더 최근 검색이 있으면 옛 결과는 버립니다
    if (places.length === 0) {                                          // 결과가 하나도 없으면
      pageElements.searchResultList.innerHTML = '';                     // 목록을 비우고
      showSearchMessage(`'${trimmedKeyword}'에 해당하는 장소를 찾지 못했어요. 다른 검색어로 다시 입력해 주세요.`, 'warning'); // 재입력 안내
      return;                                                           // 함수를 끝냅니다
    }                                                                   // 결과 없음 확인 끝
    showSearchResults(places);                                          // 결과 목록을 그립니다
  } catch (error) {                                                     // 검색 중 오류가 나면
    if (requestNumber !== appState.searchRequestNumber) return;         // 옛 요청이면 무시
    console.error('장소 검색 실패:', error);                            // 개발자용 기록
    pageElements.searchResultList.innerHTML = '';                       // 목록을 비우고
    showSearchMessage('⚠️ 장소 검색 중 문제가 생겼어요. 인터넷 연결을 확인하고 다시 검색해 주세요.', 'error'); // [기능 5.3] 검색 오류 안내
  }                                                                     // try 끝
}                                                                       // runPlaceSearch 끝

/** 검색 양식을 제출(엔터/검색 버튼)했을 때 실행됩니다 */
function handleSearchSubmit(event) {                                    // event: 제출 이벤트
  event.preventDefault();                                               // 페이지가 새로고침되지 않게 막습니다
  clearTimeout(appState.searchTimerId);                                 // 기다리던 자동 검색은 취소합니다
  runPlaceSearch(pageElements.searchInput.value);                       // 바로 검색합니다
}                                                                       // handleSearchSubmit 끝

/** 검색칸에 글자를 입력할 때마다 실행됩니다 (입력이 멈추면 자동 검색) */
function handleSearchTyping() {                                         // 매개변수 없음
  const keyword = pageElements.searchInput.value.trim();                // 지금 입력된 글자
  clearTimeout(appState.searchTimerId);                                 // 이전 대기 타이머를 취소합니다
  if (keyword.length === 0) {                                           // 다 지웠으면
    appState.searchRequestNumber++;                                     // 진행 중인 검색 결과도 무시하도록 번호를 올리고
    clearSearchResults();                                               // 결과를 지웁니다
    return;                                                             // 함수를 끝냅니다
  }                                                                     // 빈 입력 확인 끝
  if (keyword.length < APP_CONFIG.SEARCH_MIN_LENGTH) return;            // 글자가 너무 짧으면 기다립니다
  appState.searchTimerId = setTimeout(                                  // 잠시 기다렸다가
    () => runPlaceSearch(keyword),                                      // 검색을 실행합니다
    APP_CONFIG.SEARCH_DELAY_MS,                                         // 기다릴 시간
  );                                                                    // 타이머 설정 끝
}                                                                       // handleSearchTyping 끝

/** 검색 결과 목록에서 장소를 눌렀을 때 실행됩니다 */
function handleSearchResultClick(event) {                               // event: 클릭 이벤트
  const resultButton = event.target.closest('[data-result-index]');     // 눌린 곳에서 가장 가까운 결과 버튼을 찾습니다
  if (!resultButton) return;                                            // 결과 버튼이 아니면 무시합니다
  const selectedPlace = appState.lastSearchResults[Number(resultButton.dataset.resultIndex)]; // 몇 번째 결과인지로 장소를 찾습니다
  if (!selectedPlace) return;                                           // 장소가 없으면 무시합니다
  showSearchMessage(`'${selectedPlace.name}'을(를) 선택했어요.`, 'info'); // 선택 안내
  loadWeatherForPlace(selectedPlace);                                   // 그 장소의 날씨를 불러옵니다
  if (window.matchMedia('(max-width: 959px)').matches) {                // 휴대전화·태블릿 화면이면
    pageElements.currentWeatherTitle.scrollIntoView({ behavior: 'smooth', block: 'start' }); // 날씨 카드로 화면을 올려줍니다
  }                                                                     // 화면 크기 확인 끝
}                                                                       // handleSearchResultClick 끝

/** [기능 2.2] 지도를 눌렀을 때 그 지점의 날씨를 불러옵니다 */
async function handleMapClick(mapEvent) {                               // mapEvent: 지도 클릭 정보
  const latitude = mapEvent.latlng.lat;                                 // 누른 곳의 위도
  const longitude = L.Util.wrapNum(mapEvent.latlng.lng, [-180, 180], true); // 누른 곳의 경도 (지도를 여러 바퀴 돌려도 -180~180 으로 맞춤)
  const requestNumber = ++appState.weatherRequestNumber;                // 이번 요청 번호 기록
  showMapMessage('선택한 지역의 이름을 찾고 있어요...', 'info');        // 지도 안내 문구
  showCurrentWeatherLoading('지도에서 선택한 지역을 확인하고 있어요...'); // 현재 날씨 로딩 표시
  const placeName = await findPlaceNameByCoordinates(latitude, longitude); // 좌표로 지역 이름 찾기
  if (requestNumber !== appState.weatherRequestNumber) return;          // 그사이 다른 장소를 골랐다면 무시
  showMapMessage(`'${placeName.name}'을(를) 선택했어요.`, 'info');      // 선택 결과 안내
  loadWeatherForPlace({                                                 // 그 지점의 날씨를 불러옵니다
    name: placeName.name,                                               // 지역 이름
    region: placeName.region,                                           // 지역 정보
    latitude,                                                           // 위도
    longitude,                                                          // 경도
    source: 'map',                                                      // 지도에서 고른 장소라는 표시
  });                                                                   // 호출 끝
}                                                                       // handleMapClick 끝

/** 날씨 카드 안의 버튼(다시 시도 / 검색하기)을 눌렀을 때 실행됩니다 */
function handleStatusActionClick(event) {                               // event: 클릭 이벤트
  const actionButton = event.target.closest('[data-action]');           // 눌린 버튼을 찾습니다
  if (!actionButton) return;                                            // 버튼이 아니면 무시합니다
  const actionName = actionButton.dataset.action;                       // 버튼에 적힌 동작 이름
  if (actionName === 'retry-location') loadWeatherForMyLocation();      // 위치 다시 시도
  if (actionName === 'retry-weather' && appState.retryLastAction) appState.retryLastAction(); // 마지막 동작 다시 시도
  if (actionName === 'go-to-search') {                                  // 검색하러 가기
    pageElements.searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' }); // 검색칸으로 화면 이동
    pageElements.searchInput.focus({ preventScroll: true });            // 바로 입력할 수 있게 커서를 둡니다
  }                                                                     // 검색하러 가기 끝
}                                                                       // handleStatusActionClick 끝


/* =========================================================
   9. 시작 함수
   ========================================================= */

/** 지도를 만들고 클릭·오류 이벤트를 연결합니다 */
function initializeMap() {                                              // 매개변수 없음
  if (typeof L === 'undefined') {                                       // 지도 라이브러리를 못 불러왔다면
    showMapMessage('⚠️ 지도를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 새로고침 해주세요. 장소 검색은 계속 사용할 수 있어요.', 'error'); // [기능 5.3] 지도 오류 안내
    return;                                                             // 지도 없이 계속 진행합니다
  }                                                                     // 라이브러리 확인 끝
  appState.map = L.map(pageElements.mapContainer)                       // 지도 상자에 지도를 만들고
    .setView(APP_CONFIG.DEFAULT_MAP_CENTER, APP_CONFIG.DEFAULT_MAP_ZOOM); // 처음 위치와 확대 정도를 정합니다
  const tileLayer = L.tileLayer(APP_CONFIG.MAP_TILE_URL, {              // 지도 그림(타일)을 불러올 층을 만듭니다
    maxZoom: 18,                                                        // 최대 확대 정도
    attribution: APP_CONFIG.MAP_ATTRIBUTION,                            // 출처 표시
  });                                                                   // 타일 층 설정 끝
  tileLayer.on('tileerror', () => {                                     // 지도 그림을 못 불러오면
    if (appState.hasShownMapTileError) return;                          // 이미 안내했으면 다시 안 합니다
    appState.hasShownMapTileError = true;                               // 안내했다고 기록합니다
    showMapMessage('⚠️ 지도 그림 일부를 불러오지 못했어요. 지도를 눌러 날씨를 보는 기능은 계속 사용할 수 있어요.', 'error'); // [기능 5.3] 지도 오류 안내
  });                                                                   // 오류 이벤트 끝
  tileLayer.addTo(appState.map);                                        // 타일 층을 지도에 올립니다
  appState.map.on('click', handleMapClick);                             // 지도를 누르면 날씨를 불러오게 연결합니다
  window.addEventListener('resize', () => appState.map.invalidateSize()); // 화면 크기가 바뀌면 지도 크기도 다시 맞춥니다
}                                                                       // initializeMap 끝

/** 버튼·입력칸 등에 사용자 동작 이벤트를 연결합니다 */
function connectEventListeners() {                                      // 매개변수 없음
  pageElements.myLocationButton.addEventListener('click', loadWeatherForMyLocation); // "내 위치 날씨" 버튼
  pageElements.searchForm.addEventListener('submit', handleSearchSubmit); // 검색 양식 제출
  pageElements.searchInput.addEventListener('input', handleSearchTyping); // 검색칸 입력
  pageElements.searchResultList.addEventListener('click', handleSearchResultClick); // 검색 결과 클릭
  pageElements.currentWeatherContent.addEventListener('click', handleStatusActionClick); // 날씨 카드 안 버튼 클릭
}                                                                       // connectEventListeners 끝

/** 앱을 시작합니다: 지도 준비 → 이벤트 연결 → 현재 위치 날씨 불러오기 */
function startWeatherApp() {                                            // 매개변수 없음
  initializeMap();                                                      // 지도를 준비합니다
  connectEventListeners();                                              // 이벤트를 연결합니다
  loadWeatherForMyLocation();                                           // 첫 화면에서 현재 위치 날씨를 불러옵니다
}                                                                       // startWeatherApp 끝

startWeatherApp();                                                      // 앱을 실행합니다 (defer 로 HTML을 다 읽은 뒤 실행됨)
