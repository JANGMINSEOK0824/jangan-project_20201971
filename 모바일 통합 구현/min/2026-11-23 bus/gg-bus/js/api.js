// API 호출 전용 모듈. 주소를 바꾸려면 아래 상수만 수정하면 된다.
// 파일로 바로 열어도 동작하도록 모듈 대신 일반 스크립트로 쓴다. (window.GGBus.api)
window.GGBus = window.GGBus || {};
window.GGBus.api = (() => {
"use strict";

const BASE_URL = "https://apis.data.go.kr/6410000";

const ENDPOINTS = {
  stationSearch: "/busstationservice/v2/getBusStationListv2",
  stationAround: "/busstationservice/v2/getBusStationAroundListv2",
  stationRoutes: "/busstationservice/v2/getBusStationViaRouteListv2",
  arrivals: "/busarrivalservice/v2/getBusArrivalListv2",
  routeSearch: "/busrouteservice/v2/getBusRouteListv2",
  routeInfo: "/busrouteservice/v2/getBusRouteInfoItemv2",
  routeStations: "/busrouteservice/v2/getBusRouteStationListv2",
  busLocations: "/buslocationservice/v2/getBusLocationListv2",
};

const PROXY_URL = "/api/bus"; // Vercel에서 키를 숨기고 대신 호출해 주는 서버 기능

const CACHE_TTL = 20_000;
const STATIC_TTL = 10 * 60_000; // 노선 정보처럼 잘 바뀌지 않는 데이터
const TIMEOUT = 10_000;
const RESULT_OK = "0";
const RESULT_EMPTY = "4";

let serviceKey = "";
let useProxy = false;
const cache = new Map();
const inflight = new Map();

function setServiceKey(key) {
  serviceKey = key;
}

function useServerProxy() {
  useProxy = true;
}

class ApiError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "ApiError";
    this.kind = kind; // auth | quota | network | offline | server | parse
  }
}

function maskUrl(url) {
  return String(url).replace(/(serviceKey=)[^&]*/i, "$1***");
}

function toArray(value) {
  if (value === undefined || value === null || value === "") return [];
  return Array.isArray(value) ? value : [value];
}

function buildUrl(name, params) {
  if (useProxy) return `${PROXY_URL}/${name}?${new URLSearchParams(params)}`;
  // Decoding 키를 여기서 딱 한 번만 인코딩한다.
  const query = [`serviceKey=${encodeURIComponent(serviceKey)}`, "format=json"];
  for (const [name, value] of Object.entries(params)) {
    query.push(`${name}=${encodeURIComponent(value)}`);
  }
  return `${BASE_URL}${ENDPOINTS[name]}?${query.join("&")}`;
}

function xmlNodeToObject(node) {
  const children = [...node.children];
  if (!children.length) return node.textContent.trim();
  const result = {};
  for (const child of children) {
    const value = xmlNodeToObject(child);
    if (child.tagName in result) {
      result[child.tagName] = [...toArray(result[child.tagName]), value];
    } else {
      result[child.tagName] = value;
    }
  }
  return result;
}

function parseBody(text) {
  if (/SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|UNREGISTERED_KEY/i.test(text)) {
    throw new ApiError("auth", "API 키를 확인해주세요.");
  }
  if (/LIMITED_NUMBER_OF_SERVICE_REQUESTS/i.test(text)) {
    throw new ApiError("quota", "오늘 사용할 수 있는 호출 횟수를 넘었어요.");
  }
  try {
    return JSON.parse(text);
  } catch {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    if (doc.querySelector("parsererror") || !doc.documentElement) {
      throw new ApiError("parse", "응답을 읽지 못했어요.");
    }
    return { [doc.documentElement.tagName]: xmlNodeToObject(doc.documentElement) };
  }
}

function readEnvelope(body) {
  const response = body?.response ?? body?.Response;
  const header = response?.msgHeader;
  if (!header) throw new ApiError("parse", "응답 형식이 예상과 달라요.");
  const code = String(header.resultCode ?? "");
  if (code === RESULT_EMPTY) return null;
  if (code !== RESULT_OK) {
    throw new ApiError("server", header.resultMessage || `서버 오류 (${code})`);
  }
  return response.msgBody ?? null;
}

// 응답마다 목록 키 이름이 달라서 msgBody의 첫 번째 데이터 항목을 꺼낸다.
function firstPayload(msgBody) {
  if (!msgBody || typeof msgBody !== "object") return [];
  const value = Object.values(msgBody).find((item) => item && typeof item === "object");
  return toArray(value);
}

async function fetchPayload(name, params) {
  if (!navigator.onLine) throw new ApiError("offline", "인터넷 연결을 확인해주세요.");
  const url = buildUrl(name, params);
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  } catch {
    console.warn("[api] 네트워크 오류", maskUrl(url));
    throw new ApiError("network", "서버에 연결하지 못했어요.");
  }
  const text = await res.text();
  if (res.status === 401 || res.status === 403) throw new ApiError("auth", "API 키를 확인해주세요.");
  if (res.status === 429) throw new ApiError("quota", "오늘 사용할 수 있는 호출 횟수를 넘었어요.");
  if (!res.ok) {
    console.warn("[api] HTTP", res.status, maskUrl(url));
    throw new ApiError("server", "서버에 문제가 생겼어요.");
  }
  return firstPayload(readEnvelope(parseBody(text)));
}

