/**
 * 코드 테이블 — 한국관광공사 국문 관광정보 개방데이터 활용매뉴얼 v4.4 기준
 *  - 관광타입(contentTypeId)
 *  - 법정동 시도 코드(lDongRegnCd)  ※ v4.4부터 areaCode 대신 법정동 코드 사용
 *  - 분류체계(lclsSystm1/2)          ※ 신분류체계정보 연계 정의서 기준
 *  - 타입별 소개정보(detailIntro2) 응답 항목
 */
(function () {
  "use strict";

  const TYPES = [
    { id: "12", name: "관광지", en: "Attractions", icon: "mountain", tone: "#2F6B4F" },
    { id: "14", name: "문화시설", en: "Culture", icon: "landmark", tone: "#35558C" },
    { id: "15", name: "축제·공연·행사", short: "축제·행사", en: "Festivals", icon: "ticket", tone: "#C9462C" },
    { id: "25", name: "여행코스", en: "Courses", icon: "route", tone: "#8A5A2B" },
    { id: "28", name: "레포츠", en: "Leisure", icon: "bike", tone: "#1F7A8C" },
    { id: "32", name: "숙박", en: "Stay", icon: "bed", tone: "#6B4C8A" },
    { id: "38", name: "쇼핑", en: "Shopping", icon: "bag", tone: "#A8792F" },
    { id: "39", name: "음식점", en: "Food", icon: "utensils", tone: "#B5523A" },
  ];
  const TYPE_FALLBACK = { id: "", name: "여행지", en: "Place", icon: "compass", tone: "#5A5E63" };

  /* 법정동 시도 코드 (ldongCode2 기준) */
  const REGIONS = [
    { code: "11", name: "서울", full: "서울특별시", en: "Seoul" },
    { code: "26", name: "부산", full: "부산광역시", en: "Busan" },
    { code: "27", name: "대구", full: "대구광역시", en: "Daegu" },
    { code: "28", name: "인천", full: "인천광역시", en: "Incheon" },
    { code: "29", name: "광주", full: "광주광역시", en: "Gwangju" },
    { code: "30", name: "대전", full: "대전광역시", en: "Daejeon" },
    { code: "31", name: "울산", full: "울산광역시", en: "Ulsan" },
    { code: "36110", name: "세종", full: "세종특별자치시", en: "Sejong" },
    { code: "41", name: "경기", full: "경기도", en: "Gyeonggi" },
    { code: "51", name: "강원", full: "강원특별자치도", en: "Gangwon" },
    { code: "43", name: "충북", full: "충청북도", en: "Chungbuk" },
    { code: "44", name: "충남", full: "충청남도", en: "Chungnam" },
    { code: "52", name: "전북", full: "전북특별자치도", en: "Jeonbuk" },
    { code: "46", name: "전남", full: "전라남도", en: "Jeonnam" },
    { code: "47", name: "경북", full: "경상북도", en: "Gyeongbuk" },
    { code: "48", name: "경남", full: "경상남도", en: "Gyeongnam" },
    { code: "50", name: "제주", full: "제주특별자치도", en: "Jeju" },
  ];

  /* 주소 첫 토큰 → 짧은 이름 */
  const SHORT_REGION = {
    서울특별시: "서울", 부산광역시: "부산", 대구광역시: "대구", 인천광역시: "인천",
    광주광역시: "광주", 대전광역시: "대전", 울산광역시: "울산", 세종특별자치시: "세종",
    경기도: "경기", 강원특별자치도: "강원", 강원도: "강원", 충청북도: "충북", 충청남도: "충남",
    전북특별자치도: "전북", 전라북도: "전북", 전라남도: "전남", 경상북도: "경북",
    경상남도: "경남", 제주특별자치도: "제주", 제주도: "제주",
  };

  /* 분류체계 대분류 / 중분류 */
  const LCLS1 = [
    { code: "NA", name: "자연관광" },
    { code: "HS", name: "역사관광" },
    { code: "VE", name: "문화관광" },
    { code: "EX", name: "체험관광" },
    { code: "LS", name: "레저스포츠" },
    { code: "EV", name: "축제·공연·행사" },
    { code: "SH", name: "쇼핑" },
    { code: "FD", name: "음식" },
    { code: "AC", name: "숙박" },
  ];
  const LCLS2 = {
    AC01: "호텔", AC02: "콘도미니엄", AC03: "펜션·민박", AC04: "모텔", AC05: "캠핑", AC06: "호스텔",
    EV01: "축제", EV02: "공연", EV03: "행사",
    EX01: "전통체험", EX02: "공예체험", EX03: "농·산·어촌 체험", EX04: "산사체험", EX05: "웰니스관광", EX06: "산업관광", EX07: "기타체험",
    FD01: "한식", FD02: "외국식", FD03: "간이음식", FD04: "주점", FD05: "카페·찻집",
    HS01: "역사유적지", HS02: "역사유물", HS03: "종교성지", HS04: "안보관광지",
    LS01: "육상레저", LS02: "수상레저", LS03: "항공레저", LS04: "복합레저",
    NA01: "자연경관(산)", NA02: "자연경관(하천·해양)", NA03: "자연생태", NA04: "자연공원", NA05: "기타자연관광",
    SH01: "백화점", SH02: "쇼핑몰", SH03: "대형마트", SH04: "면세점", SH05: "전문매장·상가", SH06: "시장", SH07: "기타쇼핑시설",
    VE01: "랜드마크", VE02: "테마공원", VE03: "도시공원", VE04: "도시·지역문화", VE05: "복합관광시설", VE06: "공연시설",
    VE07: "전시시설", VE08: "행사시설", VE09: "교육시설", VE10: "레저스포츠시설", VE12: "기타문화관광지",
  };

  /**
   * 소개정보(detailIntro2) 항목 — [필드명, 라벨, 아이콘, 옵션]
   * flag: "0/1" 값을 없음/있음으로 표기
   */
  const INTRO = {
    12: [
      ["usetime", "이용 시간", "clock"], ["restdate", "쉬는 날", "calendar"], ["useseason", "이용 시기", "calendar"],
      ["infocenter", "문의 및 안내", "phone"], ["parking", "주차", "parking"], ["opendate", "개장일", "calendar"],
      ["accomcount", "수용 인원", "users"], ["expguide", "체험 안내", "info"], ["expagerange", "체험 가능 연령", "users"],
      ["chkbabycarriage", "유모차 대여", "info"], ["chkpet", "반려동물 동반", "paw"], ["chkcreditcard", "신용카드", "card"],
    ],
    14: [
      ["usetimeculture", "이용 시간", "clock"], ["restdateculture", "쉬는 날", "calendar"], ["usefee", "이용 요금", "card"],
      ["infocenterculture", "문의 및 안내", "phone"], ["spendtime", "관람 소요 시간", "clock"], ["discountinfo", "할인 정보", "info"],
      ["parkingculture", "주차", "parking"], ["parkingfee", "주차 요금", "parking"], ["scale", "규모", "info"],
      ["accomcountculture", "수용 인원", "users"], ["chkbabycarriageculture", "유모차 대여", "info"],
      ["chkpetculture", "반려동물 동반", "paw"], ["chkcreditcardculture", "신용카드", "card"],
    ],
    15: [
      ["eventplace", "행사 장소", "pin"], ["playtime", "공연 시간", "clock"], ["usetimefestival", "이용 요금", "card"],
      ["agelimit", "관람 가능 연령", "users"], ["placeinfo", "행사장 위치 안내", "pin"], ["spendtimefestival", "관람 소요 시간", "clock"],
      ["bookingplace", "예매처", "ticket"], ["discountinfofestival", "할인 정보", "info"], ["festivalgrade", "축제 등급", "info"],
      ["sponsor1", "주최", "info"], ["sponsor1tel", "주최 연락처", "phone"], ["sponsor2", "주관", "info"],
      ["sponsor2tel", "주관 연락처", "phone"], ["program", "행사 프로그램", "info"], ["subevent", "부대 행사", "info"],
    ],
    25: [
      ["distance", "코스 총 거리", "route"], ["taketime", "총 소요 시간", "clock"], ["schedule", "코스 일정", "calendar"],
      ["theme", "코스 테마", "info"], ["infocentertourcourse", "문의 및 안내", "phone"],
    ],
    28: [
      ["usetimeleports", "이용 시간", "clock"], ["openperiod", "개장 기간", "calendar"], ["restdateleports", "쉬는 날", "calendar"],
      ["usefeeleports", "입장료", "card"], ["infocenterleports", "문의 및 안내", "phone"], ["reservation", "예약 안내", "info"],
      ["parkingleports", "주차", "parking"], ["parkingfeeleports", "주차 요금", "parking"], ["scaleleports", "규모", "info"],
      ["accomcountleports", "수용 인원", "users"], ["expagerangeleports", "체험 가능 연령", "users"],
      ["chkbabycarriageleports", "유모차 대여", "info"], ["chkpetleports", "반려동물 동반", "paw"], ["chkcreditcardleports", "신용카드", "card"],
    ],
    32: [
      ["checkintime", "체크인", "clock"], ["checkouttime", "체크아웃", "clock"], ["roomcount", "객실 수", "bed"],
      ["infocenterlodging", "문의 및 안내", "phone"], ["reservationlodging", "예약 안내", "phone"], ["roomtype", "객실 유형", "bed"],
      ["scalelodging", "규모", "info"], ["accomcountlodging", "수용 가능 인원", "users"], ["chkcooking", "객실 내 취사", "utensils"],
      ["parkinglodging", "주차", "parking"], ["pickup", "픽업 서비스", "info"], ["foodplace", "식음료장", "utensils"],
      ["subfacility", "부대시설", "info"], ["refundregulation", "환불 규정", "info"],
    ],
    38: [
      ["opentime", "영업 시간", "clock"], ["restdateshopping", "쉬는 날", "calendar"], ["fairday", "장 서는 날", "calendar"],
      ["infocentershopping", "문의 및 안내", "phone"], ["saleitem", "판매 품목", "bag"], ["saleitemcost", "품목별 가격", "card"],
      ["shopguide", "매장 안내", "info"], ["opendateshopping", "개장일", "calendar"], ["parkingshopping", "주차", "parking"],
      ["scaleshopping", "규모", "info"], ["restroom", "화장실", "info"], ["chkbabycarriageshopping", "유모차 대여", "info"],
      ["chkpetshopping", "반려동물 동반", "paw"], ["chkcreditcardshopping", "신용카드", "card"],
    ],
    39: [
      ["firstmenu", "대표 메뉴", "utensils"], ["treatmenu", "취급 메뉴", "utensils"], ["opentimefood", "영업 시간", "clock"],
      ["restdatefood", "쉬는 날", "calendar"], ["infocenterfood", "문의 및 안내", "phone"], ["reservationfood", "예약 안내", "phone"],
      ["parkingfood", "주차", "parking"], ["packing", "포장", "bag"], ["seat", "좌석 수", "users"],
      ["smoking", "금연·흡연", "info"], ["kidsfacility", "어린이 놀이방", "users", { flag: true }],
      ["discountinfofood", "할인 정보", "info"], ["chkcreditcardfood", "신용카드", "card"], ["scalefood", "규모", "info"],
      ["opendatefood", "개업일", "calendar"], ["lcnsno", "인허가 번호", "info"],
    ],
  };

  /* 숙박 부대시설 여부 */
  const LODGING_FACILITIES = [
    ["barbecue", "바비큐장"], ["beauty", "뷰티시설"], ["beverage", "식음료장"], ["bicycle", "자전거 대여"],
    ["campfire", "캠프파이어"], ["fitness", "피트니스"], ["karaoke", "노래방"], ["publicbath", "공용 샤워실"],
    ["publicpc", "공용 PC실"], ["sauna", "사우나"], ["seminar", "세미나실"], ["sports", "스포츠시설"],
  ];

  /* 숙박 객실 편의시설 (detailInfo2, contentTypeId=32) */
  const ROOM_AMENITIES = [
    ["roombathfacility", "목욕시설"], ["roombath", "욕조"], ["roomhometheater", "홈시어터"], ["roomaircondition", "에어컨"],
    ["roomtv", "TV"], ["roompc", "PC"], ["roomcable", "케이블"], ["roominternet", "인터넷"], ["roomrefrigerator", "냉장고"],
    ["roomtoiletries", "세면도구"], ["roomsofa", "소파"], ["roomcook", "취사용품"], ["roomtable", "테이블"], ["roomhairdryer", "드라이기"],
  ];

  const byId = Object.fromEntries(TYPES.map((t) => [t.id, t]));
  const byRegion = Object.fromEntries(REGIONS.map((r) => [r.code, r]));
  const lcls1Name = Object.fromEntries(LCLS1.map((c) => [c.code, c.name]));

  window.Codes = {
    TYPES, REGIONS, LCLS1, LCLS2, INTRO, LODGING_FACILITIES, ROOM_AMENITIES,
    type: (id) => byId[String(id)] || TYPE_FALLBACK,
    region: (code) => byRegion[String(code)] || null,
    shortRegion: (token) => SHORT_REGION[token] || token,
    category: (c1, c2) => LCLS2[c2] || lcls1Name[c1] || "",
  };
})();
