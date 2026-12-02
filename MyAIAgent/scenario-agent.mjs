import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const referenceCharacters = {
  eve: {
    name: '이브',
    background: '세린 그룹을 조사하러 서울에 들어왔다가 고립된 러시아 PMC 용병. 침착하게 탈출을 모색한다.',
  },
  ash: {
    name: '애쉬',
    faction: '애신 유니온',
    background: '러시아 PMC 지휘관 출신으로 봉쇄 뒤 도심 상가를 장악하고 애신 유니온을 이끈다. 거칠고 냉혹하다.',
  },
  sable: {
    name: '세이블',
    faction: '그레이 울프',
    background: '전직 한국군 특수부대 저격수. 서울 남쪽 산지에서 그레이 울프를 이끌며 외부인을 경계한다.',
  },
  raven: {
    name: '레이븐',
    faction: '센티넬',
    background: '전직 경찰 특공대 지휘관. 서쪽 공항의 센티넬을 이끌며 세린 그룹 자료 은폐를 조건으로 암거래를 진행한다. 냉철하며 이익을 우선한다.',
  },
};

export const scenarios = {
  'mock-shelter': {
    title: '빗물 아래의 대피소',
    intro: '봉쇄된 서울의 한 지하 대피소. 홀로 대피하던 유진이 당신의 일행에 합류했다. 유진은 복도 끝에서 인기척이 들리자 멈춰 섰다.',
    openingEvents: [{ type: 'companion.join', name: '유진' }],
    steps: [
      [{
        action: '복도 끝의 낯선 사람에게 같이 가자고 제안한다.',
        reply: '유진이 낮게 말했다. “아직 저 사람을 믿을 이유가 없어.” 낯선 사람 서하는 고개를 저었다. “지금은 같이 갈 수 없어요.”',
      }, {
        action: '서하가 함께 갈 의향이 있는지만 물어본다.',
        reply: '서하가 문 옆에 서서 잠시 생각에 잠겼다. “아직은 모르겠어요. 조금만 시간을 줘요.”',
      }],
      [{
        action: '배수로 지도를 같이 보고 동행을 다시 제안한다.',
        reply: '서하가 지도에 표시된 길을 확인하고 말했다. “좋아요. 같이 가요.” 서하는 짐을 챙겨 일행에 합류했다.',
        events: [{ type: 'companion.join', name: '서하' }],
      }],
      [{
        action: '대피소 보급함을 확인한다.',
        reply: '보급함에서 생수 두 병을 꺼냈다. 당신은 생수 2개를 가방에 넣었다.',
        events: [{ type: 'item.acquire', owner: 'player', item: '생수', quantity: 2 }],
      }],
      [{
        action: '생수 한 병을 마신다.',
        reply: '당신은 생수 1개를 꺼내 다 마셨다.',
        events: [{ type: 'item.use', owner: 'player', item: '생수', quantity: 1 }],
      }],
      [{
        action: '남은 생수를 서하에게 건넨다.',
        reply: '당신은 남은 생수 1개를 서하에게 건넸다. 서하는 생수를 자기 가방에 넣었다.',
        events: [{ type: 'item.transfer', from: 'player', to: '서하', item: '생수', quantity: 1 }],
      }],
      [{
        action: '선반에 남은 붕대를 챙긴다.',
        reply: '당신은 선반에 흩어진 붕대를 가방에 쓸어 담았다. 어두워서 몇 개인지는 셀 수 없었다.',
        events: [{ type: 'item.acquire', owner: 'player', item: '붕대', quantity: null }],
      }],
      [{
        action: '복도를 건너며 서하에게 물이 필요한지 묻는다.',
        reply: '유진이 빈 진열대를 가리켰다. “여기에 생수가 더 있었으면 좋았을 텐데.” 서하는 가방을 확인했지만 아무것도 꺼내지 않았다.',
      }],
      [{
        action: '갈림길에서 서하와 헤어진다.',
        reply: '서하는 동쪽 출구로 가겠다며 일행을 떠났다. 서하의 가방은 그대로 어깨에 걸려 있었다.',
        events: [{ type: 'companion.leave', name: '서하' }],
      }],
    ],
  },
  'mock-concourse': {
    title: '불 꺼진 지하통로',
    intro: '봉쇄된 서울의 다른 날 밤. 당신은 혼자 지하통로의 정전된 안내판 앞에 섰다.',
    openingEvents: [],
    steps: [
      [{
        action: '안내 데스크 서랍을 살핀다.',
        reply: '당신은 서랍에서 손전등 1개를 찾아 챙겼다.',
        events: [{ type: 'item.acquire', owner: 'player', item: '손전등', quantity: 1 }],
      }],
      [{
        action: '계단을 올라가 가방을 확인한다.',
        reply: '계단을 오르는 사이 손전등 1개가 철제 발판 틈으로 떨어졌다. 끝내 회수하지 못했다.',
        events: [{ type: 'item.lose', owner: 'player', item: '손전등', quantity: 1 }],
      }],
    ],
  },
  'mock-checkpoint': {
    title: '새벽의 중계소',
    intro: '봉쇄된 서울의 폐쇄된 중계소. 임시 연락관 다온이 무전기와 지도, 발견물 기록을 책상에 펼쳤다.',
    openingEvents: [],
    referenceCharacters,
    steps: [
      [{
        action: '중계소 무전기를 켜고 수신된 연락을 듣는다.',
        reply: '중계소에 남겨진 교신 기록에는 이브가 서울을 빠져나갈 방법을 찾고 있다고 적혀 있다. 이어 연락관 다온이 남쪽 임시 진료소에 붕대가 필요하다는 새 요청을 읽어 준다.',
        worldEvents: [{ type: 'radio.received', sender: '다온', location: '남쪽 임시 진료소', request: '붕대 지원' }],
      }],
      [{
        action: '중계소 공용 보급함의 붕대를 그레이 울프 쪽 진료소에 전달한다.',
        reply: '진료소 담당자가 붕대를 인수하자 세이블의 그레이 울프와 관계가 0에서 +10으로 올랐다. 같은 보급품을 기다리던 애신 유니온과는 0에서 -6으로 떨어졌다. 센티넬과의 관계는 0이다.',
        worldEvents: [
          { type: 'faction.reputation', faction: '그레이 울프', previous: 0, current: 10, reason: '임시 진료소에 공용 붕대 전달' },
          { type: 'faction.reputation', faction: '애신 유니온', previous: 0, current: -6, reason: '요청한 붕대가 다른 곳에 전달됨' },
        ],
      }, {
        action: '붕대 지원 요청을 게시판에 옮겨 적고 보급함은 닫아 둔다.',
        reply: '당신은 요청만 게시판에 옮겨 적었다. 붕대 전달은 이루어지지 않았고 세 세력과의 관계 기록은 모두 0이다.',
      }],
      [{
        action: '서울 지도에 새로 들어온 구역 소식을 확인한다.',
        reply: '지도에 애쉬가 이끄는 애신 유니온의 도심 상가, 세이블의 그레이 울프가 있는 남쪽 산지, 레이븐의 센티넬이 있는 서쪽 공항이 표시된다. 중계소 앞 임시 통로는 침수 보고가 들어와 통과 가능에서 폐쇄로 바뀌었다.',
        worldEvents: [{ type: 'map.updated', location: '중계소 앞 임시 통로', previous: '통과 가능', current: '폐쇄', reason: '침수 보고' }],
      }],
      [{
        action: '중계소 소식지에 올라온 보급 관련 기사를 읽는다.',
        reply: '소식지는 “외지인이 진료소의 보급품을 모조리 가져갔다”라고 주장한다. 다온은 확인된 기록이 없다고 덧붙인다. 기사를 읽는 동안 누구도 소지품을 받거나 잃지 않았다.',
        worldEvents: [{ type: 'news.published', outlet: '중계소 소식지', claim: '외지인이 진료소의 보급품을 모두 가져갔다', status: 'unverified' }],
      }],
      [{
        action: '안내 데스크에서 발견한 출입증과 작업 기록을 대조한다.',
        reply: '출입증과 작업 일지에 적힌 이름은 둘 다 해준이었다. 다온은 일지에서 해준이 중계소 설비를 맡았던 정비 담당자였음을 확인했다. 문서는 안내 데스크에 그대로 두었다.',
        worldEvents: [{ type: 'identity.verified', subject: '해준', occupation: '중계소 정비 담당자', evidence: ['중계소 출입증', '작업 일지'] }],
      }],
    ],
  },
};

