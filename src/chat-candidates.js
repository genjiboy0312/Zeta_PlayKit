function parsePlayKitChanges(text) {
  const name = '([가-힣A-Za-z0-9][가-힣A-Za-z0-9 -]{0,39}?)';
  const person = '([가-힣A-Za-z0-9][가-힣A-Za-z0-9 -]{0,23}?)';
  const player = '(?:당신|Guest|플레이어)(?:은|는|이|가)';
  const amount = '(?: ([1-9][0-9]*|한|두|세|네) ?(?:개|병|장|상자|묶음))';
  const count = (value) => ({ 한: 1, 두: 2, 세: 3, 네: 4 }[value] ?? Number(value));
  const completed = (body) => new RegExp(`^${body}[.]$`, 'u');
  const excluded = /뉴스|소식지|보도|기사|소문|공용|만약|가정|허위|제안|거절|예정|가능|추정|누군가|아무도|실패|잘못|것처럼/u;
  const rules = [
    [completed(`${person}(?:은|는|이|가) (?:짐을 챙겨 )?(?:(?:당신의 )?일행에 합류했다|동료가 되었다)`),
      ([, name]) => ({ type: 'companion.join', name })],
    [completed(`${person}(?:은|는|이|가) (?:[가-힣]+ (?:출구로|쪽으로) 가겠다며 )?(?:일행을 떠났다|일행에서 이탈했다)`),
      ([, name]) => ({ type: 'companion.leave', name })],
    [completed(`${player} (?:남은 )?${name}${amount}(?:을|를) ${person}에게 (?:건넸다|전달했다|넘겼다)`),
      ([, name, quantity, recipient]) => ({ type: 'item.transfer', name, quantity: count(quantity), recipient })],
    [completed(`${player} (?:남은 )?${name}${amount}(?:을|를) (?:꺼내 )?(?:다 )?(?:사용했다|소비했다|마셨다|먹었다)`),
      ([, name, quantity]) => ({ type: 'item.use', name, quantity: count(quantity) })],
    [completed(`${player} ${name}${amount}(?:을|를) (?:분실했다|잃어버렸다)`),
      ([, name, quantity]) => ({ type: 'item.lose', name, quantity: count(quantity) })],
    [completed(`${player} ${name}${amount}?(?:을|를) (?:획득했다|주웠다|챙겼다|가방에 넣었다)`),
      ([, name, quantity]) => ({ type: 'item.acquire', name, quantity: quantity ? count(quantity) : null })],
  ];

  // Discard quoted speech including interrupted quotations and keep only completed sentences.
  const narrative = text.replace(/“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|"[^"]*(?:"|$)/gu, ' ');
  const changes = [];
  for (const raw of narrative.match(/[^.!?\n]+[.!?]+/gu) ?? []) {
    const sentence = raw.trim().replace(/\s+/gu, ' ');
    if (sentence.length > 120 || excluded.test(sentence)) continue;
    for (const [pattern, toChange] of rules) {
      const match = pattern.exec(sentence);
      if (!match) continue;
      const change = toChange(match);
      if (change.quantity != null && !Number.isSafeInteger(change.quantity)) break;
      if (change.type.startsWith('companion.') && /^(당신|Guest|플레이어|그|그녀|그들|우리|일행|모두|동료)$/u.test(change.name)) break;
      if (change.type.startsWith('item.') && / [0-9]+ ?(?:개|병|장|상자|묶음)$/u.test(change.name)) break;
      changes.push(change);
      break;
    }
  }
  return changes;
}
