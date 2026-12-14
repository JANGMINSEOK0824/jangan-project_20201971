// 시작점: 라우팅, 이벤트, 상태 관리
// index.html에서 config, api, storage, ui 다음에 불러와야 한다.
(() => {
"use strict";

const { api, store, ui } = window.GGBus;

const DEBOUNCE = 300;
const MIN_REFRESH = 20000;
const MAX_FAVORITE_PREVIEWS = 6;

const $ = (id) => document.getElementById(id);
const view = $("view");
const input = $("searchInput");
const list = $("suggestions");

const state = {
  ready: false,
  interval: 30000,
  token: 0,
  navCount: 0,
  route: null,
  station: null,
  routeView: null,
  nextAt: 0,
  refreshing: 0,
  previews: new Map(),
  search: { type: "station", items: [], active: -1, seq: 0, timer: 0, query: "" },
  nearby: null,
};

const PLACEHOLDERS = {
  station: "정류소 이름 또는 번호 (예: 수원역, 02145)",
  route: "노선 번호 (예: 7770, M5107)",
};

/* ---------- 시작 ---------- */
function loadConfig() {
  return window.GGBUS_CONFIG ?? null; // js/config.js가 없으면 설정 안내 화면을 보여준다.
}

function hasValidKey(config) {
  const key = String(config?.SERVICE_KEY ?? "").trim();
  return Boolean(key) && !key.startsWith("여기에");
}

function init() {
  document.querySelectorAll("[data-icon]").forEach((el) => { el.innerHTML = ui.icon(el.dataset.icon, 20); });
  paintThemeButton();
  bindEvents();
  renderRecents();
  renderFavorites();

  const config = loadConfig();
  if (hasValidKey(config)) {
    api.setServiceKey(String(config.SERVICE_KEY).trim());
    state.interval = Math.max(MIN_REFRESH, Number(config.REFRESH_INTERVAL) || 30000);
    state.ready = true;
  } else if (location.protocol === "https:") {
    api.useServerProxy(); // 키 파일이 없는 배포 사이트(Vercel)
    state.ready = true;
  }
  handleRoute();
  setInterval(tick, 1000);
}

/* ---------- 라우팅 ---------- */
function parseHash() {
  const [path, query = ""] = location.hash.replace(/^#/, "").split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts[0] === "station" && parts[1]) return { name: "station", id: parts[1] };
  if (parts[0] === "route" && parts[1]) {
    return { name: "route", id: parts[1], stationId: new URLSearchParams(query).get("station") };
  }
  return { name: "home" };
}

function handleRoute() {
  state.token += 1;
  state.station = null;
  state.routeView = null;
  state.route = parseHash();
  closeSuggestions();

  if (!state.ready) {
    document.body.dataset.route = "setup";
    view.innerHTML = ui.setupHTML();
    document.title = "API 키 설정 | 경기버스 도착알림";
    return;
  }
  document.body.dataset.route = state.route.name;
  window.scrollTo(0, 0);
  view.scrollTop = 0;
  if (state.route.name === "station") showStation(state.route.id);
  else if (state.route.name === "route") showRoute(state.route.id, state.route.stationId);
  else showHome();
}

/* ---------- 홈 ---------- */
function showHome() {
  document.title = "경기버스 도착알림";
  view.innerHTML = ui.welcomeHTML();
  renderRecents();
  loadFavoritePreviews();
}

function renderFavorites() {
  $("favorites").innerHTML = ui.favoritesHTML(store.getFavorites(), state.previews);
}

function renderRecents() {
  const html = ui.recentsHTML(store.getRecents());
  $("recents").innerHTML = html;
  $("recents").hidden = !html;
}

async function loadFavoritePreviews() {
  const favorites = store.getFavorites();
  favorites.slice(MAX_FAVORITE_PREVIEWS).forEach((f) => state.previews.set(f.id, { skipped: true }));
  renderFavorites();
  await Promise.all(favorites.slice(0, MAX_FAVORITE_PREVIEWS).map(async (f) => {
    try {
      const res = await api.getStationArrivals(f.id);
      state.previews.set(f.id, { arrivals: res.arrivals, fetchedAt: res.fetchedAt });
    } catch {
      state.previews.set(f.id, { error: true });
    }
    renderFavorites();
  }));
}

function renderNearby() {
  const section = $("nearby");
  section.hidden = !state.nearby;
  if (state.nearby) section.innerHTML = ui.nearbyHTML(state.nearby);
}

function findNearby() {
  if (!state.ready) return;
  if (!navigator.geolocation) {
    state.nearby = { message: "이 브라우저에서는 위치 기능을 사용할 수 없어요. 정류소를 검색해주세요." };
    renderNearby();
    return;
  }
  state.nearby = { loading: true };
  renderNearby();
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    try {
      const items = await api.getNearbyStations(coords.latitude, coords.longitude);
      items.forEach(store.saveStationMeta);
      state.nearby = { items };
    } catch (error) {
      state.nearby = { message: error.message };
    }
    renderNearby();
  }, (error) => {
    const messages = {
      1: "위치 권한이 꺼져 있어요. 주소창의 자물쇠 아이콘에서 위치를 허용하거나 정류소를 검색해주세요.",
      2: "현재 위치를 확인하지 못했어요. 잠시 후 다시 시도해주세요.",
      3: "위치 확인 시간이 초과됐어요. 다시 시도해주세요.",
    };
    state.nearby = { message: messages[error.code] ?? messages[2] };
    renderNearby();
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
}

/* ---------- 정류소 ---------- */
async function showStation(id) {
  const token = state.token;
  const meta = store.getStationMeta(id) ?? store.getFavorites().find((f) => f.id === id) ?? null;
  state.station = { id, meta, arrivals: null, fetchedAt: 0, filter: "all", minute: -1 };
  view.innerHTML = ui.stationHTML(meta, id, store.isFavorite(id));
  document.title = `${meta?.name ?? "정류소"} | 경기버스 도착알림`;
  await refreshStation();
  if (token !== state.token || meta) return;
  try {
    const found = await api.findStationMeta(id);
    if (token !== state.token || !found) return;
    state.station.meta = found;
    store.saveStationMeta(found);
    $("stationName").textContent = found.name;
    $("stationNo").textContent = found.mobileNo;
    document.title = `${found.name} | 경기버스 도착알림`;
  } catch {
    // 이름을 못 찾아도 도착정보는 그대로 보여준다.
  }
}

function paintArrivals() {
  const st = state.station;
  if (!st?.arrivals) return;
  $("filters").innerHTML = ui.filtersHTML(st.arrivals, st.filter);
  $("arrivalList").innerHTML = ui.arrivalsHTML({ arrivals: st.arrivals, filter: st.filter, fetchedAt: st.fetchedAt, stationId: st.id });
  st.minute = Math.floor((Date.now() - st.fetchedAt) / 60000);
}

async function refreshStation({ manual = false } = {}) {
  const st = state.station;
  if (!st || state.refreshing === state.token) return;
  const token = state.token;
  state.refreshing = token;
  state.nextAt = Date.now() + state.interval;
  try {
    const res = await api.getStationArrivals(st.id);
    if (token !== state.token) return;
    st.arrivals = res.arrivals;
    st.fetchedAt = res.fetchedAt;
    paintArrivals();
    $("refreshTime").textContent = `${ui.formatClock(res.fetchedAt)} 기준`;
    $("arrivalStatus").textContent = ui.arrivalAnnouncement(res.arrivals, res.fetchedAt);
    if (manual) ui.toast(res.cached ? "방금 받은 최신 정보예요" : "도착 정보를 새로고침했어요");
  } catch (error) {
    if (token !== state.token) return;
    if (st.arrivals) ui.toast(error.message, "error");
    else $("arrivalList").innerHTML = ui.errorHTML(error);
  } finally {
    if (state.refreshing === token) state.refreshing = 0;
  }
}

/* ---------- 노선 ---------- */
async function showRoute(id, stationId) {
  const token = state.token;
  document.title = "노선 상세 | 경기버스 도착알림";
  view.innerHTML = `<div class="detail">${ui.skeletonHTML(6)}</div>`;
  try {
    const [info, stops] = await Promise.all([api.getRouteInfo(id), api.getRouteStops(id)]);
    if (token !== state.token) return;
    if (!info) {
      view.innerHTML = ui.stateHTML("search", "노선을 찾지 못했어요", "주소가 맞는지 확인해주세요.", ui.retryButton());
      return;
    }
    state.routeView = { id };
    view.innerHTML = ui.routeHTML(info, stops, stationId);
    document.title = `${info.name}번 | 경기버스 도착알림`;
    view.querySelector(".stop.is-focus")?.scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    await refreshBuses();
  } catch (error) {
    if (token === state.token) view.innerHTML = ui.errorHTML(error);
  }
}

async function refreshBuses({ manual = false } = {}) {
  if (!state.routeView || state.refreshing === state.token) return;
  const token = state.token;
  state.refreshing = token;
  state.nextAt = Date.now() + state.interval;
  try {
    const res = await api.getBusLocations(state.routeView.id);
    if (token !== state.token) return;
    ui.updateBusMarkers(res.buses);
    $("refreshTime").textContent = `${ui.formatClock(res.fetchedAt)} 기준`;
    if (manual) ui.toast(res.cached ? "방금 받은 최신 정보예요" : "버스 위치를 새로고침했어요");
  } catch (error) {
    if (token === state.token) ui.toast(error.message, "error");
  } finally {
    if (state.refreshing === token) state.refreshing = 0;
  }
}

/* ---------- 타이머 ---------- */
function tick() {
  if (document.hidden || !state.ready) return;
  const now = Date.now();
  if (state.station) {
    ui.updateRing(state.nextAt - now, state.interval);
    const st = state.station;
    if (st.arrivals && Math.floor((now - st.fetchedAt) / 60000) !== st.minute) paintArrivals();
    if (now >= state.nextAt) refreshStation();
  } else if (state.routeView && now >= state.nextAt) {
    refreshBuses();
  }
}

/* ---------- 검색 ---------- */
function closeSuggestions() {
  list.hidden = true;
  list.innerHTML = "";
  input.setAttribute("aria-expanded", "false");
  input.removeAttribute("aria-activedescendant");
  state.search.active = -1;
  state.search.items = [];
}

function paintSuggestions() {
  const s = state.search;
  list.innerHTML = ui.suggestionsHTML(s.items, s.type, s.query, s.active);
  list.hidden = false;
  input.setAttribute("aria-expanded", "true");
  if (s.active >= 0) {
    input.setAttribute("aria-activedescendant", `suggest-${s.active}`);
    $(`suggest-${s.active}`)?.scrollIntoView({ block: "nearest" });
  } else {
    input.removeAttribute("aria-activedescendant");
  }
}

function scheduleSearch() {
  const s = state.search;
  clearTimeout(s.timer);
  const query = input.value.trim();
  s.seq += 1;
  if (!query || !state.ready || (s.type === "station" && query.length < 2)) {
    closeSuggestions();
    return;
  }
  const seq = s.seq;
  s.timer = setTimeout(async () => {
    try {
      const found = s.type === "station" ? await api.searchStations(query) : await api.searchRoutes(query);
      if (seq !== s.seq) return;
      s.items = found.slice(0, 30);
      s.query = query;
      s.active = -1;
      paintSuggestions();
    } catch (error) {
      if (seq === s.seq) ui.toast(error.message, "error");
    }
  }, DEBOUNCE);
}

function selectSuggestion(index) {
  const s = state.search;
  const item = s.items[index];
  if (!item) return;
  if (s.type === "station") {
    store.saveStationMeta(item);
    store.addRecent({ type: "station", id: item.id, name: item.name, sub: item.mobileNo });
  } else {
    store.addRecent({ type: "route", id: item.id, name: item.name, sub: ui.routeType(item.typeCd).label });
  }
  const target = `#/${s.type}/${encodeURIComponent(item.id)}`;
  input.value = "";
  closeSuggestions();
  renderRecents();
  input.blur();
  if (location.hash === target) handleRoute();
  else location.hash = target;
}

function setSearchTab(type) {
  const s = state.search;
  if (s.type === type) return;
  s.type = type;
  document.querySelectorAll("[data-search-tab]").forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.searchTab === type));
  });
  input.placeholder = PLACEHOLDERS[type];
  closeSuggestions();
  scheduleSearch();
  input.focus();
}