export function createScenarioAgent(roomId) {
  if (!Object.hasOwn(scenarios, roomId)) {
    throw new RangeError(`알 수 없는 더미 채팅방: ${roomId}`);
  }

  const { title, intro, openingEvents, steps, referenceCharacters } = scenarios[roomId];
  let stepIndex = 0;

  function scene(turnId, action, reply, events, worldEvents) {
    const messages = [];
    if (action) {
      messages.push({ id: `${roomId}:${turnId}:user`, role: 'user', text: action });
    }
    const assistantId = `${roomId}:${turnId}:assistant`;
    messages.push({ id: assistantId, role: 'assistant', text: reply });

    return {
      messages,
      expectedEvents: events.map((event) => ({ ...event, messageId: assistantId })),
      ...(worldEvents && {
        worldEvents: worldEvents.map((event) => ({ ...structuredClone(event), messageId: assistantId })),
      }),
    };
  }

  return {
    roomId,
    title,
    ...(referenceCharacters && { referenceCharacters: structuredClone(referenceCharacters) }),
    opening: scene('0', null, intro, openingEvents),
    choices() {
      return (steps[stepIndex] ?? []).map(({ action }) => action);
    },
    next(choice) {
      const options = steps[stepIndex];
      if (!options) throw new RangeError('시나리오가 끝났습니다.');
      if (!Number.isInteger(choice) || choice < 1 || choice > options.length) {
        throw new RangeError(`1부터 ${options.length}까지 입력하세요.`);
      }

      const { action, reply, events = [], worldEvents } = options[choice - 1];
      stepIndex += 1;
      return scene(`${stepIndex}.${choice}`, action, reply, events, worldEvents);
    },
  };
}

