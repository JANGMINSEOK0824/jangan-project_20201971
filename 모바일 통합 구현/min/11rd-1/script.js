/* ==========================================================
   CINEMA ON - script.js
   구역: 1. 설정  2. API  3. 캐시  4. 시뮬레이션 데이터
        5. 상태 관리  6. 라우터  7. 화면 렌더링  8. 이벤트
   ========================================================== */

'use strict';


/* ==========================================================
   1. 설정
   ========================================================== */

// API 키는 config.js에서 읽음 (config.example.js 참고)
const KOBIS_API_KEY = window.CINEMA_KEYS?.KOBIS ?? '';
const TMDB_API_KEY = window.CINEMA_KEYS?.TMDB ?? '';

// 키 파일이 없는 https 사이트(Vercel)에서는 키를 숨긴 서버 기능(/api/movie)을 거쳐 요청
const USE_SERVER_API = !window.CINEMA_KEYS && location.protocol === 'https:';

// 앱 전체 설정값
const CONFIG = {
  KOBIS_BASE_URL: 'https://www.kobis.or.kr/kobisopenapi/webservice/rest',
  TMDB_BASE_URL: 'https://api.themoviedb.org/3',
  TMDB_POSTER_URL: 'https://image.tmdb.org/t/p/w500',
  TMDB_BACKDROP_URL: 'https://image.tmdb.org/t/p/original',
  TMDB_LANGUAGE: 'ko-KR',
  TMDB_REGION: 'KR',
  TMDB_VIDEO_LANGUAGES: 'ko,en',      // 예고편은 한국어 → 영어 순으로 찾음
  YOUTUBE_EMBED_URL: 'https://www.youtube-nocookie.com/embed/',
  REQUEST_TIMEOUT_MS: 10000,          // API 응답 대기 최대 시간
  BOX_OFFICE_LOOKBACK_DAYS: 3,        // 어제 데이터가 비어 있으면 최대 며칠 전까지 확인할지
  UPCOMING_PAGES: 2,                  // 상영예정작을 몇 페이지까지 불러올지
  UPCOMING_LIMIT: 10,                 // 상영예정작 표시 개수
  SEARCH_RESULT_LIMIT: 8,             // 검색 결과 최대 개수
  CACHE_VERSION: 1,                   // 저장 데이터 구조가 바뀌면 숫자를 올려 옛 캐시 무시
  CLEANUP_MINUTES: 20,                // 상영 사이 정리시간(분)
  BOOKING_DAYS: 14,                   // 예매 가능 날짜 수
  SEAT_ROWS: 10,                      // 좌석 행 수
  SEAT_COLUMNS: 14,                   // 좌석 열 수
  PAYMENT_TIME_LIMIT_SEC: 600,        // 결제 제한시간 10분
  TOAST_DURATION_MS: 2500,            // 토스트 표시 시간
};

// 가격 (원)
const PRICES = {
  adult: 15000,
  teen: 12000,
  senior: 7000,
  specialHallExtra: 5000,
};

// 관람등급 표시 정보 (KOBIS 등급 문자열 → 이 키로 변환해서 사용)
const RATING_LABELS = {
  all: { text: 'ALL', name: '전체관람가' },
  12:  { text: '12',  name: '12세이상관람가' },
  15:  { text: '15',  name: '15세이상관람가' },
  19:  { text: '19',  name: '청소년관람불가' },
};

// 브라우저 저장소 키 이름
const STORAGE_KEYS = {
  movieCache: 'cinemaon:movie-cache',     // localStorage: API 캐시
  reservations: 'cinemaon:reservations',  // localStorage: 예매 내역
  bookingDraft: 'cinemaon:booking-draft', // sessionStorage: 진행 중인 예매
};


/* ==========================================================
   2. API
   ========================================================== */

// --- 키 확인 ---

// 키가 아직 입력되지 않았는지 확인
function isApiKeyMissing(apiKey) {
  return !apiKey || apiKey.trim() === '' || apiKey.startsWith('여기에_');
}

// 입력되지 않은 API 키 이름 목록
function getMissingApiKeyNames() {
  if (USE_SERVER_API) return [];
  const missingNames = [];
  if (isApiKeyMissing(KOBIS_API_KEY)) missingNames.push('KOBIS_API_KEY');
  if (isApiKeyMissing(TMDB_API_KEY)) missingNames.push('TMDB_API_KEY');
  return missingNames;
}

// --- 공통 요청 ---

// 오류에 종류(code)를 붙여서 만듦 → 화면에서 쉬운 문장으로 바꿀 때 사용
function createApiError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// 주소 + 쿼리 문자열 만들기
function buildUrl(baseUrl, path, params) {
  return `${baseUrl}${path}?${new URLSearchParams(params)}`;
}

// 제한시간이 있는 JSON 요청
async function fetchJson(url) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw createApiError(`HTTP_${response.status}`, `서버 응답 오류 (${response.status})`);
    }
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw createApiError('TIMEOUT', '응답 시간이 초과되었어요.');
    if (error.code) throw error;
    throw createApiError('NETWORK', '네트워크에 연결할 수 없어요.');
  } finally {
    clearTimeout(timerId);
  }
}

// --- KOBIS ---

async function requestKobis(path, params) {
  const url = USE_SERVER_API
    ? buildUrl('/api/movie', '', { source: 'kobis', path, ...params })
    : buildUrl(CONFIG.KOBIS_BASE_URL, path, { key: KOBIS_API_KEY, ...params });
  const data = await fetchJson(url);
  if (data.faultInfo) {
    throw createApiError('KOBIS_FAULT', data.faultInfo.message || 'KOBIS 요청 오류');
  }
  return data;
}

// 특정 날짜(YYYYMMDD)의 일별 박스오피스
async function fetchDailyBoxOffice(targetDate) {
  const data = await requestKobis('/boxoffice/searchDailyBoxOfficeList.json', { targetDt: targetDate });
  return data.boxOfficeResult?.dailyBoxOfficeList ?? [];
}

// 어제부터 거슬러 올라가며 데이터가 있는 가장 최근 박스오피스 찾기 (KOBIS는 전일 기준)
async function fetchLatestDailyBoxOffice() {
  for (let daysAgo = 1; daysAgo <= CONFIG.BOX_OFFICE_LOOKBACK_DAYS; daysAgo += 1) {
    const targetDate = formatYmd(addDays(new Date(), -daysAgo));
    const list = await fetchDailyBoxOffice(targetDate);
    if (list.length > 0) return { baseDate: targetDate, list };
  }
  throw createApiError('EMPTY', '박스오피스 데이터가 아직 집계되지 않았어요.');
}

// 영화 상세 (감독, 배우, 관람등급, 러닝타임, 장르)
async function fetchKobisMovieInfo(movieCode) {
  const data = await requestKobis('/movie/searchMovieInfo.json', { movieCd: movieCode });
  return data.movieInfoResult?.movieInfo ?? null;
}

// --- TMDB ---

function buildTmdbUrl(path, params = {}) {
  if (USE_SERVER_API) {
    return buildUrl('/api/movie', '', { source: 'tmdb', path, language: CONFIG.TMDB_LANGUAGE, ...params });
  }
  return buildUrl(CONFIG.TMDB_BASE_URL, path, {
    api_key: TMDB_API_KEY,
    language: CONFIG.TMDB_LANGUAGE,
    ...params,
  });
}

async function searchTmdbMovies(query, year) {
  const params = { query, region: CONFIG.TMDB_REGION, include_adult: 'false' };
  if (year) params.primary_release_year = year;
  const data = await fetchJson(buildTmdbUrl('/search/movie', params));
  return data.results ?? [];
}