function onSearchKey(event) {
  const s = state.search;
  const count = s.items.length;
  if (event.key === "ArrowDown" && count) {
    event.preventDefault();
    s.active = (s.active + 1) % count;
    paintSuggestions();
  } else if (event.key === "ArrowUp" && count) {
    event.preventDefault();
    s.active = (s.active - 1 + count) % count;
    paintSuggestions();
  } else if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    if (count) selectSuggestion(Math.max(0, s.active));
  } else if (event.key === "Escape") {
    clearTimeout(s.timer);
    s.seq += 1;
    closeSuggestions();
  }
}

/* ---------- 테마 ---------- */
function paintThemeButton() {
  const dark = document.documentElement.dataset.theme === "dark";
  const button = $("themeToggle");
  button.innerHTML = ui.icon(dark ? "sun" : "moon", 20);
  button.setAttribute("aria-label", dark ? "라이트 모드로 전환" : "다크 모드로 전환");
  document.querySelector('meta[name="theme-color"]').content = dark ? "#0f1419" : "#2563eb";
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store.setTheme(next);
  paintThemeButton();
}

/* ---------- 동작 ---------- */
async function copyLink() {
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const area = document.createElement("textarea");
    area.value = url;
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) {
      ui.toast("링크를 복사하지 못했어요", "error");
      return;
    }
  }
  ui.toast("링크를 복사했어요");
}

