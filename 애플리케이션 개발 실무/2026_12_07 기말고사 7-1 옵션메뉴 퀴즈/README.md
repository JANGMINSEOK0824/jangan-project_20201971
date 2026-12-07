# 7장 예제 7-1 — 옵션 메뉴 사칙연산 퀴즈

안드로이드 옵션 메뉴(OptionMenu)를 이용한 사칙연산 퀴즈 앱입니다.

## 기능
- 상단 ⋮ 옵션 메뉴에서 **더하기 / 빼기 / 곱하기 / 나머지** 선택 시 해당 연산 문제 출제
- 빈칸(?)에 들어갈 숫자를 3개의 보기 버튼 중에서 선택 → "정답입니다" / "틀렸습니다" 토스트
- **리셋 버튼**: 처음 상태(더하기 문제)로 초기화하고 새 문제 출제

## 주요 파일
- `app/src/main/java/com/example/a14th_test/MainActivity.kt`
- `app/src/main/res/layout/activity_main.xml`
- `app/src/main/res/menu/option_menu.xml`
