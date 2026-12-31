# Tasks

## 상태 요약

| 상태 | 개수 | 비고 |
| --- | ---: | --- |
| `backlog` | 0 | 없음 |
| `planned` | 1 | Task 6 |
| `in_progress` | 3 | Task 1, Task 2, Task 4 |
| `blocked` | 0 | 없음 |
| `postponed` | 0 | 없음 |
| `development_complete` | 4 | Task 5, Task 7, Task 8, Task 9 |
| `release_ready` | 0 | 없음 |
| `completed` | 1 | Task 3 |
| `maintained` | 0 | 없음 |
| `archived` | 0 | 없음 |
| `deprecated` | 0 | 없음 |

## Task 목록

| Task | 상태 | 우선순위 | 관련 영역 | 검증/다음 액션 |
| --- | --- | --- | --- | --- |
| [1 Pack 001 — 기능 대응표 입구와 다기기 번호 권한자 계약(v18·v19) 편입](task_1_pack_001_capability_entry_and_multi_device_authority_contracts.md) | `in_progress` | `P0 active` | Decal Pack, task-work-bug contracts, skills, multi-device ITS | 스킬이 계약 번호 대신 기능 이름과 고정 입구만 쓰고, 입구는 광고되고 검증된 계약만 실행하며, 다기기 번호 권한자 계약 v18·v19를 Pack에 편입한다. |
| [2 Pack 002 — 연결 안 된 기기의 로컬 번호 발급 차단(pairing_required)과 Pack 3.9.0 후보](task_2_pack_002_pairing_required_guard_for_unpaired_devices.md) | `in_progress` | `P1 planned-next` | Decal Pack, capability entry, multi-device ITS | 권한자가 같은 네트워크에 있는데 연결되지 않은 기기가 로컬 번호를 발급해 번호가 겹치는 것을 입구에서 막는다. |
| [3 Pack 003 — 추적 필요성 기반 ITS 규약과 스킬·설치기 일치](task_3_pack_003_proportional_its_tracking_policy.md) | `completed` | `P0 active` | ITS, Skills, Pack, Policy | 단순 실행에 티켓을 만들지 않고 추적 필요성에 따라 등록·재사용하며 규약과 배포 사본을 일치시킨다. |
| [4 Pack 004 — 프로젝트 빌드가 읽지 못하는 Task 버전 영향 값을 등록 입구에서 거절](task_4_pack_004_task_version_policy_check.md) | `in_progress` | `P1 planned-next` | Decal Pack, capability entry, Task registration | 프로젝트가 선언한 Task 버전 영향 값 밖의 등록을 its-register.mjs에서 거절하고, 선언 없는 프로젝트는 그대로 둔다. |
| [5 Pack 005 — 출시 전 개발완료 Work·Bug를 정식 경로로 다시 열기](task_5_pack_005_pre_live_development_complete_reopen.md) | `development_complete` | `P1 planned-next` | Decal Pack, Work Bug bookkeeping, reopen | 출시 전이고 버전이 적용되지 않은 개발완료 Work·Bug를 새 번호 계약으로 이력을 보존한 채 다시 연다. |
| [6 Pack 006 — Showcase 연결 프로젝트에만 설치되는 작업본 테스트 빌드 가이드 모듈과 audience 판정](task_6_pack_006_showcase_guide_module_audience_check.md) | `planned` | `P1 planned-next` | Decal Pack, portable installer, Showcase, module audience | Showcase 연결 파일이 있는 프로젝트에만 작업본 테스트 빌드 가이드를 설치하고, 외부 설치기가 모듈 audience를 판정해 조건이 맞지 않는 모듈을 설치하지 않게 한다. |
| [7 Pack 007 — 설치 규약의 짧은 입구와 작업별 스킬 안내](task_7_pack_007_conditional_pack_guidance.md) | `development_complete` | `P0 active` | Decal Pack, ITS skills, installer | 쉬운 설명과 권한 보호를 유지하면서 기본 지침은 짧게, 상세는 필요한 기능별로 읽게 합니다. |
| [8 Pack 008 — Pack 008 — 기록에 사용자 요청 원문과 작업 중 바뀐 요청을 남기는 규칙](task_8_pack_008_user_request_record_rule.md) | `development_complete` | `P0 active` | Decal Pack, ITS policy, ITS skills | Pack 설치 프로젝트의 AI가 기록을 시작한 사용자 요청 원문과 작업 중 더하거나 바꾼 요청을 같은 기록에 남기게 합니다. |
| [9 Pack 009 — 공통 스킬과 설치 안내에 ITS 신규 발급 커밋의 자동 승인 범위 명시](task_9_pack_009_its_registration_commit_scope.md) | `development_complete` | `P1 active` | Decal Pack, zuz ITS | 공통 스킬과 설치 안내에서 요청 범위의 ITS 신규 발급에 필요한 로컬 커밋만 함께 허용합니다. |