function toggleFavorite(button) {
  const st = state.station;
  if (!st) return;
  const station = {
    id: st.id,
    name: st.meta?.name ?? `정류소 ${st.id}`,
    mobileNo: st.meta?.mobileNo ?? "",
  };
  const added = store.toggleFavorite(station);
  button.setAttribute("aria-pressed", String(added));
  button.setAttribute("aria-label", added ? "즐겨찾기 해제" : "즐겨찾기 추가");
  if (st.arrivals) state.previews.set(st.id, { arrivals: st.arrivals, fetchedAt: st.fetchedAt });
  renderFavorites();
  ui.toast(added ? "즐겨찾기에 추가했어요" : "즐겨찾기에서 삭제했어요");
}

const ACTIONS = {
  nearby: findNearby,
  "nearby-close": () => { state.nearby = null; renderNearby(); },
  back: () => {
    if (state.navCount > 0) history.back();
    else location.hash = "#/";
  },
  retry: () => handleRoute(),
  share: copyLink,
  favorite: toggleFavorite,
  refresh: () => (state.station ? refreshStation({ manual: true }) : refreshBuses({ manual: true })),
  filter: (button) => {
    if (!state.station) return;
    state.station.filter = button.dataset.filter;
    paintArrivals();
  },
  "recent-remove": (button) => {
    store.removeRecent(button.dataset.type, button.dataset.id);
    renderRecents();
  },
  "recent-clear": () => {
    store.clearRecents();
    renderRecents();
    ui.toast("최근 검색을 모두 삭제했어요");
  },
};

