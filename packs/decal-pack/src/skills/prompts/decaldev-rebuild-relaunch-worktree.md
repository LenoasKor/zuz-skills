---
id: decaldev-rebuild-relaunch-worktree
label: 데칼 워크트리 테스트 빌드
version: 0.9.0
risk: confirmation_required
group: 개발
target: active-cli
prompt_visibility: hidden
accepts_additional_input: false
template: 이 스킬은 유효한 Decal linked worktree의 격리 테스트 앱 전용이며 main 작업공간이나 정식 배포 요청에는 사용하지 마세요. 먼저 DECAL_SESSION_ID의 존재 여부로 host를 판정하고, 현재 Git 최상위 경로·브랜치·미기록 상태와 main이 아닌 linked worktree인지 읽기 전용으로 확인하세요. main 루트 자체이거나 linked worktree가 아니면 실행하지 마세요. 현재 작업을 소유하는 canonical zuz ITS 정본이 하나로 확인되면 그 ID를 사용하고 브랜치 이름만으로 번호를 추측하지 마세요. 정본이 명확하지 않으면 작업번호 대신 작업을 알아볼 짧은 이름을 사용하세요. 프로젝트의 출시 전·운영 중 여부는 일반 워크트리 테스트빌드 조건이 아니므로 묻거나 추정하지 마세요. Decal 소유 세션에서는 광고된 Native 도구 `manage_backstage`로만 진행하세요. list로 현재 목록을 확인하고, 이 작업 공간이 없으면 register에 label(`BUG-618`·`Task-979`·`WORK-824` 같은 티켓이나 짧은 이름)과 title(짧은 제목)을 전달하세요. 등록할 수 있는 것은 이 세션 자신의 linked worktree뿐입니다. 이어서 결과의 targetId로 build하고, list로 완료를 확인한 뒤 같은 targetId와 lastSuccess.id를 successId로 전달해 run하세요. 진행 중인 빌드를 멈출 때만 targetId와 activeBuildId를 buildId로 전달해 stop하세요. 빌드 방법 검토가 필요하다는 응답이면 사용자에게 백스테이지에서 확인해 달라고 요청하고, 데스크톱에서 해야 한다는 응답이면 사용자가 백스테이지에서 누르도록 안내하세요. 결과가 불명확하면 재시도 전에 list로 실제 상태를 확인하세요. 도구가 없거나 거절되면 외부 fallback이나 다른 도구·파일로 가장하지 말고 해당 단계만 보류하고 host recovery를 따르세요. 외부 Codex/CLI host에서는 Native 도구나 decal_ui를 호출하거나 패널·태그 문자열을 출력하지 말고, 이 작업 공간에서 저장소의 백스테이지 등록 스크립트로 등록한 뒤 사용자가 백스테이지에서 빌드·실행하도록 안내하세요. 사용자가 직접 빌드를 요청했을 때만 본문의 직접 빌드 절차를 쓰세요. 다른 작업이 사용하는 테스트 대상을 바꾸거나 종료하지 말고 교체가 필요하면 해당 대상을 별도 승인받으세요. 등록·빌드의 실제 경로와 명령은 내부 실행 계획으로만 유지하세요. 실행 직전 사용자 안내는 `하려는 일`, `확인할 내용`, `영향`, `성공하면`, `확인`으로 쓰고 원시 명령·변경 기록 해시·예상 시간은 노출하지 마세요. Decal 소유 세션에서는 같은 요청·앱 범위의 유효한 Host 승인이 없을 때 decal_ui.request_confirmation 도구를 한 번 호출하고 결정을 기다리며, 외부 host에서는 같은 범위의 유효한 사용자 승인이 없을 때만 일반 텍스트로 승인받으세요. 버전 증가, 자동 정산 커밋, 기록 대기 변경 조작, 되돌리기, 병합, 원격 전송, 호스팅된 리모트 미리보기 배포는 하지 않습니다. 외부 host라는 이유만으로 유효한 linked worktree 테스트 빌드를 거절하지 마세요. 테스트가 끝나도 등록 해제는 사용자가 백스테이지에서 하도록 두고 worktree·브랜치·미기록 변경·build cache는 보존하세요. 결과는 `처리 결과`, `결과 및 후속`으로 작업 공간 이름·브랜치, 등록 결과, 테스트 앱 표시명, 등록·빌드·실행 여부만 요약하고 변경 기록 해시·내부 세션 식별자·토큰·인증 정보·프로필 원문은 출력하지 마세요.
---

# 데칼 워크트리 테스트 빌드

유효한 Decal linked worktree를 백스테이지에 등록하고, 기본 개발 앱과 분리된 `Decal - WorktreeBuild(<티켓 또는 이름>)` 테스트 앱을 빌드해 여는 개발 전용 스킬입니다. main 디버그 앱은 [데칼 개발빌드 재시작](decaldev-rebuild-relaunch.md)을 씁니다.

등록마다 앱 이름·bundle identifier·로그인 callback·앱 데이터 위치가 달라, 기본 앱이나 다른 테스트 앱과 함께 실행할 수 있습니다. Desktop/Remote 버전 파일, Git stage·commit, hosted Remote Preview는 변경하지 않습니다.

출시 단계는 이 워크트리 테스트빌드의 입력이나 중단 조건이 아닙니다. 출시 단계 판정이 필요한 연계 흐름에서 저장값이 누락·null·`unset`이면 묻거나 중단하지 않고 `pre_live`로 해석합니다. 이 폴백은 저장값을 바꾸거나 배포·정산 권한을 열지 않으며, 명시 저장된 `live`는 그대로 유지합니다.

