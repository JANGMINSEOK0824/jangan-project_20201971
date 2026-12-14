"use strict";
// 영화 API 연결: /api/movie?source=kobis|tmdb&path=/... (인증키: KOBIS_API_KEY, TMDB_API_KEY)
const { sendJson, pickParams, readKey, fetchUpstream } = require("./_lib.js");

const SOURCES = {
  kobis: {
    baseUrl: "https://www.kobis.or.kr/kobisopenapi/webservice/rest",
    env: "KOBIS_API_KEY",
    keyParam: "key",
    paths: /^\/(boxoffice\/searchDailyBoxOfficeList|movie\/searchMovieInfo)\.json$/,
    params: ["targetDt", "movieCd"],
  },
  tmdb: {
    baseUrl: "https://api.themoviedb.org/3",
    env: "TMDB_API_KEY",
    keyParam: "api_key",
    paths: /^\/(search\/movie|movie\/upcoming|movie\/\d{1,10})$/,
    params: ["language", "query", "region", "include_adult", "primary_release_year", "append_to_response", "include_video_language", "page"],
  },
};
const CACHE_SECONDS = 3600;

module.exports = async (req, res) => {
  if (req.method !== "GET") return sendJson(res, 405, { message: "지원하지 않는 요청 방식이에요." });
  const name = String(req.query.source);
  const source = Object.hasOwn(SOURCES, name) ? SOURCES[name] : null;
  const path = String(req.query.path);
  if (!source || !source.paths.test(path)) return sendJson(res, 404, { message: "지원하지 않는 영화 정보예요." });
  const key = readKey(source.env);
  if (!key) return sendJson(res, 503, { message: "서버에 영화 인증키가 설정되지 않았어요." });

  const params = pickParams(req.query, source.params);
  params.set(source.keyParam, key);

  try {
    const upstream = await fetchUpstream(`${source.baseUrl}${path}?${params}`, key);
    if (!upstream.data) return sendJson(res, 502, { message: "영화 정보 응답을 읽지 못했어요." });
    const empty = upstream.data.boxOfficeResult?.dailyBoxOfficeList?.length === 0; // 아직 집계 전이면 저장하지 않는다.
    const good = upstream.ok && !upstream.data.faultInfo && !empty;
    sendJson(res, upstream.status, upstream.text, good ? CACHE_SECONDS : 0);
  } catch {
    sendJson(res, 502, { message: "영화 정보 서버에 연결할 수 없어요." });
  }
};