function bindEvents() {
  window.addEventListener("hashchange", () => {
    state.navCount += 1;
    handleRoute();
  });

  document.addEventListener("click", (event) => {
    if (event.target.closest("[data-skip]")) {
      event.preventDefault();
      view.focus();
      return;
    }
    const tab = event.target.closest("[data-search-tab]");
    if (tab) setSearchTab(tab.dataset.searchTab);
    const actionEl = event.target.closest("[data-action]");
    if (actionEl) ACTIONS[actionEl.dataset.action]?.(actionEl);
    if (!event.target.closest(".search-wrap")) closeSuggestions();
  });

  // mousedown으로 선택해야 입력창 blur보다 먼저 처리된다.
  list.addEventListener("mousedown", (event) => {
    const item = event.target.closest("[data-index]");
    if (!item) return;
    event.preventDefault();
    selectSuggestion(Number(item.dataset.index));
  });

  input.addEventListener("input", scheduleSearch);
  input.addEventListener("keydown", onSearchKey);
  $("themeToggle").addEventListener("click", toggleTheme);

  document.addEventListener("keydown", (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
    if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (state.route?.name !== "home" && matchMedia("(max-width: 1199px)").matches) location.hash = "#/";
    requestAnimationFrame(() => input.focus());
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });
  window.addEventListener("online", () => {
    ui.toast("다시 연결됐어요");
    if (state.ready) handleRoute();
  });
  window.addEventListener("offline", () => ui.toast("인터넷 연결이 끊겼어요", "error"));

  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (event) => {
    if (store.getTheme()) return;
    document.documentElement.dataset.theme = event.matches ? "dark" : "light";
    paintThemeButton();
  });
}

init();
})();