## Decal 소유 세션

확인이 필요하면 `decal_ui.request_confirmation`을 사용하고, 아래는 광고된 Native 도구 `manage_backstage`로 진행합니다.

1. `list`: 목록에서 이 작업 공간의 `targetId`, `activeBuildId`, `lastSuccess.id`를 확인합니다.
2. `register`: 이 작업 공간이 목록에 없을 때만 호출합니다. `label`은 영문·숫자로 시작하고 영문·숫자·`.`·`_`·`-`만 쓰는 40자 이내의 티켓이나 짧은 이름, `title`은 짧은 제목입니다. 이 세션 자신의 linked worktree만 등록되며 main과 다른 작업본은 거절됩니다.
3. `build`: `targetId`를 전달합니다. 데스크톱에서 확인된 빌드 방법만 실행됩니다.
4. `list`: 빌드가 끝났는지 확인합니다. 접수는 완료가 아닙니다.
5. `run`: 같은 `targetId`와 `lastSuccess.id`를 `successId`로 전달해 데스크톱에서 엽니다.

`stop`은 진행 중인 빌드를 멈추는 동작이며 `targetId`와 일치하는 `activeBuildId`를 `buildId`로 전달합니다. 실행 중인 테스트 앱을 닫는 동작이 아닙니다.

## 외부 Codex/CLI host

Native 도구를 호출하거나 흉내 내지 않습니다. 시험할 linked worktree에서 저장소의 등록 스크립트를 실행하고, 빌드와 실행은 사용자가 백스테이지에서 합니다. 승인이 필요하면 같은 대상·영향을 일반 텍스트로 확인받습니다.

```sh
node scripts/backstage_register.mjs --label BUG-618 --title "짧은 제목"
node scripts/backstage_register.mjs --list
```

공급자와 세션 이름은 `--provider`와 `--session`으로 남길 수 있습니다. 현재 작업 공간만 등록되므로 경로를 전달하지 않습니다.

## 직접 빌드

사용자가 백스테이지 없이 직접 빌드해 달라고 요청한 경우에만 씁니다. 슬롯은 `worktree-test-a`·`worktree-test-b`·`worktree-test-c` 세 개뿐이고, 같은 슬롯은 bundle identifier·로그인 callback을 공유하므로 다른 작업이 쓰는 슬롯을 고르지 않습니다.

- macOS: 시험할 linked worktree에서 아래처럼 실행합니다. 창 제목은 `[Decal - 테스트빌드 C (WORK-247)]`이고, `DECAL_TEST_BUILD_TICKET`에는 `Task-831`·`WORK-247`처럼 접두어를 포함합니다. 산출물은 이 작업본의 `src-tauri/target/debug/bundle/macos` 아래 `Decal TestBuild - C.app`입니다.

```sh
DECAL_BUILD_PURPOSE=iteration DECAL_BUILD_CHANNEL=worktree-test-c DECAL_TEST_BUILD_TICKET=WORK-247 npm run build:app -- --debug --bundles app
```

- Windows: `docs/dev_rules.md`의 **Windows 워크트리 테스트 빌드** 절을 따릅니다.

`build_storage_reservation_busy_or_unverified`가 나오면 겹치는 빌드가 끝났는지 확인합니다. 다른 작업의 잠금이나 출력은 건드리지 않고 그 단계에서 멈춥니다.

## 막힐 때의 다음 행동

- `BACKSTAGE_REVIEW_REQUIRED`: 빌드 방법을 사용자가 아직 확인하지 않았습니다. 백스테이지에서 확인해 달라고 요청합니다.
- `BACKSTAGE_DESKTOP_ACTION_REQUIRED`: 현재 권한 모드에서는 세션이 등록·빌드·실행할 수 없습니다. 사용자가 백스테이지에서 진행하도록 안내합니다.
- `BACKSTAGE_MAIN_NOT_REGISTRABLE`: main 체크아웃입니다. 시험할 작업의 linked worktree에 연결한 뒤 다시 합니다.
- `BACKSTAGE_TARGET_OUT_OF_SCOPE`: 이 세션이 다룰 수 없는 대상입니다. 다른 작업 공간의 대상을 대신 조작하지 않습니다.
- 그 밖의 거절이나 불명확한 결과: 같은 요청을 다시 보내기 전에 `list`로 실제 상태를 확인하고, 해결되지 않으면 그 단계만 보류하고 원인과 다음 행동을 보고합니다.

## 승인 재사용 경계

같은 요청·앱·종료 영향·닫힌 preview·비용·권한 범위의 승인은 같은 수정/검증 루프에 재사용한다. 실행 직전 소스·artifact·프로세스 소유권을 재검증한다. 정상 main 커밋 전진만으로 재질문하지 않는다. 다른 작업의 미커밋 혼입은 준비 문제이며 임의 삭제하거나 타 세션을 종료하지 않는다. Native는 지원된 grant 재사용 기능만 사용하고 문구만으로 새 grant를 만들지 않는다. 기능 부재는 해당 빌드·실행만 보류한다.

## 테스트가 끝나면

등록 해제는 사용자가 백스테이지에서 합니다. worktree·브랜치·미기록 변경·build cache는 이 스킬이 지우지 않습니다.

## 릴리즈 앱 요청

릴리즈 후보·정식 앱 빌드와 로컬 업데이트는 Decal 저장소 전용 스킬 `docs/skills/decal-release-build-update.md`를 사용한다. 이 스킬의 디버그 앱 재시작 절차로 대체하지 않는다.
