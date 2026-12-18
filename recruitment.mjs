export const TOP_TAG = "上級エリート";
export const PROFESSIONS = new Set(["前衛", "狙撃", "重装", "医療", "補助", "術師", "特殊", "先鋒"]);
export const RANGES = new Set(["近距離", "遠距離"]);

export function fullTag(tag) {
  return PROFESSIONS.has(tag) ? tag + "タイプ" : tag;
}

export function createRecruitment({ tags, r4, r5, r5Ops }, { operators }) {
  const allTags = [...tags, TOP_TAG];
  const singles = new Set(r4.filter(group => group.length === 1).map(([tag]) => tag));
  const fiveRules = r5.map((tags, index) => ({ tags, rarity: 5, operators: r5Ops[index] }));
  const rules = [
    ...fiveRules,
    ...r4.filter(group => group.length === 1 || !group.some(tag => singles.has(tag)))
      .map(tags => ({ tags, rarity: 4 })),
  ];
  const pairs = rules.filter(rule => rule.tags.length === 2);
  const usable = new Set([...rules.flatMap(rule => rule.tags), TOP_TAG]);
  const topTags = new Set(operators.flatMap(operator => operator.tags));
  const operatorTags = new Map();
  for (const rule of fiveRules) {
    for (const name of rule.operators) {
      if (!operatorTags.has(name)) operatorTags.set(name, new Set());
      for (const tag of rule.tags) operatorTags.get(name).add(tag);
    }
  }

  function buttonStates(chosen) {
    const topSelected = chosen.has(TOP_TAG);
    return allTags.map(tag => {
      const selected = chosen.has(tag);
      const topMatch = topSelected && topTags.has(tag);
      const matches = rules.filter(rule => rule.tags.every(anchor => anchor === tag || chosen.has(anchor)));
      const enabled = (usable.has(tag) || topMatch) && (selected || (chosen.size < 5
        && (chosen.size < 4 || topMatch || matches.length > 0)));
      const matchingTag = matches.filter(rule => rule.tags.includes(tag));
      const accent = tag === TOP_TAG || topMatch || matchingTag.some(rule => rule.rarity === 5)
        ? 5 : matchingTag.length > 0 ? 4 : 0;
      return { tag, selected, enabled, accent };
    });
  }

  function topRefinements(chosen) {
    const matches = [];
    const selected = tags.filter(tag => chosen.has(tag));
    for (const [index, first] of selected.entries()) {
      const candidates = operators.filter(operator => operator.tags.includes(first));
      if (candidates.length > 0 && candidates.length < operators.length) {
        matches.push({ tags: [first], candidates });
      }
      for (const second of selected.slice(index + 1)) {
        const narrowed = candidates.filter(operator => operator.tags.includes(second));
        if (narrowed.length > 0 && narrowed.length < operators.length) {
          matches.push({ tags: [first, second], candidates: narrowed });
        }
      }
    }
    matches.sort((a, b) => a.candidates.length - b.candidates.length || b.tags.length - a.tags.length);
    return matches.map(match => {
      const combination = [TOP_TAG, ...match.tags].map(fullTag).join(" ＋ ");
      return combination + " → " + match.candidates.map(operator => operator.name).join("、");
    });
  }

  function refinements(chosen) {
    const sections = [];
    if (chosen.has(TOP_TAG)) {
      const lines = topRefinements(chosen);
      if (lines.length > 0) sections.push(lines);
    }
    for (const rule of fiveRules) {
      if (rule.operators.length < 2 || !rule.tags.every(tag => chosen.has(tag))) continue;
      const options = [];
      for (const tag of tags) {
        if (rule.tags.includes(tag)) continue;
        const evidence = fiveRules.filter(pair => pair.tags.includes(tag) && pair.tags.every(anchor =>
          anchor === tag || rule.operators.every(name => operatorTags.get(name).has(anchor))));
        if (evidence.length === 0) continue;
        const remaining = rule.operators.filter(name => evidence.every(pair => pair.operators.includes(name)));
        if (remaining.length === 0 || remaining.length === rule.operators.length) continue;
        const status = chosen.has(tag) ? "（選択済み）" : "";
        options.push(fullTag(tag) + status + " → " + remaining.join("、"));
      }
      if (options.length === 0) continue;
      const combination = rule.tags.map(fullTag).join(" ＋ ");
      sections.push([
        "★5確定：" + combination + " → " + rule.operators.join("、"),
        "追加タグで絞り込み：" + options.join(" ／ "),
      ]);
    }
    return sections;
  }

  return { tags: allTags, singles, pairs, buttonStates, refinements };
}
