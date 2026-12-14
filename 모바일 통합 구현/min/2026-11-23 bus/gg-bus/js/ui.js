// 화면 그리기 전용 모듈. API 값은 항상 esc()를 거쳐 HTML에 넣는다.
// 파일로 바로 열어도 동작하도록 모듈 대신 일반 스크립트로 쓴다. (window.GGBus.ui)
window.GGBus = window.GGBus || {};
window.GGBus.ui = (() => {
"use strict";

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.800-3.800"/>',
  locate: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
  moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500Z"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  star: '<path d="m12 3 2.800 5.700 6.200.9-4.500 4.400 1.100 6.200-5.600-3-5.600 3 1.100-6.200L3 9.600l6.200-.9L12 3Z"/>',
  share: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.500-3.500L3 10"/><path d="M3 4v6h6"/><path d="M4 13a8 8 0 0 0 14.500 3.500L21 14"/><path d="M21 20v-6h-6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  pin: '<path d="M12 21s7-6.100 7-11.500A7 7 0 0 0 5 9.500C5 14.900 12 21 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
  bus: '<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M12 4v7M7.500 18v2M16.500 18v2"/><path d="M8 15h.01M16 15h.01"/>',
  route: '<circle cx="6" cy="19" r="2.500"/><circle cx="18" cy="5" r="2.500"/><path d="M8.500 19H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.500"/>',
  low: '<circle cx="10" cy="5" r="2"/><path d="M10 8v6h5l2 5"/><path d="M10 10h5"/><path d="M7.500 12.500a5 5 0 1 0 7 6.500"/>',
  seat: '<path d="M7 4v9a2 2 0 0 0 2 2h7"/><path d="M16 15v5M8 20h9"/><path d="M11 10h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};

function icon(name, size = 20) {
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] ?? ""}</svg>`;
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function highlight(text, query) {
  const source = String(text ?? "");
  const q = query.trim();
  const at = q ? source.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (at < 0) return esc(source);
  return `${esc(source.slice(0, at))}<strong>${esc(source.slice(at, at + q.length))}</strong>${esc(source.slice(at + q.length))}`;
}

const ROUTE_TYPES = {
  11: ["직행좌석", "red", "seat"],
  12: ["좌석", "blue", "seat"],
  13: ["일반", "green", "general"],
  14: ["광역급행", "red", "express"],
  15: ["따복", "green", "general"],
  16: ["경기순환", "red", "seat"],
  17: ["준공영직행", "red", "seat"],
  21: ["농어촌직행", "red", "seat"],
  22: ["농어촌좌석", "blue", "seat"],
  23: ["농어촌일반", "green", "general"],
  30: ["마을", "yellow", "village"],
  41: ["고속시외", "purple", "other"],
  42: ["좌석시외", "purple", "other"],
  43: ["일반시외", "purple", "other"],
  51: ["리무진공항", "purple", "other"],
  52: ["좌석공항", "purple", "other"],
  53: ["일반공항", "purple", "other"],
};

function routeType(code) {
  const [label, tone, group] = ROUTE_TYPES[code] ?? ["버스", "gray", "other"];
  return { label, tone, group };
}

// 일반·마을버스는 잔여석 정보가 없어도 API가 0을 보내므로 좌석·직행·광역만 좌석 수를 쓴다.
const hasSeatInfo = (code) => ["seat", "express"].includes(routeType(code).group);

const FILTERS = [
  ["all", "전체"],
  ["general", "일반"],
  ["seat", "좌석·직행"],
  ["express", "광역(M)"],
  ["village", "마을"],
];

const CROWDED = { 1: ["여유", "good"], 2: ["보통", "mid"], 3: ["혼잡", "bad"], 4: ["매우 혼잡", "bad"] };

function liveMinutes(min, fetchedAt, now = Date.now()) {
  return Math.max(0, min - Math.floor((now - fetchedAt) / 60000));
}

function sortArrivals(list, fetchedAt, now = Date.now()) {
  const rank = (a) => (isInactive(a) ? Infinity : liveMinutes(a.buses[0].min, fetchedAt, now));
  return [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ko", { numeric: true }));
}

const isInactive = (a) => a.flag === "STOP" || a.buses.length === 0;

const routeBadge = (name, code) => `<span class="route-badge tone-${routeType(code).tone}">${esc(name)}</span>`;

function busLine(bus, fetchedAt, now, showSeats) {
  const min = liveMinutes(bus.min, fetchedAt, now);
  const soon = min <= 2;
  const crowd = CROWDED[bus.crowded];
  const chips = [
    showSeats && bus.seats !== null ? `<span class="chip">${icon("seat", 12)}${bus.seats}석</span>` : "",
    bus.low ? `<span class="chip chip-low" title="저상버스">${icon("low", 12)}저상</span>` : "",
    crowd ? `<span class="chip chip-${crowd[1]}">${crowd[0]}</span>` : "",
  ].join("");
  return `<div class="bus-line">
    <p class="bus-time">
      ${min > 0 ? `<b class="${soon ? "is-soon" : ""}">${min}분</b>` : ""}
      ${soon ? '<span class="soon-badge">곧 도착</span>' : ""}
      ${bus.stops !== null ? `<span class="bus-stops">${bus.stops}정류장 전</span>` : ""}
    </p>
    <div class="bus-meta">${chips}${bus.plate ? `<span class="plate">${esc(bus.plate)}</span>` : ""}</div>
  </div>`;
}

function arrivalCard(a, stationId, fetchedAt, now) {
  const inactive = isInactive(a);
  const status = a.flag === "STOP" ? "운행 종료" : "도착 정보 없음";
  const showSeats = hasSeatInfo(a.typeCd);
  const body = inactive ? `<p class="bus-none">${status}</p>` : a.buses.map((b) => busLine(b, fetchedAt, now, showSeats)).join("");
  return `<li><a class="arrival-card ${inactive ? "is-inactive" : ""}" href="#/route/${encodeURIComponent(a.routeId)}?station=${encodeURIComponent(stationId)}">
    <div class="arrival-route">
      ${routeBadge(a.name, a.typeCd)}
      <span class="route-kind">${routeType(a.typeCd).label}</span>
      ${a.dest ? `<span class="route-dest">${esc(a.dest)} 방면</span>` : ""}
    </div>
    <div class="arrival-buses">${body}</div>
  </a></li>`;
}

function arrivalsHTML({ arrivals, filter, fetchedAt, stationId }) {
  const now = Date.now();
  const shown = sortArrivals(arrivals, fetchedAt, now).filter((a) => filter === "all" || routeType(a.typeCd).group === filter);
  if (!shown.length) {
    return stateHTML("empty", arrivals.length ? "이 종류의 버스가 없어요" : "지나는 버스가 없어요", arrivals.length ? "다른 필터를 선택해보세요." : "잠시 후 다시 확인해주세요.");
  }
  return `<ul class="arrival-list">${shown.map((a) => arrivalCard(a, stationId, fetchedAt, now)).join("")}</ul>`;
}

function filtersHTML(arrivals, active) {
  return FILTERS.map(([key, label]) => {
    const count = key === "all" ? arrivals.length : arrivals.filter((a) => routeType(a.typeCd).group === key).length;
    if (key !== "all" && !count) return "";
    return `<button class="filter-chip" type="button" data-action="filter" data-filter="${key}" aria-pressed="${key === active}">${label} <span>${count}</span></button>`;
  }).join("");
}

function arrivalAnnouncement(arrivals, fetchedAt) {
  const first = sortArrivals(arrivals, fetchedAt).find((a) => !isInactive(a));
  if (!first) return "도착 예정인 버스가 없습니다.";
  return `도착 정보 갱신. 가장 빠른 버스는 ${first.name}번, ${liveMinutes(first.buses[0].min, fetchedAt)}분 후 도착합니다.`;
}

const skeletonHTML = (count = 4) =>
  `<div class="skeleton-list" aria-hidden="true">${'<div class="skeleton-card"><span class="sk sk-badge"></span><span class="sk sk-line"></span><span class="sk sk-short"></span></div>'.repeat(count)}</div><span class="sr-only">불러오는 중</span>`;

const ILLUSTRATIONS = {
  empty: '<rect x="24" y="30" width="72" height="50" rx="12"/><path d="M24 56h72M60 30v26M38 80v8M82 80v8"/><path d="M12 96h96" class="ill-soft"/>',
  error: '<path d="M60 22 100 92H20L60 22Z"/><path d="M60 50v20M60 80h.01"/><path d="M12 102h96" class="ill-soft"/>',
  offline: '<path d="M18 48a62 62 0 0 1 84 0M34 64a38 38 0 0 1 52 0M48 78a16 16 0 0 1 24 0"/><path d="M60 92h.01M24 22l72 76"/>',
  search: '<circle cx="52" cy="52" r="28"/><path d="m74 74 24 24M42 52h20"/><path d="M12 104h96" class="ill-soft"/>',
  key: '<circle cx="42" cy="60" r="20"/><path d="m56 46 40-22M82 32l8 12M72 38l6 10"/><path d="M12 100h96" class="ill-soft"/>',
  welcome: '<rect x="26" y="24" width="68" height="60" rx="14"/><path d="M26 56h68M60 24v32M40 84v10M80 84v10"/><path d="M42 72h.01M78 72h.01"/><path d="M10 100h100" class="ill-soft"/>',
};

function stateHTML(kind, title, desc, action = "") {
  return `<div class="state">
    <svg class="illustration" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ILLUSTRATIONS[kind] ?? ILLUSTRATIONS.empty}</svg>
    <h2>${esc(title)}</h2><p>${esc(desc)}</p>${action}
  </div>`;
}

const retryButton = () => `<button class="btn btn-primary" type="button" data-action="retry">${icon("refresh", 16)}다시 시도</button>`;

function errorHTML(error) {
  const presets = {
    offline: ["offline", "인터넷에 연결되어 있지 않아요", "연결을 확인한 뒤 다시 시도해주세요."],
    auth: ["key", "API 키를 사용할 수 없어요", "Decoding 키가 맞는지, 활용 신청이 승인됐는지 확인해주세요."],
    quota: ["error", "오늘 호출 횟수를 모두 썼어요", "일일 제한이 초기화된 뒤 다시 이용해주세요."],
  };
  const [kind, title, desc] = presets[error?.kind] ?? ["error", "정보를 불러오지 못했어요", error?.message || "잠시 후 다시 시도해주세요."];
  return stateHTML(kind, title, desc, retryButton());
}

function setupHTML() {
  return `<div class="state setup">
    <svg class="illustration" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ILLUSTRATIONS.key}</svg>
    <h2>API 키를 설정해주세요</h2>
    <p>버스 정보를 불러오려면 공공데이터포털 인증키가 필요해요.</p>
    <ol class="setup-steps">
      <li>공공데이터포털에서 경기도 버스 API를 활용 신청해요.</li>
      <li><code>js/config.example.js</code>를 복사해 <code>js/config.js</code>를 만들어요.</li>
      <li><code>SERVICE_KEY</code>에 <b>Decoding 키</b>를 넣고 저장해요.</li>
      <li>이 페이지를 새로고침해요.</li>
    </ol>
  </div>`;
}

function welcomeHTML() {
  return stateHTML("welcome", "정류소를 선택해주세요", "검색하거나 즐겨찾기를 누르면 실시간 도착정보가 여기에 표시돼요.");
}

function suggestionsHTML(items, type, query, activeIndex) {
  if (!items.length) return `<li class="suggest-empty" role="presentation">검색 결과가 없어요</li>`;
  return items.map((item, i) => {
    const sub = type === "station"
      ? [item.mobileNo ? highlight(item.mobileNo, query) : "", esc(item.region)].filter(Boolean).join(" · ")
      : [esc(routeType(item.typeCd).label), esc(item.region)].filter(Boolean).join(" · ");
    const lead = type === "station"
      ? `<span class="suggest-icon">${icon("pin", 18)}</span>`
      : `<span class="route-badge route-badge-sm tone-${routeType(item.typeCd).tone}">${esc(item.name)}</span>`;
    const title = type === "station" ? highlight(item.name, query) : highlight(item.name, query);
    return `<li id="suggest-${i}" class="suggest-item" role="option" aria-selected="${i === activeIndex}" data-index="${i}">
      ${lead}<span class="suggest-text"><span class="suggest-title">${title}</span><span class="suggest-sub">${sub}</span></span>
    </li>`;
  }).join("");
}

const sectionHead = (title, extra = "") => `<div class="section-head"><h2>${title}</h2>${extra}</div>`;

function favoritesHTML(favorites, previews) {
  if (!favorites.length) {
    return `${sectionHead("즐겨찾기")}<p class="hint">${icon("star", 16)}정류소 화면에서 별을 누르면 여기에 모여요.</p>`;
  }
  const cards = favorites.map((f) => {
    const preview = previews.get(f.id);
    let body = '<span class="sk sk-line"></span>';
    if (preview?.error) body = '<span class="fav-none">정보를 불러오지 못했어요</span>';
    else if (preview?.skipped) body = '<span class="fav-none">눌러서 도착정보 보기</span>';
    else if (preview) {
      const next = sortArrivals(preview.arrivals, preview.fetchedAt).filter((a) => !isInactive(a)).slice(0, 2);
      body = next.length
        ? next.map((a) => `<span class="fav-bus">${routeBadge(a.name, a.typeCd)}<b>${liveMinutes(a.buses[0].min, preview.fetchedAt) || "곧"}${liveMinutes(a.buses[0].min, preview.fetchedAt) ? "분" : " 도착"}</b></span>`).join("")
        : '<span class="fav-none">도착 예정 버스 없음</span>';
    }
    return `<li><a class="fav-card" href="#/station/${encodeURIComponent(f.id)}">
      <span class="fav-name">${esc(f.name)}</span>
      <span class="fav-no">${esc(f.mobileNo)}</span>
      <span class="fav-buses">${body}</span>
    </a></li>`;
  }).join("");
  return `${sectionHead("즐겨찾기")}<ul class="fav-grid">${cards}</ul>`;
}

function recentsHTML(recents) {
  if (!recents.length) return "";
  const rows = recents.map((r) => `<li class="recent-row">
    <a href="#/${r.type}/${encodeURIComponent(r.id)}">
      <span class="recent-icon">${icon(r.type === "station" ? "pin" : "route", 16)}</span>
      <span class="recent-name">${esc(r.name)}</span><span class="recent-sub">${esc(r.sub)}</span>
    </a>
    <button class="icon-btn icon-btn-sm" type="button" data-action="recent-remove" data-type="${esc(r.type)}" data-id="${esc(r.id)}" aria-label="${esc(r.name)} 최근 검색에서 삭제">${icon("close", 16)}</button>
  </li>`).join("");
  return `${sectionHead("최근 검색", '<button class="text-btn" type="button" data-action="recent-clear">전체 삭제</button>')}<ul class="recent-list">${rows}</ul>`;
}

function formatDistance(meters) {
  if (meters === null || meters === undefined) return "";
  return meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(1)}km`;
}

