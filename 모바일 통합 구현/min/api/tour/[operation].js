"use strict";
// 온길 관광정보 연결: /api/tour/areaBasedList2?... (인증키: 환경변수 TOURAPI_SERVICE_KEY)
// 내 컴퓨터에서 쓰는 14rd-real/server/server.js와 같은 형식으로 응답한다.
const { sendJson, pickParams, readKey, fetchUpstream } = require("../_lib.js");

const BASE_URL = "https://apis.data.go.kr/B551011/KorService2";
const OPERATIONS = new Set([
  "areaBasedList2", "locationBasedList2", "searchKeyword2", "searchFestival2",
  "searchStay2", "detailCommon2", "detailIntro2", "detailInfo2", "detailImage2",
  "detailPetTour2", "ldongCode2", "lclsSystmCode2",
]);
const PARAMS = [
  "numOfRows", "pageNo", "arrange", "contentTypeId", "contentId", "keyword",
  "lDongRegnCd", "lDongSignguCd", "lDongListYn", "lclsSystm1", "lclsSystm2", "lclsSystm3", "lclsSystmListYn",
  "mapX", "mapY", "radius", "eventStartDate", "eventEndDate", "imageYN", "areaCode", "sigunguCode",
];
const CACHE_SECONDS = 1800;

module.exports = async (req, res) => {
  if (req.method !== "GET") return sendJson(res, 405, { code: "PARAM", message: "지원하지 않는 요청 방식이에요." });
  const operation = String(req.query.operation);
  if (!OPERATIONS.has(operation)) return sendJson(res, 404, { code: "PARAM", message: "지원하지 않는 관광정보 조회 기능이에요." });
  const key = readKey("TOURAPI_SERVICE_KEY");
  if (!key) return sendJson(res, 503, { code: "NO_KEY", message: "서버에 관광정보 인증키가 설정되지 않았어요." });

  const params = pickParams(req.query, PARAMS);
  if (Number(params.get("numOfRows")) > 100) params.set("numOfRows", "100");
  params.set("serviceKey", key);
  params.set("MobileOS", "ETC");
  params.set("MobileApp", "Ongil");
  params.set("_type", "json");

  let upstream;
  try {
    upstream = await fetchUpstream(`${BASE_URL}/${operation}?${params}`, key);
  } catch {
    return sendJson(res, 502, { code: "NETWORK", message: "관광정보 서버에 연결할 수 없어요." });
  }
  if (upstream.status === 429 || /LIMITED_NUMBER_OF_SERVICE_REQUESTS/.test(upstream.text)) {
    return sendJson(res, 429, { code: "LIMIT", message: "오늘의 호출 횟수를 모두 사용했어요." });
  }
  if (upstream.status === 401 || upstream.status === 403 || /SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED/.test(upstream.text)) {
    return sendJson(res, 401, { code: "KEY_INVALID", message: "인증키를 확인해 주세요." });
  }
  const header = upstream.data?.response?.header;
  if (!upstream.ok || !header) {
    return sendJson(res, 502, { code: "SERVER", message: "관광정보 서버 응답 형식이 올바르지 않아요." });
  }
  const code = String(header.resultCode || "");
  if (code === "03") return sendJson(res, 200, { items: [], totalCount: 0, pageNo: 1, numOfRows: 0 }, CACHE_SECONDS);
  if (code !== "0000") {
    const wrongParam = code === "10" || code === "11";
    return sendJson(res, wrongParam ? 400 : 502, {
      code: wrongParam ? "PARAM" : "SERVER",
      message: wrongParam ? "요청 조건이 올바르지 않아요." : "관광정보 서버에서 오류가 발생했어요.",
      detail: code,
    });
  }
  const body = upstream.data.response.body || {};
  const item = body.items && body.items.item;
  const items = !item ? [] : Array.isArray(item) ? item : [item];
  sendJson(res, 200, {
    items,
    totalCount: Number(body.totalCount) || 0,
    pageNo: Number(body.pageNo) || 1,
    numOfRows: Number(body.numOfRows) || items.length,
  }, CACHE_SECONDS);
};
