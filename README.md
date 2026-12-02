# Zeta PlayKit

[![Chrome 114 이상](https://img.shields.io/badge/Chrome-114%2B-4285F4)](src/manifest.json)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-555555)](src/manifest.json)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-F7DF1E)](package.json)
[![Node.js 20 이상](https://img.shields.io/badge/Node.js-20%2B-339933)](package.json)

**제타 채팅 옆에서 지금 누구와 함께 있고, 누가 무엇을 가지고 있는지 확인하는 Chrome 확장 프로그램입니다.** 스캐터랩 zeta Product Engineer 인턴 사전과제로 개발했습니다.

## Preview 및 스크린샷

| 동료 | 인벤토리 |
| --- | --- |
| ![동행 중인 유진과 서하의 동료 카드](docs/images/party-demo.png) | ![플레이어가 보유한 생수와 수량](docs/images/inventory-demo.png) |

Chromium에 현재 빌드를 설치하고 내장 더미 시나리오를 재생해 캡처했습니다. 두 화면은 같은 장면의 동료 목록과 플레이어 소지품입니다.

같은 화면을 보려면 설치 후 제타 채팅방을 열지 않은 상태에서 PlayKit을 열고, 기본 시나리오 **빗물 아래의 대피소**에서 **다음 장면**을 네 번 누르세요. **동료**에는 유진과 서하가 표시되고, **인벤토리**에서 플레이어의 생수 1개를 확인할 수 있습니다.

## 기획 배경 및 문제 정의

`Escape from Seoul`에서 다른 인물을 설득해 동료로 영입하는 과정이 재미있었습니다. 대화가 길어지자 누가 일행에 남아 있는지 확인하려고 이전 대화를 찾아야 했습니다. 아이템을 얻고 쓰거나 동료에게 넘기는 이야기에서도 마찬가지로 현재 상태를 놓치기 쉽다는 가설을 세웠습니다.

PlayKit은 동료와 소지품을 채팅 옆에 두어 플레이 흐름을 끊지 않고 확인할 수 있게 합니다. 확실한 표현은 변경 후보로 제안하고, 플레이어가 내용을 확인한 뒤 기록에 반영합니다. 대화로 파악하기 어려운 상황은 직접 등록하거나 수정할 수 있습니다. [프로젝트 명세서](MyAIAgent/PROJECT_SPEC.md)

## 핵심 기능

| 기능 | 사용 방법 |
| --- | --- |
| 동료 관리 | 동료를 추가·수정·삭제하고 동행·이탈을 기록합니다. 카드의 **소지품 보기**를 누르면 해당 동료가 선택된 인벤토리가 열립니다. |
| 소유자별 인벤토리 | 플레이어와 동료 각각의 아이템을 추가·수정·사용·이전·삭제할 수 있습니다. 수량이 미확인이면 전체 이전이 가능하며, 사용하려면 수량을 먼저 입력합니다. 이탈한 동료의 아이템은 해당 동료에게 남습니다. |
| 플레이어 등록 | **플레이어 등록 → 미리보기 → 한 번에 저장**으로 동료와 소지품을 함께 등록합니다. 기존 값과 충돌하는 항목은 바꿀 항목을 직접 선택합니다. |
| 대화 변경 후보 | **변경 후보 → 확인**에서 동료 합류·이탈, 플레이어의 아이템 획득·사용·분실·동료에게 이전을 검토합니다. 이름·수량 등을 수정해 반영하거나 **무시**할 수 있습니다. |
| 직전 반영 되돌리기 | **최근 대화 반영 → 되돌리기**로 마지막 후보가 PlayKit 기록에 적용한 변경을 취소합니다. 이후 같은 기록을 수동으로 수정했다면 충돌을 표시합니다. |
| 채팅방별 메모 | **메모 → 메모 추가**에서 제목과 내용을 기록합니다. 목록의 제목을 누르면 수정할 수 있고, 삭제는 확인을 거칩니다. |
| 방별 저장과 더미 재생 | 현재 채팅방의 기록은 같은 Chrome 프로필에서 다시 열 수 있습니다. 제타 채팅방 없이도 더미 시나리오를 재생하고 플레이어 등록을 연습할 수 있습니다. |

## 기술 스택

| 영역 | 구현 |
| --- | --- |
| 브라우저 확장 | Chrome Extension Manifest V3, Side Panel API, Content Scripts, Service Worker |
| 화면 | HTML, CSS, JavaScript ES Modules |
| 통신과 저장 | Chrome 메시징, `chrome.storage.local` |
| 빌드와 검증 | Node.js 표준 모듈, `node --test`, PowerShell 패키징 |

## 시스템 아키텍처

```mermaid
flowchart LR
    subgraph Z["제타 웹"]
        Room["채팅방 페이지"]
        Scene["채팅 scene 프레임"]
    end
    subgraph E["Chrome 확장"]
        Probe["방 탐지 콘텐츠 스크립트"]
        Parser["대화 후보 콘텐츠 스크립트"]
        Panel["PlayKit 사이드 패널"]
        Worker["서비스 워커"]
        Store[("방별 로컬 저장소")]
        Demo["빌드 시 생성한 더미 JSON"]
    end
    Room -->|방 ID와 프레임 확인| Probe
    Scene -->|렌더링된 내레이션| Parser
    Probe <-->|현재 방 조회| Panel
    Parser <-->|후보와 진단 정보| Panel
    Panel <-->|기록 읽기와 변경 요청| Worker
    Worker <-->|검증된 방별 상태| Store
    Demo -->|로컬 장면 재생| Panel
```

### 대화 후보의 데이터 흐름

```mermaid
sequenceDiagram
    actor Player as 플레이어
    participant Panel as 사이드 패널
    participant Room as 채팅방 탐지
    participant Scene as 채팅 프레임
    participant Worker as 서비스 워커
    participant Store as 로컬 저장소

    Panel->>Room: 활성 탭의 방 ID 조회
    Panel->>Scene: 화면에 렌더링된 대화 확인
    Scene-->>Panel: 변경 후보와 해시 ID 반환
    Panel->>Worker: 방의 저장 기록 조회
    Worker->>Store: 방 ID로 기록 읽기
    Worker-->>Panel: 동료, 소지품, 메모와 처리한 후보
    Player->>Panel: 후보 확인·수정 후 반영 또는 무시
    Panel->>Room: 같은 채팅방인지 다시 확인
    Panel->>Scene: 후보가 화면에 남아 있는지 다시 확인
    Panel->>Worker: 검토 결과 저장 요청
    Worker->>Store: 방별 순서로 유효성 검사 후 저장
    Worker-->>Panel: 처리 결과 반환
    Panel->>Worker: 기록 다시 읽기
```

대화 원문은 콘텐츠 스크립트에서 처리합니다. 패널에는 변경 유형, 이름, 수량, 대상 동료와 후보 ID를 전달합니다. 방별 저장소에는 상태와 후보 처리 결과를 남깁니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| [`src/sidepanel/`](src/sidepanel/) | 탭, 편집 팝업, 더미 재생과 채팅방 상태 표시 |
| [`src/zeta-room.js`](src/zeta-room.js) | 활성 제타 채팅방과 scene 프레임 확인 |
| [`src/zeta-scene.js`](src/zeta-scene.js), [`src/chat-candidates.js`](src/chat-candidates.js) | 화면에 렌더링된 대화 진단과 한국어 변경 후보 추출 |
| [`src/background.js`](src/background.js), [`src/room-store.js`](src/room-store.js) | 사이드 패널과 저장소 간 요청 처리와 방별 변경 순서 관리 |
| [`src/room-state.js`](src/room-state.js), [`src/room-candidates.js`](src/room-candidates.js), [`src/room-registration.js`](src/room-registration.js) | 상태 변경, 후보 반영·되돌리기, 일괄 등록의 검증 규칙 |
| [`MyAIAgent/`](MyAIAgent/) | 프로젝트 명세, 더미 시나리오 에이전트, README 관리 에이전트 |
| [`scripts/`](scripts/), [`tests/`](tests/) | 빌드·패키징, DOM 진단·상태 처리 자동 테스트 |

## 설치 및 실행

**준비물**은 Chrome 114 이상입니다. 소스에서 빌드하려면 Node.js 20 이상이 필요합니다.

1. 제출용 ZIP이 있으면 압축을 풉니다. 소스에서 실행하려면 프로젝트 루트에서 다음 명령으로 `dist`를 만듭니다.

   ```powershell
   node .\scripts\build.mjs
   ```

2. Chrome에서 `chrome://extensions`를 열고 **개발자 모드 → 압축해제된 확장 프로그램 로드**를 선택합니다. ZIP을 푼 폴더 또는 `dist` 중 `manifest.json`이 있는 폴더를 선택합니다.
3. 제타 채팅방을 열고 **Zeta PlayKit** 확장 아이콘을 누릅니다. 설치 전에 이미 열려 있던 제타 탭은 한 번 새로고침합니다. 연결 상태를 펼치면 채팅방 ID와 현재 렌더링된 메시지 유형별 개수를 볼 수 있습니다.
4. 제타 채팅방이 없거나 상단 데이터 선택에서 **더미 시나리오**를 고르면 **다음 장면**으로 상태 변화를 체험할 수 있습니다.

### 개발 중 갱신 및 제출용 ZIP 생성

```powershell
node --test
node .\scripts\build.mjs --watch
```

감시 실행 중에는 소스나 시나리오 에이전트를 저장하면 `dist`가 갱신됩니다. Chrome 확장 카드의 **새로고침(⟳)**을 누른 뒤 제타 탭을 새로고침하고 패널을 다시 엽니다. 같은 확장 설치를 갱신하면 기존 방 기록을 이어서 사용할 수 있습니다.

제출용 ZIP이 필요하면 PowerShell에서 `.\scripts\package.ps1`을 실행합니다. 확장 파일과 더미 시나리오를 포함한 `artifacts/Zeta_PlayKit-v0.1.0-chrome.zip`과 SHA-256 검증값을 생성합니다.

## AI 활용 개발 과정

- **기능 명세화** — 플레이 중 겪은 문제를 바탕으로 AI와 함께 동료, 소지품, 소유권, 방별 저장의 완료 기준을 정리했습니다.
- **재현 가능한 시나리오 작성** — AI와 함께 합류 거절과 재제안, 수량 미확인, 아이템 이전, 동료 이탈의 더미 장면을 작성했습니다. 동일한 메시지를 반복해도 수량이 중복 반영되지 않는지 테스트했습니다.
- **단계별 구현과 검증** — 더미 패널, 수동 관리, 대화 후보 검토, 저장과 패키징을 나눠 구현했습니다. 제타 데이터의 표시는 브라우저에서 관찰한 구조를 기준으로 연결하고, 상태 규칙은 자동 테스트와 격리된 Chromium에서 검증했습니다. [개발 기록](docs/DEV_LOG.md) · [더미 시나리오](MyAIAgent/SCENARIO_AGENT.md) · [README 관리 에이전트](MyAIAgent/README_AGENT.md)

## 현재 개발 진행 상황

- **확장 기반과 더미 재생** — 패널과 세 가지 내장 시나리오를 실행할 수 있습니다.
- **채팅방별 관리** — 동료, 소지품, 메모와 일괄 등록을 구현했습니다. 테스트 방에서 방 전환과 새로고침 후 복원을 확인했습니다.
- **대화 후보 검토** — 테스트 채팅에서 후보 반영·무시, 응답 변경 확인, 직전 반영 되돌리기를 검증했습니다. 실제 제타에서 새 응답 생성부터 후보 반영까지의 전체 흐름은 추가 검증이 필요합니다.
- **사이드 패널 UI** — 다크 모드의 주요 선택 상태를 회색으로 표시하고, 동료·인벤토리·메모의 제목과 목록 시작선을 맞췄습니다. Chromium에서 240·340·520px 너비로 탭 정렬과 가로 스크롤 여부를 확인했습니다.
- **제출 빌드** — 설치용 ZIP 생성과 단위 테스트 14개 통과를 확인했습니다. 스크린샷은 설치된 확장의 내장 시나리오를 실행해 캡처했습니다. [UI 디자인](DESIGN.md) · [개발 기록](docs/DEV_LOG.md)

## 알려진 제약 사항

- 제타와의 연결은 현재 브라우저에 렌더링된 DOM을 읽는 방식입니다. 제타의 비공개 API와 DB에 연결하지 않으므로 과거 대화 전체를 불러오거나 서버의 게임 상태를 동기화할 수 없습니다. 제타의 DOM이 바뀌면 연결과 후보 추출에 영향을 줄 수 있습니다.
- 후보는 같은 내용이 연속 조회된 활성 응답의 완료형 한국어 내레이션을 대상으로 합니다. 예시는 `서하가 일행에 합류했다.`, `당신은 생수 2개를 획득했다.`입니다. 다른 표현이나 유형은 수동으로 기록할 수 있습니다.
- 되돌리기는 반영 이력이 있는 직전 PlayKit 변경에 적용됩니다. 원본 응답이 삭제되거나 화면 밖으로 사라진 경우 변경 여부를 확정하기 어렵습니다.
- 실제 방 기록은 현재 Chrome 프로필에만 저장되며 확장을 제거하면 삭제됩니다. 더미 등록은 패널의 현재 재생에만 반영되며, **처음으로** 또는 시나리오 변경 시 초기화됩니다.