function nearbyHTML(state) {
  const close = '<button class="text-btn" type="button" data-action="nearby-close">닫기</button>';
  if (state.loading) return `${sectionHead("내 주변 정류소", close)}${skeletonHTML(2)}`;
  if (state.message) {
    return `${sectionHead("내 주변 정류소", close)}<div class="notice"><p>${esc(state.message)}</p><button class="btn" type="button" data-action="nearby">다시 시도</button></div>`;
  }
  if (!state.items.length) return `${sectionHead("내 주변 정류소", close)}<p class="hint">주변에서 경기도 정류소를 찾지 못했어요.</p>`;
  const rows = state.items.slice(0, 12).map((s) => `<li><a class="nearby-row" href="#/station/${encodeURIComponent(s.id)}">
    <span class="suggest-icon">${icon("pin", 18)}</span>
    <span class="suggest-text"><span class="suggest-title">${esc(s.name)}</span><span class="suggest-sub">${esc(s.mobileNo)}</span></span>
    <span class="distance">${formatDistance(s.distance)}</span>
  </a></li>`).join("");
  return `${sectionHead("내 주변 정류소", close)}<ul class="nearby-list">${rows}</ul>`;
}

const RING_LENGTH = 2 * Math.PI * 9;

function stationHTML(meta, id, favorite) {
  return `<article class="detail">
    <header class="detail-head">
      <button class="icon-btn" type="button" data-action="back" aria-label="뒤로 가기">${icon("back", 22)}</button>
      <div class="detail-title">
        <h1 id="stationName">${esc(meta?.name || `정류소 ${id}`)}</h1>
        <p id="stationNo">${esc(meta?.mobileNo || "")}</p>
      </div>
      <button class="icon-btn fav-toggle" type="button" data-action="favorite" aria-pressed="${favorite}" aria-label="${favorite ? "즐겨찾기 해제" : "즐겨찾기 추가"}">${icon("star", 22)}</button>
      <button class="icon-btn" type="button" data-action="share" aria-label="링크 복사">${icon("share", 21)}</button>
    </header>
    <div class="refresh-bar">
      <svg class="ring" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle class="ring-track" cx="12" cy="12" r="9"/>
        <circle id="ringValue" class="ring-value" cx="12" cy="12" r="9" stroke-dasharray="${RING_LENGTH}" stroke-dashoffset="0"/>
      </svg>
      <span id="refreshCount" class="refresh-count" aria-hidden="true"></span>
      <span id="refreshTime" class="refresh-time"></span>
      <button class="icon-btn" type="button" data-action="refresh" aria-label="지금 새로고침">${icon("refresh", 20)}</button>
    </div>
    <div id="filters" class="filters" role="group" aria-label="노선 종류 필터"></div>
    <div id="arrivalStatus" class="sr-only" aria-live="polite"></div>
    <div id="arrivalList">${skeletonHTML()}</div>
  </article>`;
}

