# CrazyGames 1차 출시 요구사항 및 설계안

2026-12-19 | [수익화 PRD](monetization-prd.md) 후속 | 구현 전 검토

## 출시 단계

공식 문서: https://docs.crazygames.com/ 및 https://docs.crazygames.com/requirements/intro/

Basic Launch는 SDK 선택, 광고 수익 없음, 기본 QA 및 제한 노출. 7일 이상 및 500회 플레이 충족 시 평가 종료, 미충족 시 최대 21일. Full Launch는 지표 평가 및 전체 QA 통과 후 SDK 필수, 광고 수익 활성화. 대규모 동시접속이 필요한 멀티플레이는 QA 판단으로 Basic 생략 가능. 이미 다른 곳에 출시한 게임도 권리를 보유하면 제출 가능.

## 패키징 및 검수 요구사항

출처: https://docs.crazygames.com/requirements/technical/ 및 https://docs.crazygames.com/requirements/gameplay/

- SDK 없는 Basic 전체 50MB 이하, SDK 적용 시 전체 250MB 이하, 초기 다운로드 50MB 이하, 파일 1500개 이하. 모바일 홈 노출 목표 초기 20MB 이하. 단위 경계의 실제 판정은 포털 검증 기준 확인.
- 907x510, 1216x684, 모바일 및 DPR 1에서 가독성/입력/리사이즈 확인.
- PEGI12, 외부 광고 금지, 외부 로그인 금지. Full에서 음소거 및 해당 시 계정/저장/멀티 기능 적용.
- 메타데이터: 게임 설명, 조작법, 커버 이미지 및 영상. 정확한 크기 및 제출 양식은 포털에서 확인.
- 실제 iframe에서 SAB, crossOriginIsolated, WebGL, 외부 HTTPS/WSS, 저장, 오디오, 모바일 입력을 검증. SAB 지원은 미확인. 기존 GameKit의 지원/실패 정책을 준수하고 임의 우회 금지.
- 기존 itch 패키징 산출물과 게임 소스는 변경하지 않는다.

## 설계 제안 (승인 및 코드 검토 전)

Publisher: 기존 CLI의 별도 crazygames 어댑터에서 스테이징, 플랫폼별 용량/파일수 검사, 메타데이터 체크리스트, ZIP 및 report 생성. 로컬 sibling checkout 및 Actions 동일 명령, Publisher SHA 고정. Basic에는 SDK 없이 배포 가능하므로 초기 구현에서 런타임 변경 불필요. 실제 초기 다운로드는 브라우저 측정으로 검증하고 전체 ZIP 크기와 혼동하지 않는다.

Full 단계: GameKit의 기존 런타임 모듈 및 개발 규칙을 검토한 뒤 플랫폼 중립 lifecycle/ads 인터페이스를 제안한다. 플랫폼 SDK 구현은 게임별 복제 없이 별도 어댑터로 관리하며 Publisher는 대상 빌드 선택/주입만 담당하는 안을 검토한다. SDK 실행은 메인 스레드에서, 시뮬레이션 워커와 분리한다. 플랫폼 외 빌드는 no-op 구현을 사용한다. SDK 실패 시 기본 플레이는 가능해야 하며 보상형 광고는 성공 완료 확인 후에만 보상한다. 중복 콜백과 중복 보상 방지. 실제 API 서명 및 소유 레포는 구현 전 검증/결정한다.

SDK 출처: https://docs.crazygames.com/sdk/intro/ 및 https://docs.crazygames.com/requirements/ads/

- Gameplay start/stop은 실제 플레이 상태 전환에 대응, 중복 이벤트 방지.
- 광고는 자연스러운 휴식 시점에만 요청, Basic에서는 광고 미제공에도 게임 정상 진행.
- 광고 중 로컬 입력/오디오 상태 관리 및 복원. 온라인 전체 시뮬레이션 정지 금지. 멀티플레이 진행 중 광고 삽입 금지.
- 저장/계정/초대/채팅은 해당 게임에 적용되는 Full 요구사항 확인 후 구현.
- 멀티 요구사항: https://docs.crazygames.com/requirements/multiplayer/

## 출시 평가 및 정산

https://docs.crazygames.com/resources/basic-launch-metrics/
평균 플레이 시간, D1 retention, conversion, CTR(2026-11-23 이후 적용). 10분 이상 평균 플레이 및 D1 10~15%는 성공 사례 참고치이지 합격 기준이 아니다. Basic 지표는 플랫폼 대시보드로 확인. Full 이후 30일 순수익 및 실제 지급액 측정.

https://docs.crazygames.com/payouts/
Developer Portal > Account > Billing > Tipalti 등록. PayPal 공식 지원, 최소 €100, 월 단위 지급. 국가별 지원 차이가 있으므로 한국 개인 명의 PayPal 선택 및 세금/신원 승인 확인 전 정산 가능 확정 금지. 계정 등록 및 실제 지급은 미검증.

## 구현 순서 및 완료 게이트

1. 사용자 계정/Billing 확인과 테스트 게임 선정 (발배구는 후보, 미확정).
2. 기존 Publisher 코드/테스트 및 bloom-reference 규칙 확인, Basic 패키징 구현 및 itch 회귀 테스트.
3. 포털 Preview 실제 플레이 및 제출 QA. Basic 지표 확인.
4. Full 진입 가능 시 SDK 상세 설계 및 구현, Preview에서 광고 성공/실패/미제공/차단 및 lifecycle 검증.
5. Full QA, 공개, 수익 측정, 실제 PayPal 입금 확인.

본 문서는 조사 및 설계 제안만 포함한다. 코드 구현, 계정 등록, 실제 업로드 및 테스트는 수행하지 않았다. 기존 PRD의 출시 대상 3종은 변경하지 않으며 CrazyGames를 먼저 검증한다.