async function request(name, params = {}, ttl = CACHE_TTL) {
  const path = ENDPOINTS[name];
  const cacheKey = `${path}?${new URLSearchParams(params)}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.fetchedAt < ttl) return { ...hit, cached: true };
  if (inflight.has(cacheKey)) return inflight.get(cacheKey);

  const task = fetchPayload(name, params)
    .then((data) => {
      const entry = { data, fetchedAt: Date.now() };
      cache.set(cacheKey, entry);
      return { ...entry, cached: false };
    })
    .finally(() => inflight.delete(cacheKey));
  inflight.set(cacheKey, task);
  return task;
}

const str = (value) => (value === undefined || value === null ? "" : String(value).trim());

function num(value) {
  const text = str(value);
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function nonNegative(value) {
  const parsed = num(value);
  return parsed === null || parsed < 0 ? null : parsed;
}

function mobileNo(value) {
  const text = str(value);
  return /^\d{1,4}$/.test(text) ? text.padStart(5, "0") : text;
}

function distanceMeters(lat1, lng1, lat2, lng2) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(a)));
}

const mapStation = (s) => ({
  id: str(s.stationId),
  name: str(s.stationName),
  mobileNo: mobileNo(s.mobileNo),
  region: str(s.regionName),
  x: num(s.x),
  y: num(s.y),
  distance: num(s.distance),
});

const mapRoute = (r) => ({
  id: str(r.routeId),
  name: str(r.routeName),
  typeCd: str(r.routeTypeCd),
  typeName: str(r.routeTypeName),
  region: str(r.regionName),
  dest: str(r.routeDestName),
  start: str(r.startStationName),
  end: str(r.endStationName),
  firstTime: str(r.upFirstTime),
  lastTime: str(r.upLastTime),
  peakGap: str(r.peekAlloc),
  offPeakGap: str(r.nPeekAlloc),
  company: str(r.companyName),
});

function mapArrival(a) {
  const buses = [1, 2]
    .map((n) => ({
      min: nonNegative(a[`predictTime${n}`]),
      stops: nonNegative(a[`locationNo${n}`]),
      plate: str(a[`plateNo${n}`]),
      seats: nonNegative(a[`remainSeatCnt${n}`]), // -1은 정보 없음
      low: str(a[`lowPlate${n}`]) === "1",
      crowded: num(a[`crowded${n}`]),
    }))
    .filter((bus) => bus.min !== null);
  return {
    routeId: str(a.routeId),
    name: str(a.routeName),
    dest: str(a.routeDestName),
    typeCd: str(a.routeTypeCd),
    flag: str(a.flag).toUpperCase(),
    buses,
  };
}

const mapStop = (s) => ({
  id: str(s.stationId),
  seq: num(s.stationSeq),
  name: str(s.stationName),
  mobileNo: mobileNo(s.mobileNo),
  turn: str(s.turnYn).toUpperCase() === "Y",
});

const mapBus = (b) => ({
  stationId: str(b.stationId),
  seq: num(b.stationSeq),
  plate: str(b.plateNo),
  seats: nonNegative(b.remainSeatCnt),
  low: str(b.lowPlate) === "1",
  crowded: num(b.crowded),
});

async function searchStations(keyword) {
  const res = await request("stationSearch", { keyword });
  return res.data.map(mapStation).filter((s) => s.id);
}

async function searchRoutes(keyword) {
  const res = await request("routeSearch", { keyword });
  return res.data.map(mapRoute).filter((r) => r.id);
}

async function getNearbyStations(lat, lng) {
  const res = await request("stationAround", { x: lng, y: lat });
  return res.data
    .map(mapStation)
    .filter((s) => s.id)
    .map((s) => ({
      ...s,
      distance: s.distance ?? (s.x !== null && s.y !== null ? distanceMeters(lat, lng, s.y, s.x) : null),
    }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
}

// 도착 예정 버스가 없는 노선도 "운행 정보 없음"으로 보이도록 경유 노선과 합친다.
async function getStationArrivals(stationId) {
  const [arrivals, routes] = await Promise.all([
    request("arrivals", { stationId }),
    request("stationRoutes", { stationId }, STATIC_TTL).catch(() => ({ data: [] })),
  ]);
  const list = arrivals.data.map(mapArrival);
  const known = new Set(list.map((a) => a.routeId));
  for (const route of routes.data.map(mapRoute)) {
    if (route.id && !known.has(route.id)) {
      list.push({ routeId: route.id, name: route.name, dest: route.dest, typeCd: route.typeCd, flag: "", buses: [] });
    }
  }
  return { arrivals: list, fetchedAt: arrivals.fetchedAt, cached: arrivals.cached };
}

// 공유 링크로 바로 들어오면 이름을 모르므로 경유 노선의 정류소 목록에서 찾는다.
async function findStationMeta(stationId) {
  const routes = await request("stationRoutes", { stationId }, STATIC_TTL);
  const routeId = str(routes.data[0]?.routeId);
  if (!routeId) return null;
  const stops = await getRouteStops(routeId);
  const stop = stops.find((s) => s.id === stationId);
  return stop ? { id: stop.id, name: stop.name, mobileNo: stop.mobileNo } : null;
}

async function getRouteInfo(routeId) {
  const res = await request("routeInfo", { routeId }, STATIC_TTL);
  return res.data[0] ? mapRoute(res.data[0]) : null;
}

async function getRouteStops(routeId) {
  const res = await request("routeStations", { routeId }, STATIC_TTL);
  return res.data.map(mapStop).sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0));
}

async function getBusLocations(routeId) {
  const res = await request("busLocations", { routeId });
  return { buses: res.data.map(mapBus), fetchedAt: res.fetchedAt, cached: res.cached };
}

return {
  BASE_URL,
  ENDPOINTS,
  setServiceKey,
  useServerProxy,
  ApiError,
  maskUrl,
  toArray,
  searchStations,
  searchRoutes,
  getNearbyStations,
  getStationArrivals,
  findStationMeta,
  getRouteInfo,
  getRouteStops,
  getBusLocations,
};
})();