function updateRing(remainingMs, totalMs) {
  const ring = document.getElementById("ringValue");
  const count = document.getElementById("refreshCount");
  if (!ring || !count) return;
  const ratio = Math.min(1, Math.max(0, remainingMs / totalMs));
  ring.style.strokeDashoffset = String(RING_LENGTH * (1 - ratio));
  count.textContent = `${Math.ceil(Math.max(0, remainingMs) / 1000)}초 후 갱신`;
}

const formatClock = (time) =>
  new Date(time).toLocaleTimeString("ko-KR", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });

function routeHTML(info, stops, focusStationId) {
  const type = routeType(info.typeCd);
  const gap = [info.peakGap && `출퇴근 ${esc(info.peakGap)}분`, info.offPeakGap && `평시 ${esc(info.offPeakGap)}분`].filter(Boolean).join(" · ");
  const facts = [["첫차", esc(info.firstTime)], ["막차", esc(info.lastTime)], ["배차 간격", gap]]
    .map(([label, value]) => `<div><dt>${label}</dt><dd>${value || "-"}</dd></div>`).join("");
  const rows = stops.map((s) => {
    const focus = s.id === focusStationId;
    return `<li class="stop ${focus ? "is-focus" : ""} ${s.turn ? "is-turn" : ""}" data-seq="${s.seq ?? ""}" ${focus ? 'aria-current="location"' : ""}>
      <span class="stop-line"><span class="stop-dot"></span><span class="bus-slot"></span></span>
      <a class="stop-link" href="#/station/${encodeURIComponent(s.id)}">
        <span class="stop-name">${esc(s.name)}</span>
        <span class="stop-sub">${esc(s.mobileNo)}${s.turn ? " · 회차" : ""}${focus ? " · 보던 정류소" : ""}</span>
      </a>
    </li>`;
  }).join("");
  return `<article class="detail">
    <header class="detail-head">
      <button class="icon-btn" type="button" data-action="back" aria-label="뒤로 가기">${icon("back", 22)}</button>
      <div class="detail-title detail-title-route">
        <h1>${routeBadge(info.name, info.typeCd)}</h1>
        <p>${esc(info.typeName || type.label)}${info.region ? ` · ${esc(info.region)}` : ""}</p>
      </div>
      <button class="icon-btn" type="button" data-action="share" aria-label="링크 복사">${icon("share", 21)}</button>
    </header>
    <section class="route-summary" aria-label="노선 정보">
      <p class="route-ends"><span>${esc(info.start || "기점")}</span><span aria-label="에서">↔</span><span>${esc(info.end || "종점")}</span></p>
      <dl class="route-facts">${facts}</dl>
    </section>
    <div class="refresh-bar">
      <span id="busCount" class="refresh-count"></span>
      <span id="refreshTime" class="refresh-time"></span>
      <button class="icon-btn" type="button" data-action="refresh" aria-label="버스 위치 새로고침">${icon("refresh", 20)}</button>
    </div>
    <ol class="route-map" data-type-cd="${esc(info.typeCd)}" aria-label="노선 정류소 목록">${rows}</ol>
  </article>`;
}