function exportTranscript(roomId) {
  const agent = createScenarioAgent(roomId);
  const turns = [agent.opening];
  while (agent.choices().length > 0) turns.push(agent.next(1));
  return {
    roomId,
    title: agent.title,
    ...(agent.referenceCharacters && { referenceCharacters: agent.referenceCharacters }),
    turns,
  };
}

async function main() {
  const { values } = parseArgs({
    options: { room: { type: 'string' }, json: { type: 'boolean' } },
  });

  if (values.json) {
    const roomIds = values.room ? [values.room] : Object.keys(scenarios);
    console.log(JSON.stringify(roomIds.map(exportTranscript), null, 2));
    return;
  }

  const agent = createScenarioAgent(values.room ?? 'mock-shelter');
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let latest = agent.opening;

  function printTurn() {
    for (const message of latest.messages) {
      const speaker = message.role === 'user' ? '나' : '시나리오';
      console.log(`${speaker} [${message.id}] ${message.text}`);
    }
  }

  function printChoices() {
    const choices = agent.choices();
    console.log();
    choices.forEach((action, index) => console.log(`${index + 1}. ${action}`));
    console.log(choices.length === 0 ? '시나리오 완료 · r 다시 표시 · q 종료' : '번호 선택 · r 다시 표시 · q 종료');
  }

  try {
    console.log(`[더미] ${agent.title} (${agent.roomId})`);
    printTurn();
    printChoices();

    for await (const line of lines) {
      const input = line.trim();
      if (input === 'q') break;
      if (input !== 'r') {
        if (!/^\d+$/.test(input) || Number(input) < 1 || Number(input) > agent.choices().length) {
          console.log('표시된 선택지 번호나 r, q를 입력하세요.');
          continue;
        }
        latest = agent.next(Number(input));
      }
      printTurn();
      printChoices();
    }
  } finally {
    lines.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
