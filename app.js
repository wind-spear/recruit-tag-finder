import { createRecruitment, fullTag, PROFESSIONS, RANGES, TOP_TAG } from "./recruitment.mjs";

const clearButton = document.querySelector("#clear");
const selection = document.querySelector("#selection");
const loadStatus = document.querySelector("#load-status");
const graph = document.querySelector("#graph");
const canvas = graph.querySelector("canvas");
const results = document.querySelector("#results");
const professions = document.querySelector("#professions");
const ranges = document.querySelector("#ranges");
const elite = document.querySelector("#elite");
const traits = document.querySelector("#traits");
const otherTraits = document.querySelector("#other-traits");
const singleTraits = document.querySelector("#single-traits");

async function loadJSON(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function drawConnectors(pairs, buttons, chosen) {
  const pixelRatio = window.devicePixelRatio || 1;
  const width = Math.round(graph.clientWidth * pixelRatio);
  const height = Math.round(graph.clientHeight * pixelRatio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.clearRect(0, 0, graph.clientWidth, graph.clientHeight);
  context.lineCap = "round";

  // Offsets keep canvas coordinates aligned with the tags after rotation.
  const positions = new Map();
  for (const [tag, button] of buttons) {
    let left = 0;
    let top = 0;
    for (let element = button; element !== graph; element = element.offsetParent) {
      left += element.offsetLeft;
      top += element.offsetTop;
    }
    positions.set(tag, {
      x: left + button.offsetWidth / 2,
      top,
      bottom: top + button.offsetHeight,
      width: button.offsetWidth,
    });
  }
  const scale = positions.values().next().value.width / 36;
  const colors = getComputedStyle(graph);
  const maxDepth = Number.parseFloat(colors.getPropertyValue("--connector-depth")) || Infinity;
  for (const count of [0, 1, 2]) {
    context.globalAlpha = count === 0 ? 0.35 : 1;
    context.lineWidth = [2.2, 3, 7.2][count] * scale;
    context.setLineDash(count === 1 ? [7 * scale, 13 * scale] : []);
    for (const { tags, rarity } of pairs) {
      if (tags.filter(tag => chosen.has(tag)).length !== count) continue;
      const [a, b] = tags.map(tag => positions.get(tag));
      context.strokeStyle = colors.getPropertyValue(rarity === 5 ? "--orange" : "--purple").trim();
      context.beginPath();
      if (Math.abs(a.top - b.top) < 1) {
        const left = Math.min(a.x, b.x), right = Math.max(a.x, b.x);
        const chord = right - left;
        if (chord === 0) continue;
        const depth = Math.min(maxDepth, chord / 2, 74 * scale, 28 * scale + chord * 0.078);
        const radius = chord ** 2 / (8 * depth) + depth / 2;
        const y = a.bottom - 1;
        const centerX = (left + right) / 2;
        const centerY = y + depth - radius;
        context.arc(centerX, centerY, radius,
          Math.atan2(y - centerY, left - centerX), Math.atan2(y - centerY, right - centerX), true);
      } else {
        const [upper, lower] = a.top < b.top ? [a, b] : [b, a];
        context.moveTo(upper.x, upper.bottom - 1);
        context.lineTo(lower.x, lower.top + 1);
      }
      context.stroke();
    }
  }
}

function mount(model) {
  const chosen = new Set();
  const buttons = new Map();

  function render() {
    for (const { tag, selected, enabled, accent } of model.buttonStates(chosen)) {
      const button = buttons.get(tag);
      button.setAttribute("aria-pressed", String(selected));
      button.disabled = !enabled;
      button.dataset.accent = accent;
    }
    clearButton.disabled = chosen.size === 0;
    selection.textContent = chosen.size > 0
      ? [...chosen].map(fullTag).join("、") + `（${chosen.size}/5）`
      : "0/5";

    const sections = model.refinements(chosen).map(lines => {
      const section = document.createElement("section");
      for (const line of lines) {
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        section.append(paragraph);
      }
      return section;
    });
    results.replaceChildren(...sections);
    drawConnectors(model.pairs, buttons, chosen);
  }

  function clear() {
    if (chosen.size === 0) return;
    chosen.clear();
    render();
  }

  for (const tag of model.tags) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tag";
    button.dataset.tag = tag;
    const isSingle = model.singles.has(tag);
    if (isSingle) button.dataset.border = "four";
    if (tag === TOP_TAG) button.dataset.border = "five";
    button.title = fullTag(tag);
    button.setAttribute("aria-label", button.title);
    button.textContent = Array.from(tag)[0];
    button.addEventListener("click", () => {
      if (chosen.has(tag)) chosen.delete(tag);
      else if (chosen.size < 5) chosen.add(tag);
      render();
    });
    buttons.set(tag, button);
    const group = tag === TOP_TAG ? elite : PROFESSIONS.has(tag) ? professions : RANGES.has(tag) ? ranges : isSingle ? singleTraits : otherTraits;
    group.append(button);
  }

  traits.style.setProperty("--trait-columns", Math.max(otherTraits.childElementCount, singleTraits.childElementCount));

  clearButton.addEventListener("click", clear);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") clear();
  });
  document.addEventListener("click", event => {
    if (!event.target.closest("button, #results, header, .selection")) clear();
  });
  const redraw = () => drawConnectors(model.pairs, buttons, chosen);
  new ResizeObserver(redraw).observe(graph);
  window.addEventListener("resize", redraw);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", redraw);
  loadStatus.hidden = true;
  graph.hidden = false;
  render();
}

Promise.all([loadJSON("./assets/recruitment.json"), loadJSON("./assets/top-operators.json")])
  .then(([rules, operators]) => mount(createRecruitment(rules, operators)))
  .catch(error => {
    loadStatus.textContent = "求人データを読み込めませんでした。ページを再読み込みしてください。";
    console.error(error);
  });