// 비교용 제목 정리 (공백·기호 제거, 소문자)
function normalizeTitle(title) {
  return String(title || '').toLowerCase().replace(/[\s:：\-–·!?.,'"()]/g, '');
}

// 검색 결과 중 제목이 정확히 같은 것을 우선, 없으면 첫 번째
function pickBestTmdbMatch(results, title) {
  if (results.length === 0) return null;
  const targetTitle = normalizeTitle(title);
  const exactMatch = results.find((result) =>
    normalizeTitle(result.title) === targetTitle || normalizeTitle(result.original_title) === targetTitle);
  return exactMatch || results[0];
}

// 제목 + 연도로 찾고, 없으면 연도 없이 다시 찾기
async function findTmdbMovie(title, year) {
  if (!title) return null;
  if (year) {
    const yearResults = await searchTmdbMovies(title, year);
    if (yearResults.length > 0) return pickBestTmdbMatch(yearResults, title);
  }
  return pickBestTmdbMatch(await searchTmdbMovies(title), title);
}

// 포스터·백드롭·줄거리·평점·예고편을 한 번에 (append_to_response)
async function fetchTmdbMovieDetail(tmdbId) {
  return fetchJson(buildTmdbUrl(`/movie/${tmdbId}`, {
    append_to_response: 'videos',
    include_video_language: CONFIG.TMDB_VIDEO_LANGUAGES,
  }));
}

async function fetchTmdbUpcomingPage(page) {
  const data = await fetchJson(buildTmdbUrl('/movie/upcoming', { region: CONFIG.TMDB_REGION, page: String(page) }));
  return data.results ?? [];
}

// 유튜브 영상 중 예고편을 골라 key 반환 (공식 > 한국어 > Trailer 우선)
function pickTrailerKey(videos) {
  const youtubeVideos = (videos?.results ?? []).filter((video) => video.site === 'YouTube');
  const scoreVideo = (video) =>
    (video.type === 'Trailer' ? 4 : video.type === 'Teaser' ? 2 : 0)
    + (video.iso_639_1 === 'ko' ? 2 : 0)
    + (video.official ? 1 : 0);
  const sortedVideos = [...youtubeVideos].sort((a, b) => scoreVideo(b) - scoreVideo(a));
  return sortedVideos[0]?.key ?? null;
}

// --- 데이터 가공 ---

// 관람등급 문자열 → all / 12 / 15 / 19
// (KOBIS: '15세이상관람가' 형태, TMDB 한국 등급: 'All' / '12' / '15' / '18' 형태 모두 처리)
function mapRatingGrade(gradeName) {
  const text = String(gradeName || '');
  if (!text) return null;
  if (text.includes('전체') || text.toLowerCase() === 'all') return 'all';
  if (text.includes('12')) return '12';
  if (text.includes('15')) return '15';
  if (text.includes('청소년') || text.includes('18') || text.includes('19') || text.includes('제한')) return '19';
  return null;
}

function buildImageUrl(baseUrl, path) {
  return path ? `${baseUrl}${path}` : null;
}

// 박스오피스 항목 + KOBIS 상세 + TMDB 상세 → 화면에서 쓰는 영화 객체 하나
function buildBoxOfficeMovie(boxOfficeItem, kobisInfo, tmdbMovie) {
  const latestAudit = kobisInfo?.audits?.[kobisInfo.audits.length - 1];
  const kobisGenres = kobisInfo?.genres?.map((genre) => genre.genreNm) ?? [];
  const tmdbGenres = tmdbMovie?.genres?.map((genre) => genre.name) ?? [];
  return {
    id: boxOfficeItem.movieCd,
    source: 'kobis',
    rank: Number(boxOfficeItem.rank),
    isNew: boxOfficeItem.rankOldAndNew === 'NEW',
    title: boxOfficeItem.movieNm,
    titleEn: kobisInfo?.movieNmEn || tmdbMovie?.original_title || '',
    openDate: boxOfficeItem.openDt || '',
    audienceAccumulated: Number(boxOfficeItem.audiAcc) || 0,
    runtime: Number(kobisInfo?.showTm) || tmdbMovie?.runtime || null,
    genres: kobisGenres.length > 0 ? kobisGenres : tmdbGenres,
    nations: kobisInfo?.nations?.map((nation) => nation.nationNm) ?? [],
    directors: kobisInfo?.directors?.map((person) => person.peopleNm) ?? [],
    actors: (kobisInfo?.actors ?? []).slice(0, 10).map((person) => ({ name: person.peopleNm, role: person.cast })),
    ratingName: latestAudit?.watchGradeNm || '',
    rating: mapRatingGrade(latestAudit?.watchGradeNm),
    tmdbId: tmdbMovie?.id ?? null,
    posterUrl: buildImageUrl(CONFIG.TMDB_POSTER_URL, tmdbMovie?.poster_path),
    backdropUrl: buildImageUrl(CONFIG.TMDB_BACKDROP_URL, tmdbMovie?.backdrop_path),
    overview: tmdbMovie?.overview || '',
    tagline: tmdbMovie?.tagline || '',
    voteAverage: tmdbMovie?.vote_average || 0,
    trailerKey: pickTrailerKey(tmdbMovie?.videos),
  };
}

// TMDB 상영예정작 → 화면에서 쓰는 영화 객체
function buildUpcomingMovie(tmdbMovie) {
  return {
    id: `tmdb-${tmdbMovie.id}`,
    source: 'tmdb',
    title: tmdbMovie.title,
    titleEn: tmdbMovie.original_title || '',
    openDate: tmdbMovie.release_date || '',
    rating: null,
    tmdbId: tmdbMovie.id,
    posterUrl: buildImageUrl(CONFIG.TMDB_POSTER_URL, tmdbMovie.poster_path),
    backdropUrl: buildImageUrl(CONFIG.TMDB_BACKDROP_URL, tmdbMovie.backdrop_path),
    overview: tmdbMovie.overview || '',
    voteAverage: tmdbMovie.vote_average || 0,
    trailerKey: null, // 상세 화면(3단계)에서 필요할 때 불러옴
  };
}

// 박스오피스 한 편: KOBIS 상세와 TMDB 검색을 동시에(병렬) 요청
// (KOBIS 상세를 이미 받아둔 경우 knownKobisInfo 로 넘기면 다시 요청하지 않음)
async function enrichBoxOfficeItem(boxOfficeItem, knownKobisInfo = null) {
  const openYear = (boxOfficeItem.openDt || '').slice(0, 4);
  const [kobisInfo, firstMatch] = await Promise.all([
    knownKobisInfo || fetchKobisMovieInfo(boxOfficeItem.movieCd).catch(() => null),
    findTmdbMovie(boxOfficeItem.movieNm, openYear).catch(() => null),
  ]);
  // 한글 제목으로 못 찾으면 영문 제목 + 제작연도로 한 번 더
  const tmdbMatch = firstMatch
    || await findTmdbMovie(kobisInfo?.movieNmEn, kobisInfo?.prdtYear).catch(() => null);
  // 상세 요청이 실패하면 검색 결과만이라도 사용
  const tmdbMovie = tmdbMatch
    ? await fetchTmdbMovieDetail(tmdbMatch.id).catch(() => tmdbMatch)
    : null;
  return buildBoxOfficeMovie(boxOfficeItem, kobisInfo, tmdbMovie);
}

// 박스오피스 TOP 10 전체 (10편을 Promise.all 로 병렬 처리)
async function fetchBoxOfficeMovies() {
  const { baseDate, list } = await fetchLatestDailyBoxOffice();
  const movies = await Promise.all(list.map(enrichBoxOfficeItem));
  return { baseDate, movies };
}

// 상영예정작 (오늘 이후 개봉, 가까운 순)
async function fetchUpcomingMovies() {
  const pageNumbers = Array.from({ length: CONFIG.UPCOMING_PAGES }, (_, index) => index + 1);
  const pages = await Promise.all(pageNumbers.map(fetchTmdbUpcomingPage));
  const todayIso = formatIsoDate(new Date());
  const uniqueMovies = new Map();
  pages.flat().forEach((movie) => uniqueMovies.set(movie.id, movie));
  return [...uniqueMovies.values()]
    .filter((movie) => movie.release_date && movie.release_date >= todayIso)
    .sort((a, b) => a.release_date.localeCompare(b.release_date))
    .slice(0, CONFIG.UPCOMING_LIMIT)
    .map(buildUpcomingMovie);
}

// --- 영화 상세 (3단계) ---

// TMDB 상세 응답에서 한국 개봉일·관람등급 찾기
function findKoreanRelease(tmdbDetail) {
  const koreaRelease = tmdbDetail.release_dates?.results?.find((result) => result.iso_3166_1 === 'KR');
  const releaseEntries = koreaRelease?.release_dates ?? [];
  return {
    certification: releaseEntries.map((entry) => entry.certification).find(Boolean) || '',
    releaseDate: releaseEntries[0]?.release_date?.slice(0, 10) || '',
  };
}

// TMDB 상세(credits·release_dates 포함) → 화면용 영화 객체 (상영예정작용)
function buildTmdbDetailMovie(tmdbDetail) {
  const koreanRelease = findKoreanRelease(tmdbDetail);
  const rating = mapRatingGrade(koreanRelease.certification);
  return {
    ...buildUpcomingMovie(tmdbDetail),
    openDate: koreanRelease.releaseDate || tmdbDetail.release_date || '',
    runtime: tmdbDetail.runtime || null,
    genres: tmdbDetail.genres?.map((genre) => genre.name) ?? [],
    nations: tmdbDetail.production_countries?.map((country) => country.name) ?? [],
    directors: (tmdbDetail.credits?.crew ?? []).filter((person) => person.job === 'Director').map((person) => person.name),
    actors: (tmdbDetail.credits?.cast ?? []).slice(0, 10).map((person) => ({ name: person.name, role: person.character })),
    rating,
    ratingName: RATING_LABELS[rating]?.name || '',
    tagline: tmdbDetail.tagline || '',
    trailerKey: pickTrailerKey(tmdbDetail.videos),
  };
}

// 상영예정작 상세: 감독·출연·등급·예고편을 한 번에
async function fetchTmdbOnlyMovieDetail(tmdbId) {
  const tmdbDetail = await fetchJson(buildTmdbUrl(`/movie/${tmdbId}`, {
    append_to_response: 'videos,credits,release_dates',
    include_video_language: CONFIG.TMDB_VIDEO_LANGUAGES,
  }));
  return buildTmdbDetailMovie(tmdbDetail);
}

// 박스오피스에 없는 KOBIS 영화 코드(주소 직접 입력 등): KOBIS 상세 → TMDB 매칭
async function fetchKobisOnlyMovieDetail(movieCode) {
  const kobisInfo = await fetchKobisMovieInfo(movieCode);
  if (!kobisInfo || !kobisInfo.movieNm) throw createApiError('NOT_FOUND', '영화 정보를 찾을 수 없어요.');
  const pseudoBoxOfficeItem = { movieCd: kobisInfo.movieCd, movieNm: kobisInfo.movieNm, openDt: kobisInfo.openDt, rank: '0', audiAcc: '0' };
  return enrichBoxOfficeItem(pseudoBoxOfficeItem, kobisInfo);
}

// 영화 ID 종류에 맞는 상세 불러오기
function fetchMovieDetailById(movieId) {
  if (movieId.startsWith('tmdb-')) return fetchTmdbOnlyMovieDetail(movieId.slice(5));
  if (/^\d+$/.test(movieId)) return fetchKobisOnlyMovieDetail(movieId);
  return Promise.reject(createApiError('NOT_FOUND', '잘못된 영화 주소예요.'));
}

// 오류 → 사용자용 쉬운 문장
function getFriendlyErrorMessage(error) {
  switch (error?.code) {
    case 'NOT_FOUND':   return error.message;
    case 'HTTP_404':    return '영화 정보를 찾을 수 없어요.';
    case 'NETWORK':     return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    case 'TIMEOUT':     return '서버 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.';
    case 'HTTP_401':    return 'API 키가 올바르지 않아요. config.js의 키를 확인해 주세요.';
    case 'KOBIS_FAULT': return `KOBIS 오류: ${error.message} (KOBIS 키를 확인해 주세요)`;
    case 'EMPTY':       return error.message;
    default:            return '잠시 후 다시 시도해 주세요.';
  }
}


/* ==========================================================
   3. 캐시 (브라우저 저장소)
   - 시크릿 모드 등에서 저장소가 막혀도 앱이 멈추지 않게 try/catch
   ========================================================== */

function readStorage(storage, key, fallbackValue) {
  try {
    const savedText = storage.getItem(key);
    return savedText ? JSON.parse(savedText) : fallbackValue;
  } catch (error) {
    return fallbackValue;
  }
}

function writeStorage(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

function removeStorage(storage, key) {
  try {
    storage.removeItem(key);
  } catch (error) {
    // 저장소를 쓸 수 없는 환경이면 무시
  }
}

// 저장된 영화 데이터 (구조 버전이 다르면 없는 것으로 취급)
function readMovieCache() {
  const cache = readStorage(localStorage, STORAGE_KEYS.movieCache, null);
  return cache && cache.version === CONFIG.CACHE_VERSION ? cache : null;
}

// 오늘 저장했고, 일부 실패 없이 완전한 데이터인지
function isFreshMovieCache(cache) {
  return Boolean(cache) && cache.cachedOn === formatYmd(new Date()) && !cache.upcomingFailed;
}

function saveMovieCache(movieData) {
  writeStorage(localStorage, STORAGE_KEYS.movieCache, {
    ...movieData,
    version: CONFIG.CACHE_VERSION,
    cachedOn: formatYmd(new Date()),
  });
}


/* ==========================================================
   4. 시뮬레이션 데이터 (공개 API가 없는 부분)
   ========================================================== */

// 극장 8곳 (서울/경기/부산) - 특별관 보유 여부 포함
const THEATERS = [
  { id: 'gangnam',   name: '강남',     region: '서울', halls: { imax: true,  fourDx: true,  recliner: true  } },
  { id: 'yongsan',   name: '용산',     region: '서울', halls: { imax: true,  fourDx: true,  recliner: false } },
  { id: 'hongdae',   name: '홍대',     region: '서울', halls: { imax: false, fourDx: false, recliner: true  } },
  { id: 'jamsil',    name: '잠실',     region: '서울', halls: { imax: false, fourDx: true,  recliner: true  } },
  { id: 'pangyo',    name: '판교',     region: '경기', halls: { imax: true,  fourDx: false, recliner: true  } },
  { id: 'ilsan',     name: '일산',     region: '경기', halls: { imax: false, fourDx: false, recliner: false } },
  { id: 'centum',    name: '센텀시티', region: '부산', halls: { imax: true,  fourDx: true,  recliner: true  } },
  { id: 'seomyeon',  name: '서면',     region: '부산', halls: { imax: false, fourDx: false, recliner: true  } },
];

// 극장 지역 탭 순서
const THEATER_REGIONS = ['서울', '경기', '부산'];


/* ==========================================================
   5. 상태 관리
   ========================================================== */

// 앱 전역 상태 (메모리)
const appState = {
  currentRoute: null,          // 현재 화면 { route, params }
  movieDataStatus: 'idle',     // idle | loading | ready | stale(저장된 옛 데이터) | error | no-key
  movieDataError: null,        // 마지막 오류
  movies: [],                  // 박스오피스 TOP 10
  upcomingMovies: [],          // 상영예정작
  upcomingFailed: false,       // 상영예정작만 실패했는지
  baseDate: null,              // 박스오피스 기준일 YYYYMMDD
  cachedOn: null,              // 데이터를 저장한 날 YYYYMMDD
  homeTab: 'chart',            // 메인 탭: chart | upcoming
  openModal: null,             // 열려 있는 모달 { element, opener }
  movieDetails: new Map(),     // 상세에서 추가로 불러온 영화 { status: loading|ready|error, movie, error }
};

// 상세 화면에서 쓸 영화 상태 찾기 (필요하면 불러오기 시작)
// 반환: { status: 'waiting' | 'loading' | 'ready' | 'error' | 'no-key', movie, error }
function resolveMovieDetail(movieId) {
  if (appState.movieDataStatus === 'no-key') return { status: 'no-key' };
  if (appState.movieDataStatus === 'idle' || appState.movieDataStatus === 'loading') return { status: 'waiting' };

  // 박스오피스 TOP 10 은 메인에서 받은 데이터에 상세가 모두 들어 있음
  const boxOfficeMovie = appState.movies.find((movie) => movie.id === movieId);
  if (boxOfficeMovie) return { status: 'ready', movie: boxOfficeMovie };

  // 이미 불러왔거나 불러오는 중이면 그 상태 그대로
  if (appState.movieDetails.has(movieId)) return appState.movieDetails.get(movieId);

  // 처음 보는 영화: 불러오기 시작 → 끝나면 지금 보고 있는 화면이면 다시 그림
  const loadingState = { status: 'loading' };
  appState.movieDetails.set(movieId, loadingState);
  fetchMovieDetailById(movieId)
    .then((movie) => appState.movieDetails.set(movieId, { status: 'ready', movie }))
    .catch((error) => appState.movieDetails.set(movieId, { status: 'error', error }))
    .finally(() => {
      const current = appState.currentRoute;
      if (current?.route.name === 'movie' && current.params[0] === movieId) rerenderCurrentRoute();
    });
  return loadingState;
}

// 상영시간표가 있는(= 박스오피스 TOP 10) 영화만 예매 가능
function isMovieBookable(movie) {
  return appState.movies.some((boxOfficeMovie) => boxOfficeMovie.id === movie.id);
}

// 불러온 영화 데이터를 상태에 반영
function applyMovieData(movieData, status) {
  appState.movies = movieData.movies ?? [];
  appState.upcomingMovies = movieData.upcoming ?? [];
  appState.upcomingFailed = Boolean(movieData.upcomingFailed);
  appState.baseDate = movieData.baseDate ?? null;
  appState.cachedOn = movieData.cachedOn ?? formatYmd(new Date());
  appState.movieDataStatus = status;
}

// 박스오피스 + 상영예정작 전체 영화 (중복 제거)
function getAllMovies() {
  const boxOfficeTmdbIds = new Set(appState.movies.map((movie) => movie.tmdbId).filter(Boolean));
  const upcomingOnly = appState.upcomingMovies.filter((movie) => !boxOfficeTmdbIds.has(movie.tmdbId));
  return [...appState.movies, ...upcomingOnly];
}

function findMovieById(movieId) {
  return getAllMovies().find((movie) => movie.id === movieId) ?? null;
}

function isMovieDataUsable() {
  return appState.movieDataStatus === 'ready' || appState.movieDataStatus === 'stale';
}

// 진행 중인 예매의 빈 상태
function createEmptyBookingDraft() {
  return {
    movieId: null,
    theaterId: null,
    date: null,
    showtimeId: null,
    peopleCount: { adult: 0, teen: 0, senior: 0 },
    selectedSeats: [],
    paymentStartedAt: null,
  };
}

// 진행 중인 예매 (새로고침해도 유지되도록 sessionStorage 에서 불러옴)
let bookingDraft = loadBookingDraft();

function loadBookingDraft() {
  const savedDraft = readStorage(sessionStorage, STORAGE_KEYS.bookingDraft, null);
  return savedDraft ? { ...createEmptyBookingDraft(), ...savedDraft } : createEmptyBookingDraft();
}

// 예매 상태 일부를 바꾸고 저장
function updateBookingDraft(changes) {
  bookingDraft = { ...bookingDraft, ...changes };
  writeStorage(sessionStorage, STORAGE_KEYS.bookingDraft, bookingDraft);
}

function resetBookingDraft() {
  bookingDraft = createEmptyBookingDraft();
  removeStorage(sessionStorage, STORAGE_KEYS.bookingDraft);
}

// 영화 데이터 불러오기: 오늘 캐시 → 없으면 API → 실패 시 옛 캐시
async function loadMovieData({ forceRefresh = false } = {}) {
  if (getMissingApiKeyNames().length > 0) {
    appState.movieDataStatus = 'no-key';
    rerenderCurrentRoute();
    return;
  }

  const cache = readMovieCache();
  if (!forceRefresh && isFreshMovieCache(cache)) {
    applyMovieData(cache, 'ready');
    rerenderCurrentRoute();
    return;
  }

  appState.movieDataStatus = 'loading';
  rerenderCurrentRoute();

  // 박스오피스와 상영예정작을 동시에 요청 (한쪽이 실패해도 다른 쪽은 사용)
  const [boxOfficeResult, upcomingResult] = await Promise.allSettled([
    fetchBoxOfficeMovies(),
    fetchUpcomingMovies(),
  ]);

  if (boxOfficeResult.status === 'fulfilled') {
    const movieData = {
      baseDate: boxOfficeResult.value.baseDate,
      movies: boxOfficeResult.value.movies,
      upcoming: upcomingResult.status === 'fulfilled' ? upcomingResult.value : [],
      upcomingFailed: upcomingResult.status === 'rejected',
    };
    saveMovieCache(movieData);
    applyMovieData(movieData, 'ready');
  } else if (cache) {
    applyMovieData(cache, 'stale');
    appState.movieDataError = boxOfficeResult.reason;
  } else {
    appState.movieDataStatus = 'error';
    appState.movieDataError = boxOfficeResult.reason;
  }
  rerenderCurrentRoute();
}


/* ==========================================================
   6. 라우터 (해시 기반)
   ========================================================== */

// 라우트 표: 해시 패턴 → 화면 이름, GNB 강조 메뉴, 렌더 함수
// 새 화면을 추가할 때는 이 배열에 한 줄만 더하면 됩니다
const ROUTES = [
  { name: 'home',     pattern: /^home$/,             nav: 'home',    render: renderHomeView },
  { name: 'movie',    pattern: /^movie\/([^/]+)$/,   nav: 'home',    render: renderMovieView },
  { name: 'booking',  pattern: /^booking$/,          nav: 'booking', render: renderBookingView },
  { name: 'seat',     pattern: /^seat$/,             nav: 'booking', render: renderSeatView },
  { name: 'payment',  pattern: /^payment$/,          nav: 'booking', render: renderPaymentView },
  { name: 'complete', pattern: /^complete$/,         nav: 'booking', render: renderCompleteView },
  { name: 'mypage',   pattern: /^mypage$/,           nav: 'mypage',  render: renderMyPageView },
];

const NOT_FOUND_ROUTE = { name: 'not-found', nav: null, render: renderNotFoundView };

// 현재 주소의 해시(#뒤 글자)를 읽어 라우트와 파라미터를 찾음
function parseCurrentHash() {
  const hashPath = decodeURIComponent(window.location.hash.replace(/^#\/?/, ''));
  const path = hashPath || 'home';
  for (const route of ROUTES) {
    const match = path.match(route.pattern);
    if (match) {
      return { route, params: match.slice(1) };
    }
  }
  return { route: NOT_FOUND_ROUTE, params: [] };
}

// 다른 화면으로 이동
function navigateTo(path) {
  window.location.hash = path;
}

// 해당 화면 section 만 보이고 나머지는 숨김
function showView(viewName) {
  document.querySelectorAll('.view').forEach((viewElement) => {
    viewElement.hidden = viewElement.dataset.view !== viewName;
  });
}

// GNB 에서 현재 메뉴를 강조
function highlightNavMenu(navName) {
  document.querySelectorAll('[data-nav]').forEach((linkElement) => {
    if (linkElement.dataset.nav === navName) {
      linkElement.setAttribute('aria-current', 'page');
    } else {
      linkElement.removeAttribute('aria-current');
    }
  });
}

// 화면 전환 후 스크롤을 맨 위로, 포커스를 새 화면으로 (화면 낭독기 사용자 배려)
function moveFocusToView(viewName) {
  window.scrollTo(0, 0);
  const viewElement = document.querySelector(`[data-view="${viewName}"]`);
  if (viewElement) viewElement.focus({ preventScroll: true });
}

// 주소가 바뀔 때마다 실행되는 라우터 본체
function handleRouteChange() {
  const { route, params } = parseCurrentHash();
  appState.currentRoute = { route, params };
  closeModal();
  hideSearchResults();
  closeMobileSearch();
  document.body.classList.remove('has-booking-bar');
  showView(route.name);
  highlightNavMenu(route.nav);
  route.render(...params);
  moveFocusToView(route.name);
}

// 데이터가 새로 도착했을 때 지금 화면만 다시 그림 (스크롤·포커스는 유지)
function rerenderCurrentRoute() {
  if (!appState.currentRoute) return;
  const { route, params } = appState.currentRoute;
  route.render(...params);
}


/* ==========================================================
   7. 화면 렌더링
   ========================================================== */

// --- 공통 도우미 ---

function setDocumentTitle(pageTitle) {
  document.title = pageTitle ? `${pageTitle} | CINEMA ON` : 'CINEMA ON';
}

// HTML 에 넣을 문자열의 특수문자를 안전하게 변환
function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 화면 아래쪽에 짧은 알림 표시
function showToast(message) {
  const toastArea = document.getElementById('toast-area');
  const toastElement = document.createElement('div');
  toastElement.className = 'toast';
  toastElement.textContent = message;
  toastArea.appendChild(toastElement);
  setTimeout(() => toastElement.remove(), CONFIG.TOAST_DURATION_MS);
}

// --- 날짜·숫자 형식 ---

function padTwoDigits(number) {
  return String(number).padStart(2, '0');
}

// Date → 'YYYYMMDD'
function formatYmd(date) {
  return `${date.getFullYear()}${padTwoDigits(date.getMonth() + 1)}${padTwoDigits(date.getDate())}`;
}

// Date → 'YYYY-MM-DD'
function formatIsoDate(date) {
  return `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}`;
}

function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

// 'YYYYMMDD' 또는 'YYYY-MM-DD' → 로컬 Date
function parseDateText(dateText) {
  const digits = String(dateText || '').replace(/-/g, '');
  if (digits.length !== 8) return null;
  return new Date(Number(digits.slice(0, 4)), Number(digits.slice(4, 6)) - 1, Number(digits.slice(6, 8)));
}

// → '11월 15일'
function formatMonthDay(dateText) {
  const date = parseDateText(dateText);
  return date ? `${date.getMonth() + 1}월 ${date.getDate()}일` : '';
}

// → '11.18'
function formatShortDate(dateText) {
  const date = parseDateText(dateText);
  return date ? `${padTwoDigits(date.getMonth() + 1)}.${padTwoDigits(date.getDate())}` : '';
}

// 개봉일까지 남은 날 → 'D-3' / 'D-DAY'
function getDdayLabel(dateText) {
  const targetDate = parseDateText(dateText);
  if (!targetDate) return '';
  const today = parseDateText(formatYmd(new Date()));
  const daysLeft = Math.round((targetDate - today) / 86400000);
  return daysLeft <= 0 ? 'D-DAY' : `D-${daysLeft}`;
}

// 관객 수 → '294.9만명' / '8,512명'
function formatAudience(count) {
  if (count >= 10000) return `${(count / 10000).toFixed(1).replace(/\.0$/, '')}만명`;
  return `${count.toLocaleString('ko-KR')}명`;
}

function formatVoteAverage(voteAverage) {
  return voteAverage > 0 ? voteAverage.toFixed(1) : '-';
}

// --- 공통 조각 ---

function renderRatingBadge(rating) {
  const label = RATING_LABELS[rating];
  if (!label) return '';
  return `<span class="rating-badge rating-badge--${rating}" role="img" aria-label="${label.name}" title="${label.name}">${label.text}</span>`;
}

function renderFallbackPoster(title) {
  return `<div class="poster-fallback" role="img" aria-label="${escapeHtml(title)} 포스터"><span>${escapeHtml(title)}</span></div>`;
}

// 포스터가 없으면 CSS 기본 포스터
function renderPosterImage(movie) {
  if (!movie.posterUrl) return renderFallbackPoster(movie.title);
  return `<img class="poster__image" src="${escapeHtml(movie.posterUrl)}" alt="${escapeHtml(movie.title)} 포스터" loading="lazy" data-fallback-title="${escapeHtml(movie.title)}" />`;
}

function renderStateBox(title, text, actionHtml = '') {
  return `
    <div class="state-box" role="status">
      <p class="state-box__title">${escapeHtml(title)}</p>
      <p class="state-box__text">${escapeHtml(text)}</p>
      ${actionHtml}
    </div>`;
}

const RETRY_BUTTON_HTML = '<button class="button button--primary" type="button" data-action="retry-movie-data">다시 시도</button>';

// API 키가 비어 있으면 메인 상단에 안내 표시
function renderApiKeyNotice() {
  const noticeElement = document.getElementById('api-key-notice');
  const missingKeyNames = getMissingApiKeyNames();
  if (missingKeyNames.length === 0) {
    noticeElement.hidden = true;
    return;
  }
  const keyListHtml = missingKeyNames.map((name) => `<code>${name}</code>`).join(', ');
  noticeElement.innerHTML = `⚠️ config.js에 API 키를 입력하세요 — ${keyListHtml}`;
  noticeElement.hidden = false;
}

// --- 메인(#home) ---

function renderHomeView() {
  setDocumentTitle('');
  renderApiKeyNotice();
  const status = appState.movieDataStatus;
  const chartSection = document.getElementById('home-chart-section');
  const viewElement = document.getElementById('view-home');
  viewElement.setAttribute('aria-busy', String(status === 'loading' || status === 'idle'));

  if (status === 'no-key') {
    renderHomeHero('');
    chartSection.hidden = true;
    renderHomeStatus(renderStateBox('실시간 박스오피스를 준비 중이에요', 'script.js 맨 위에 KOBIS·TMDB API 키를 입력하면 표시됩니다.'));
    return;
  }
  if (status === 'idle' || status === 'loading') {
    chartSection.hidden = false;
    renderHomeStatus('');
    renderHomeSkeleton();
    return;
  }
  if (status === 'error') {
    renderHomeHero('');
    chartSection.hidden = true;
    renderHomeStatus(renderStateBox('영화 정보를 불러오지 못했어요', getFriendlyErrorMessage(appState.movieDataError), RETRY_BUTTON_HTML));
    return;
  }

  // ready / stale
  chartSection.hidden = false;
  renderHomeStatus(status === 'stale' ? renderStaleNotice() : '');
  renderHomeHero(renderHeroHtml(appState.movies[0]));
  renderMovieChart();
  renderUpcomingList();
  renderHomeTabs();
}

function renderHomeHero(html) {
  document.getElementById('home-hero').innerHTML = html;
}

function renderHomeStatus(html) {
  document.getElementById('home-status').innerHTML = html;
}

// 최신 데이터를 못 받아 저장된 데이터를 보여줄 때 안내
function renderStaleNotice() {
  return `
    <div class="notice notice--warning notice__row" role="status">
      <span>최신 정보를 불러오지 못해 ${escapeHtml(formatMonthDay(appState.cachedOn))}에 저장된 정보를 보여드려요. (${escapeHtml(getFriendlyErrorMessage(appState.movieDataError))})</span>
      ${RETRY_BUTTON_HTML}
    </div>`;
}

function renderHomeSkeleton() {
  renderHomeHero(`
    <div class="hero" aria-hidden="true">
      <div class="container hero__content">
        <div class="hero__inner">
          <div class="skeleton skeleton--badge"></div>
          <div class="skeleton skeleton--title"></div>
          <div class="skeleton skeleton--line"></div>
          <div class="skeleton skeleton--line skeleton--short"></div>
        </div>
      </div>
    </div>`);
  const skeletonCards = Array.from({ length: 5 }, () => `
    <li class="carousel__item" aria-hidden="true">
      <div class="skeleton skeleton--poster"></div>
      <div class="skeleton skeleton--line"></div>
      <div class="skeleton skeleton--line skeleton--short"></div>
    </li>`).join('');
  document.getElementById('chart-track').innerHTML = skeletonCards;
  document.getElementById('home-base-date').textContent = '불러오는 중…';
}

// 히어로 메타 정보: 장르 · 러닝타임 · 누적 관객
function buildHeroMetaText(movie) {
  const parts = [
    movie.genres?.slice(0, 2).join(', '),
    movie.runtime ? `${movie.runtime}분` : '',
    movie.audienceAccumulated ? `누적 ${formatAudience(movie.audienceAccumulated)}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

function renderHeroHtml(movie) {
  if (!movie) return '';
  const backdropHtml = movie.backdropUrl
    ? `<img class="hero__image" src="${escapeHtml(movie.backdropUrl)}" alt="" fetchpriority="high" />`
    : '';
  const trailerButtonHtml = movie.trailerKey
    ? `<button class="button button--ghost" type="button" data-action="play-trailer" data-trailer-key="${escapeHtml(movie.trailerKey)}" data-title="${escapeHtml(movie.title)}">▶ 예고편</button>`
    : '';
  return `
    <div class="hero">
      <div class="hero__backdrop ${movie.backdropUrl ? '' : 'hero__backdrop--fallback'}">${backdropHtml}</div>
      <div class="hero__shade"></div>
      <div class="container hero__content">
        <div class="hero__inner">
          <p class="hero__eyebrow">
            <span class="badge badge--accent">박스오피스 1위</span>
            <span class="num">${escapeHtml(formatMonthDay(appState.baseDate))} 기준</span>
          </p>
          <h2 class="hero__title">${renderRatingBadge(movie.rating)}<span>${escapeHtml(movie.title)}</span></h2>
          <p class="hero__meta num">${escapeHtml(buildHeroMetaText(movie))}</p>
          ${movie.overview ? `<p class="hero__overview">${escapeHtml(movie.overview)}</p>` : ''}
          <div class="hero__actions">
            <button class="button button--primary" type="button" data-action="book-movie" data-movie-id="${escapeHtml(movie.id)}">예매하기</button>
            ${trailerButtonHtml}
            <a class="button button--ghost" href="#movie/${encodeURIComponent(movie.id)}">상세정보</a>
          </div>
        </div>
      </div>
    </div>`;
}

// 무비차트 카드 1장
function renderChartCard(movie) {
  const movieId = escapeHtml(movie.id);
  const detailHref = `#movie/${encodeURIComponent(movie.id)}`;
  return `
    <li class="carousel__item">
      <article class="movie-card">
        <div class="poster">
          ${renderPosterImage(movie)}
          <span class="movie-card__rank num" aria-hidden="true">${movie.rank}</span>
          ${movie.isNew ? '<span class="badge badge--accent poster__badge">NEW</span>' : ''}
          <div class="movie-card__overlay">
            <button class="button button--primary" type="button" data-action="book-movie" data-movie-id="${movieId}">예매하기</button>
            <a class="button button--ghost" href="${detailHref}">상세정보</a>
          </div>
        </div>
        <div class="movie-card__body">
          <h3 class="movie-card__title">
            ${renderRatingBadge(movie.rating)}
            <a class="movie-card__title-link" href="${detailHref}"><span class="visually-hidden">${movie.rank}위 </span>${escapeHtml(movie.title)}</a>
          </h3>
          <p class="movie-card__meta num">
            <span><span aria-hidden="true">★</span><span class="visually-hidden">평점</span> ${formatVoteAverage(movie.voteAverage)}</span>
            <span>누적 ${formatAudience(movie.audienceAccumulated)}</span>
          </p>
          <button class="button button--primary movie-card__mobile-cta" type="button" data-action="book-movie" data-movie-id="${movieId}">예매하기</button>
        </div>
      </article>
    </li>`;
}

// 상영예정작 카드 1장
function renderUpcomingCard(movie) {
  const detailHref = `#movie/${encodeURIComponent(movie.id)}`;
  return `
    <li class="carousel__item">
      <article class="movie-card">
        <div class="poster">
          ${renderPosterImage(movie)}
          <span class="badge badge--accent poster__badge num">${getDdayLabel(movie.openDate)}</span>
          <div class="movie-card__overlay">
            <a class="button button--ghost" href="${detailHref}">상세정보</a>
          </div>
        </div>
        <div class="movie-card__body">
          <h3 class="movie-card__title">
            <a class="movie-card__title-link" href="${detailHref}">${escapeHtml(movie.title)}</a>
          </h3>
          <p class="movie-card__meta num"><span>${formatShortDate(movie.openDate)} 개봉 예정</span></p>
        </div>
      </article>
    </li>`;
}

function renderMovieChart() {
  const track = document.getElementById('chart-track');
  track.innerHTML = appState.movies.map(renderChartCard).join('');
  resetCarouselPosition(track);
}

function renderUpcomingList() {
  const track = document.getElementById('upcoming-track');
  if (appState.upcomingFailed) {
    track.innerHTML = `<li class="carousel__message">${renderStateBox('상영예정작을 불러오지 못했어요', '잠시 후 다시 시도해 주세요.', RETRY_BUTTON_HTML)}</li>`;
  } else if (appState.upcomingMovies.length === 0) {
    track.innerHTML = `<li class="carousel__message">${renderStateBox('예정된 개봉작이 없어요', 'TMDB에 등록된 국내 개봉 예정작이 없습니다.')}</li>`;
  } else {
    track.innerHTML = appState.upcomingMovies.map(renderUpcomingCard).join('');
  }
  resetCarouselPosition(track);
}

// 탭 선택 상태·패널·기준일 문구 반영
function renderHomeTabs() {
  const isChartTab = appState.homeTab === 'chart';
  document.querySelectorAll('[data-action="switch-home-tab"]').forEach((tabButton) => {
    const isSelected = tabButton.dataset.tab === appState.homeTab;
    tabButton.setAttribute('aria-selected', String(isSelected));
    tabButton.tabIndex = isSelected ? 0 : -1;
  });
  document.getElementById('panel-chart').hidden = !isChartTab;
  document.getElementById('panel-upcoming').hidden = isChartTab;
  document.getElementById('home-base-date').textContent = isChartTab
    ? `${formatMonthDay(appState.baseDate)} 기준 · 일별 박스오피스`
    : '개봉 예정일 기준 · TMDB';
  updateCarouselButtons();
}

// --- 캐러셀 ---

function getActiveCarouselTrack() {
  const activePanel = document.querySelector('#home-chart-section .tab-panel:not([hidden])');
  return activePanel ? activePanel.querySelector('.carousel__track') : null;
}

function scrollActiveCarousel(direction) {
  const track = getActiveCarouselTrack();
  if (!track) return;
  track.scrollBy({ left: direction * track.clientWidth * 0.8 });
}

function resetCarouselPosition(track) {
  track.scrollLeft = 0;
  requestAnimationFrame(updateCarouselButtons);
}

// 끝에 닿으면 이전/다음 버튼 비활성화
function updateCarouselButtons() {
  const track = getActiveCarouselTrack();
  const prevButton = document.querySelector('[data-action="carousel-prev"]');
  const nextButton = document.querySelector('[data-action="carousel-next"]');
  if (!track || !prevButton || !nextButton) return;
  const maxScrollLeft = track.scrollWidth - track.clientWidth;
  prevButton.disabled = track.scrollLeft <= 1;
  nextButton.disabled = track.scrollLeft >= maxScrollLeft - 1;
}

// --- GNB 검색 ---

function searchMoviesByTitle(keyword) {
  const normalizedKeyword = normalizeTitle(keyword);
  if (!normalizedKeyword) return [];
  return getAllMovies()
    .filter((movie) =>
      normalizeTitle(movie.title).includes(normalizedKeyword)
      || normalizeTitle(movie.titleEn).includes(normalizedKeyword))
    .slice(0, CONFIG.SEARCH_RESULT_LIMIT);
}

function buildSearchResultMeta(movie) {
  if (movie.source === 'kobis') return `박스오피스 ${movie.rank}위 · 현재 상영중`;
  return `${formatShortDate(movie.openDate)} 개봉 예정 · ${getDdayLabel(movie.openDate)}`;
}

function renderSearchResults(movies) {
  const resultList = document.getElementById('gnb-search-results');
  resultList.innerHTML = movies.length === 0
    ? '<li class="search-results__empty">일치하는 영화가 없어요 (현재 상영작·상영예정작 기준)</li>'
    : movies.map((movie) => `
        <li>
          <a class="search-results__link" href="#movie/${encodeURIComponent(movie.id)}">
            <span class="poster search-results__thumb">${renderPosterImage(movie)}</span>
            <span>
              <span class="search-results__title">${escapeHtml(movie.title)}</span>
              <span class="search-results__meta num">${escapeHtml(buildSearchResultMeta(movie))}</span>
            </span>
          </a>
        </li>`).join('');
  resultList.hidden = false;
}

function hideSearchResults() {
  const resultList = document.getElementById('gnb-search-results');
  resultList.hidden = true;
  resultList.innerHTML = '';
}

// --- 모달 ---

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, iframe, [tabindex]:not([tabindex="-1"])';

function openModal(modalElement, openerElement) {
  modalElement.hidden = false;
  document.body.classList.add('is-modal-open');
  appState.openModal = { element: modalElement, opener: openerElement };
  const firstFocusable = modalElement.querySelector(FOCUSABLE_SELECTOR);
  if (firstFocusable) firstFocusable.focus();
}

function closeModal() {
  if (!appState.openModal) return;
  const { element, opener } = appState.openModal;
  element.hidden = true;
  document.body.classList.remove('is-modal-open');
  document.getElementById('trailer-frame').innerHTML = ''; // 영상 재생 중지
  appState.openModal = null;
  if (opener && document.contains(opener)) opener.focus();
}

// 모달 안에서만 Tab 포커스가 돌도록
function trapFocusInModal(event) {
  if (!appState.openModal || event.key !== 'Tab') return;
  const focusableElements = [...appState.openModal.element.querySelectorAll(FOCUSABLE_SELECTOR)];
  if (focusableElements.length === 0) return;
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];
  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  } else if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
}

function openTrailerModal(trailerKey, movieTitle, openerElement) {
  document.getElementById('trailer-modal-title').textContent = `${movieTitle} 예고편`;
  document.getElementById('trailer-frame').innerHTML = `
    <iframe src="${CONFIG.YOUTUBE_EMBED_URL}${encodeURIComponent(trailerKey)}?autoplay=1&rel=0"
      title="${escapeHtml(movieTitle)} 예고편"
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen></iframe>`;
  openModal(document.getElementById('trailer-modal'), openerElement);
}

// --- 영화 상세(#movie/:id) ---

function renderMovieView(movieId) {
  const detailState = resolveMovieDetail(movieId);
  const detailElement = document.getElementById('movie-detail');
  document.getElementById('view-movie').setAttribute('aria-busy', String(detailState.status === 'loading' || detailState.status === 'waiting'));

  if (detailState.status === 'ready') {
    setDocumentTitle(detailState.movie.title);
    detailElement.innerHTML = renderMovieDetailHtml(detailState.movie);
    renderMovieBookingBar(detailState.movie);
    return;
  }

  renderMovieBookingBar(null);
  if (detailState.status === 'loading' || detailState.status === 'waiting') {
    setDocumentTitle('영화 상세');
    detailElement.innerHTML = renderMovieDetailSkeleton();
    return;
  }
  setDocumentTitle('영화 상세');
  const errorText = detailState.status === 'no-key'
    ? 'script.js 맨 위에 KOBIS·TMDB API 키를 입력하면 표시됩니다.'
    : getFriendlyErrorMessage(detailState.error);
  // 없는 영화·잘못된 주소는 다시 시도해도 같으므로 버튼을 숨김
  const canRetry = detailState.status === 'error' && !['NOT_FOUND', 'HTTP_404'].includes(detailState.error?.code);
  const retryHtml = canRetry
    ? `<button class="button button--primary" type="button" data-action="retry-movie-detail" data-movie-id="${escapeHtml(movieId)}">다시 시도</button>`
    : '';
  detailElement.innerHTML = `
    <div class="container detail-hero__content">
      <a class="detail-back" href="#home">← 무비차트</a>
      <h1 class="visually-hidden" id="movie-title">영화 상세</h1>
      ${renderStateBox('영화 정보를 불러오지 못했어요', errorText, `<div class="detail-info__actions">${retryHtml}<a class="button" href="#home">무비차트로 가기</a></div>`)}
    </div>`;
}

function renderMovieDetailSkeleton() {
  return `
    <div class="container detail-hero__content" aria-hidden="true">
      <div class="detail-back">← 무비차트</div>
      <div class="detail-hero__grid">
        <div class="skeleton skeleton--poster detail-poster"></div>
        <div class="detail-info">
          <div class="skeleton skeleton--badge"></div>
          <div class="skeleton skeleton--title"></div>
          <div class="skeleton skeleton--line"></div>
          <div class="skeleton skeleton--line skeleton--short"></div>
          <div class="skeleton skeleton--line skeleton--short"></div>
        </div>
      </div>
    </div>
    <h1 class="visually-hidden" id="movie-title">영화 정보를 불러오는 중</h1>`;
}

// 영화 상태 뱃지: 박스오피스 N위 / 개봉 예정 D-n / 상영 정보 없음
function renderMovieStatusHtml(movie) {
  if (isMovieBookable(movie)) {
    return `<span class="badge badge--accent num">박스오피스 ${movie.rank}위</span><span class="num">${escapeHtml(formatMonthDay(appState.baseDate))} 기준</span>`;
  }
  if (movie.source === 'tmdb') {
    return `<span class="badge badge--accent num">${getDdayLabel(movie.openDate)}</span><span>개봉 예정</span>`;
  }
  return '<span class="badge badge--outline">현재 상영 정보 없음</span>';
}

// 'YYYYMMDD' / 'YYYY-MM-DD' → '2026.11.18'
function formatFullDate(dateText) {
  const date = parseDateText(dateText);
  return date ? `${date.getFullYear()}.${padTwoDigits(date.getMonth() + 1)}.${padTwoDigits(date.getDate())}` : '';
}

// 정보 표에 들어갈 항목 (값이 없는 항목은 자동으로 빠짐)
function buildMovieMetaRows(movie) {
  return [
    { label: '개봉', value: formatFullDate(movie.openDate) },
    { label: '장르', value: movie.genres?.join(', ') },
    { label: '러닝타임', value: movie.runtime ? `${movie.runtime}분` : '' },
    { label: '국가', value: movie.nations?.join(', ') },
    { label: '평점', value: movie.voteAverage > 0 ? `★ ${formatVoteAverage(movie.voteAverage)} / 10 (TMDB)` : '' },
    { label: '누적관객', value: movie.audienceAccumulated > 0 ? formatAudience(movie.audienceAccumulated) : '' },
  ].filter((row) => row.value);
}

function renderTrailerButton(movie, className) {
  if (!movie.trailerKey) return '';
  return `<button class="${className}" type="button" data-action="play-trailer" data-trailer-key="${escapeHtml(movie.trailerKey)}" data-title="${escapeHtml(movie.title)}">▶ 예고편</button>`;
}

function renderBookButton(movie, className, label) {
  if (isMovieBookable(movie)) {
    return `<button class="button button--primary ${className}" type="button" data-action="book-movie" data-movie-id="${escapeHtml(movie.id)}">${label}</button>`;
  }
  const disabledLabel = movie.source === 'tmdb' ? '개봉 후 예매 가능' : '상영시간표 없음';
  return `<button class="button ${className}" type="button" disabled>${disabledLabel}</button>`;
}

function renderPeopleHtml(movie) {
  const people = [
    ...(movie.directors ?? []).map((name) => ({ name, role: '감독' })),
    ...(movie.actors ?? []).map((actor) => ({ name: actor.name, role: actor.role ? `${actor.role} 역` : '출연' })),
  ];
  if (people.length === 0) return '<p class="empty-text">감독·출연 정보가 아직 없어요.</p>';
  return `
    <ul class="people-list">
      ${people.map((person) => `
        <li class="people-list__item">
          <span class="people-list__avatar" aria-hidden="true">${escapeHtml(person.name.charAt(0))}</span>
          <span>
            <span class="people-list__name">${escapeHtml(person.name)}</span>
            <span class="people-list__role">${escapeHtml(person.role)}</span>
          </span>
        </li>`).join('')}
    </ul>`;
}

function renderTrailerSectionHtml(movie) {
  if (!movie.trailerKey) return '<p class="empty-text">등록된 예고편이 없어요.</p>';
  const thumbnailUrl = `https://i.ytimg.com/vi/${encodeURIComponent(movie.trailerKey)}/hqdefault.jpg`;
  return `
    <button class="trailer-thumb" type="button" data-action="play-trailer" data-trailer-key="${escapeHtml(movie.trailerKey)}" data-title="${escapeHtml(movie.title)}" aria-label="${escapeHtml(movie.title)} 예고편 재생">
      <img src="${thumbnailUrl}" alt="" loading="lazy" />
      <span class="trailer-thumb__play" aria-hidden="true">▶</span>
    </button>`;
}

function renderMovieDetailHtml(movie) {
  const metaRowsHtml = buildMovieMetaRows(movie)
    .map((row) => `<dt>${row.label}</dt><dd>${escapeHtml(row.value)}</dd>`)
    .join('');
  return `
    <div class="detail-hero">
      <div class="detail-hero__backdrop">
        ${movie.backdropUrl ? `<img class="detail-hero__image" src="${escapeHtml(movie.backdropUrl)}" alt="" />` : ''}
      </div>
      <div class="detail-hero__shade"></div>
      <div class="container detail-hero__content">
        <a class="detail-back" href="#home">← 무비차트</a>
        <div class="detail-hero__grid">
          <div class="poster detail-poster">${renderPosterImage(movie)}</div>
          <div class="detail-info">
            <p class="detail-info__status">${renderMovieStatusHtml(movie)}</p>
            <h1 class="detail-info__title" id="movie-title">${escapeHtml(movie.title)}</h1>
            ${movie.titleEn && movie.titleEn !== movie.title ? `<p class="detail-info__original">${escapeHtml(movie.titleEn)}</p>` : ''}
            <p class="detail-info__rating">${renderRatingBadge(movie.rating)}<span>${escapeHtml(movie.ratingName || '관람등급 정보 없음')}</span></p>
            <dl class="detail-meta num">${metaRowsHtml}</dl>
            <div class="detail-info__actions">
              ${renderBookButton(movie, '', '예매하기')}
              ${renderTrailerButton(movie, 'button button--ghost')}
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="container detail-body">
      <section aria-labelledby="detail-overview-title">
        <h2 class="detail-section__title" id="detail-overview-title">줄거리</h2>
        ${movie.tagline ? `<p class="detail-tagline">${escapeHtml(movie.tagline)}</p>` : ''}
        <p class="detail-overview">${escapeHtml(movie.overview || '줄거리 정보가 아직 없어요.')}</p>
      </section>
      <section aria-labelledby="detail-people-title">
        <h2 class="detail-section__title" id="detail-people-title">감독 · 출연</h2>
        ${renderPeopleHtml(movie)}
      </section>
      <section aria-labelledby="detail-trailer-title">
        <h2 class="detail-section__title" id="detail-trailer-title">예고편</h2>
        ${renderTrailerSectionHtml(movie)}
      </section>
    </div>`;
}

// 하단 고정 "바로 예매" 바
function renderMovieBookingBar(movie) {
  const bookingBar = document.getElementById('movie-booking-bar');
  if (!movie) {
    bookingBar.hidden = true;
    document.body.classList.remove('has-booking-bar');
    return;
  }
  const barMeta = [movie.genres?.slice(0, 2).join(', '), movie.runtime ? `${movie.runtime}분` : ''].filter(Boolean).join(' · ');
  bookingBar.innerHTML = `
    <div class="container booking-bar__inner">
      <div class="booking-bar__info">
        <p class="booking-bar__title">${renderRatingBadge(movie.rating)}<span>${escapeHtml(movie.title)}</span></p>
        <p class="booking-bar__meta num">${escapeHtml(barMeta)}</p>
      </div>
      ${renderBookButton(movie, 'booking-bar__button', '바로 예매')}
    </div>`;
  bookingBar.hidden = false;
  document.body.classList.add('has-booking-bar');
}

// --- 그 밖의 화면 (다음 단계에서 구현) ---

function renderBookingView() {
  setDocumentTitle('빠른 예매');
  const selectedMovie = findMovieById(bookingDraft.movieId);
  const placeholder = document.querySelector('#view-booking .placeholder');
  placeholder.textContent = selectedMovie
    ? `선택된 영화: ${selectedMovie.title} — 4단계에서 극장 / 날짜 / 상영시간 선택이 표시됩니다.`
    : '4단계에서 영화 / 극장 / 날짜 / 상영시간 선택이 표시됩니다.';
}

function renderSeatView() {
  setDocumentTitle('좌석 선택');
}

function renderPaymentView() {
  setDocumentTitle('결제');
}

function renderCompleteView() {
  setDocumentTitle('예매 완료');
}

function renderMyPageView() {
  setDocumentTitle('마이페이지');
}

function renderNotFoundView() {
  setDocumentTitle('페이지를 찾을 수 없음');
}


/* ==========================================================
   8. 이벤트
   ========================================================== */

// 특정 영화로 예매 시작
function startBookingWithMovie(movieId) {
  resetBookingDraft();
  updateBookingDraft({ movieId });
  navigateTo('booking');
}

// 상세 불러오기 실패 → 기록을 지우고 다시 요청
function retryMovieDetail(movieId) {
  appState.movieDetails.delete(movieId);
  rerenderCurrentRoute();
}

function switchHomeTab(tabName) {
  appState.homeTab = tabName;
  renderHomeTabs();
}

// 탭에서 좌우 방향키로 이동 (접근성: WAI-ARIA 탭 패턴)
function handleTabKeydown(event) {
  if (!event.target.matches('[role="tab"]')) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  const tabButtons = [...event.target.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];
  const currentIndex = tabButtons.indexOf(event.target);
  const step = event.key === 'ArrowRight' ? 1 : -1;
  const nextTab = tabButtons[(currentIndex + step + tabButtons.length) % tabButtons.length];
  switchHomeTab(nextTab.dataset.tab);
  nextTab.focus();
}

// 화면 전체 클릭을 한곳에서 처리 (data-action 으로 구분)
function handleDocumentClick(event) {
  const actionElement = event.target.closest('[data-action]');
  if (!event.target.closest('.gnb__search')) hideSearchResults();
  if (!actionElement) return;

  const { action } = actionElement.dataset;
  if (action === 'book-movie') startBookingWithMovie(actionElement.dataset.movieId);
  if (action === 'play-trailer') openTrailerModal(actionElement.dataset.trailerKey, actionElement.dataset.title, actionElement);
  if (action === 'close-modal') closeModal();
  if (action === 'retry-movie-data') loadMovieData({ forceRefresh: true });
  if (action === 'retry-movie-detail') retryMovieDetail(actionElement.dataset.movieId);
  if (action === 'switch-home-tab') switchHomeTab(actionElement.dataset.tab);
  if (action === 'carousel-prev') scrollActiveCarousel(-1);
  if (action === 'carousel-next') scrollActiveCarousel(1);
}

function handleDocumentKeydown(event) {
  if (event.key === 'Escape') {
    closeModal();
    hideSearchResults();
  }
  trapFocusInModal(event);
  handleTabKeydown(event);
}

// 이미지 로딩 실패 시 기본 포스터 / 기본 배경으로 교체
function handleImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  if (image.matches('.poster__image')) {
    image.outerHTML = renderFallbackPoster(image.dataset.fallbackTitle);
  } else if (image.matches('.hero__image')) {
    image.parentElement.classList.add('hero__backdrop--fallback');
    image.remove();
  }
}

// 캐러셀이 스크롤될 때 버튼 상태 갱신 (scroll 은 버블링되지 않으므로 캡처 단계에서 받음)
function handleCarouselScroll(event) {
  if (event.target instanceof Element && event.target.matches('.carousel__track')) {
    updateCarouselButtons();
  }
}

// GNB 검색: 입력할 때마다 결과 목록 갱신
function handleSearchInput() {
  const keyword = document.getElementById('gnb-search-input').value.trim();
  if (!keyword || !isMovieDataUsable()) {
    hideSearchResults();
    return;
  }
  renderSearchResults(searchMoviesByTitle(keyword));
}

// GNB 검색: 엔터 / 검색 버튼
function handleSearchSubmit(event) {
  event.preventDefault();
  const searchInput = document.getElementById('gnb-search-input');
  const keyword = searchInput.value.trim();
  if (!keyword) {
    showToast('검색할 영화명을 입력해 주세요.');
    return;
  }
  if (!isMovieDataUsable()) {
    showToast('영화 정보를 불러오는 중이에요. 잠시 후 다시 검색해 주세요.');
    return;
  }
  const results = searchMoviesByTitle(keyword);
  if (results.length === 1) {
    searchInput.value = '';
    navigateTo(`movie/${results[0].id}`);
    return;
  }
  renderSearchResults(results);
  const firstLink = document.querySelector('#gnb-search-results a');
  if (firstLink) firstLink.focus();
}

// 검색창에서 ↓ 키로 결과 목록으로 이동
function handleSearchKeydown(event) {
  if (event.key !== 'ArrowDown') return;
  const firstLink = document.querySelector('#gnb-search-results:not([hidden]) a');
  if (firstLink) {
    event.preventDefault();
    firstLink.focus();
  }
}

// 모바일 검색창 열기/닫기
function toggleMobileSearch() {
  const searchForm = document.getElementById('gnb-search-form');
  const toggleButton = document.getElementById('gnb-search-toggle');
  const willOpen = !searchForm.classList.contains('is-open');
  searchForm.classList.toggle('is-open', willOpen);
  toggleButton.setAttribute('aria-expanded', String(willOpen));
  toggleButton.setAttribute('aria-label', willOpen ? '검색창 닫기' : '검색창 열기');
  if (willOpen) document.getElementById('gnb-search-input').focus();
}

function closeMobileSearch() {
  const searchForm = document.getElementById('gnb-search-form');
  if (!searchForm.classList.contains('is-open')) return;
  searchForm.classList.remove('is-open');
  const toggleButton = document.getElementById('gnb-search-toggle');
  toggleButton.setAttribute('aria-expanded', 'false');
  toggleButton.setAttribute('aria-label', '검색창 열기');
}

function bindGlobalEvents() {
  window.addEventListener('hashchange', handleRouteChange);
  window.addEventListener('resize', updateCarouselButtons);
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('keydown', handleDocumentKeydown);
  document.addEventListener('error', handleImageError, true);
  document.addEventListener('scroll', handleCarouselScroll, true);
  document.getElementById('gnb-search-form').addEventListener('submit', handleSearchSubmit);
  document.getElementById('gnb-search-input').addEventListener('input', handleSearchInput);
  document.getElementById('gnb-search-input').addEventListener('keydown', handleSearchKeydown);
  document.getElementById('gnb-search-toggle').addEventListener('click', toggleMobileSearch);
}

// 앱 시작
function startApp() {
  bindGlobalEvents();
  if (!window.location.hash) {
    history.replaceState(null, '', '#home'); // 해시 없이 들어오면 #home 으로
  }
  handleRouteChange();
  loadMovieData();
}

startApp();
