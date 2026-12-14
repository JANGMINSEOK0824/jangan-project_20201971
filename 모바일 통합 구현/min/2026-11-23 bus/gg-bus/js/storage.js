// localStorage 전용 모듈. 저장이 막힌 환경에서도 앱이 멈추지 않게 한다.
// 파일로 바로 열어도 동작하도록 모듈 대신 일반 스크립트로 쓴다. (window.GGBus.store)
window.GGBus = window.GGBus || {};
window.GGBus.store = (() => {
"use strict";

const KEYS = {
  favorites: "ggbus.favorites",
  recents: "ggbus.recents",
  theme: "ggbus.theme",
  stations: "ggbus.stations",
};
const MAX_RECENTS = 8;
const MAX_STATION_META = 200;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패는 화면 동작에 영향을 주지 않는다.
  }
}

const getFavorites = () => read(KEYS.favorites, []);
const isFavorite = (id) => getFavorites().some((s) => s.id === id);

function toggleFavorite(station) {
  const list = getFavorites();
  const exists = list.some((s) => s.id === station.id);
  const next = exists
    ? list.filter((s) => s.id !== station.id)
    : [...list, { id: station.id, name: station.name, mobileNo: station.mobileNo }];
  write(KEYS.favorites, next);
  return !exists;
}

const getRecents = () => read(KEYS.recents, []);

function addRecent(item) {
  const rest = getRecents().filter((r) => !(r.type === item.type && r.id === item.id));
  write(KEYS.recents, [item, ...rest].slice(0, MAX_RECENTS));
}

function removeRecent(type, id) {
  write(KEYS.recents, getRecents().filter((r) => !(r.type === type && r.id === id)));
}

const clearRecents = () => write(KEYS.recents, []);

const getTheme = () => read(KEYS.theme, null);
const setTheme = (theme) => write(KEYS.theme, theme);

const getStationMeta = (id) => read(KEYS.stations, {})[id] ?? null;

function saveStationMeta(station) {
  if (!station?.id || !station.name) return;
  const all = read(KEYS.stations, {});
  delete all[station.id];
  all[station.id] = { id: station.id, name: station.name, mobileNo: station.mobileNo ?? "" };
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - MAX_STATION_META))) delete all[old];
  write(KEYS.stations, all);
}

return {
  getFavorites,
  isFavorite,
  toggleFavorite,
  getRecents,
  addRecent,
  removeRecent,
  clearRecents,
  getTheme,
  setTheme,
  getStationMeta,
  saveStationMeta,
};
})();