function updateBusMarkers(buses) {
  const showSeats = hasSeatInfo(document.querySelector(".route-map")?.dataset.typeCd);
  document.querySelectorAll(".bus-slot").forEach((slot) => { slot.innerHTML = ""; });
  for (const bus of buses) {
    const slot = document.querySelector(`.stop[data-seq="${bus.seq}"] .bus-slot`);
    if (!slot) continue;
    const label = `버스 ${bus.plate}${showSeats && bus.seats !== null ? `, ${bus.seats}석` : ""}`;
    slot.insertAdjacentHTML("beforeend", `<span class="bus-marker" role="img" aria-label="${esc(label)}" title="${esc(label)}">${icon("bus", 15)}</span>`);
  }
  const count = document.getElementById("busCount");
  if (count) count.textContent = `운행 중 ${buses.length}대`;
}

function toast(message, tone = "default") {
  const host = document.getElementById("toasts");
  const el = document.createElement("div");
  el.className = `toast toast-${tone}`;
  el.textContent = message;
  host.append(el);
  while (host.children.length > 3) host.firstElementChild.remove();
  setTimeout(() => {
    el.classList.add("is-leaving");
    setTimeout(() => el.remove(), 200);
  }, 2600);
}

return {
  icon,
  esc,
  highlight,
  routeType,
  FILTERS,
  liveMinutes,
  sortArrivals,
  isInactive,
  arrivalsHTML,
  filtersHTML,
  arrivalAnnouncement,
  skeletonHTML,
  stateHTML,
  retryButton,
  errorHTML,
  setupHTML,
  welcomeHTML,
  suggestionsHTML,
  favoritesHTML,
  recentsHTML,
  nearbyHTML,
  stationHTML,
  updateRing,
  formatClock,
  routeHTML,
  updateBusMarkers,
  toast,
};
})();
