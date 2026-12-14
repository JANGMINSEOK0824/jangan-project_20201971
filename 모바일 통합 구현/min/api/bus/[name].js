"use strict";
// 경기버스 API 연결: /api/bus/arrivals?stationId=... (인증키: 환경변수 BUS_SERVICE_KEY)
const { sendJson, pickParams, readKey, fetchUpstream } = require("../_lib.js");

const BASE_URL = "https://apis.data.go.kr/6410000";
const ENDPOINTS = {
  stationSearch: { path: "/busstationservice/v2/getBusStationListv2", params: ["keyword"], cache: 3600 },
  stationAround: { path: "/busstationservice/v2/getBusStationAroundListv2", params: ["x", "y"], cache: 3600 },
  stationRoutes: { path: "/busstationservice/v2/getBusStationViaRouteListv2", params: ["stationId"], cache: 3600 },
  arrivals: { path: "/busarrivalservice/v2/getBusArrivalListv2", params: ["stationId"], cache: 15 },
  routeSearch: { path: "/busrouteservice/v2/getBusRouteListv2", params: ["keyword"], cache: 3600 },
  routeInfo: { path: "/busrouteservice/v2/getBusRouteInfoItemv2", params: ["routeId"], cache: 3600 },
  routeStations: { path: "/busrouteservice/v2/getBusRouteStationListv2", params: ["routeId"], cache: 3600 },
  busLocations: { path: "/buslocationservice/v2/getBusLocationListv2", params: ["routeId"], cache: 15 },
};

module.exports = async (req, res) => {
  if (req.method !== "GET") return sendJson(res, 405, { message: "지원하지 않는 요청 방식이에요." });
  const name = String(req.query.name);
  const endpoint = Object.hasOwn(ENDPOINTS, name) ? ENDPOINTS[name] : null;
  if (!endpoint) return sendJson(res, 404, { message: "지원하지 않는 버스 정보예요." });
  const key = readKey("BUS_SERVICE_KEY");
  if (!key) return sendJson(res, 503, { message: "서버에 버스 인증키가 설정되지 않았어요." });

  const params = pickParams(req.query, endpoint.params);
  if ([...params.keys()].length !== endpoint.params.length) return sendJson(res, 400, { message: "요청 조건이 올바르지 않아요." });
  params.set("serviceKey", key);
  params.set("format", "json");

  try {
    const upstream = await fetchUpstream(`${BASE_URL}${endpoint.path}?${params}`, key);
    const code = String(upstream.data?.response?.msgHeader?.resultCode ?? "");
    const good = upstream.ok && (code === "0" || code === "4"); // 0: 정상, 4: 결과 없음
    sendJson(res, upstream.status, upstream.text, good ? endpoint.cache : 0);
  } catch {
    sendJson(res, 502, { message: "버스 정보 서버에 연결할 수 없어요." });
  }
};
