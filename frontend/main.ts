import "./style.css";
import { dictate } from "./mic";
import { frames, questions } from "../samples/presence.json";

const percent = (n: number) => Math.round(n * 100) + "%";
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const emotions = [
  "frustration",
  "joy",
  "relief",
  "sadness",
  "fear",
  "surprise",
] as const;
const windows = ["short", "long"] as const;
const colors = [
  "#ec684f",
  "#e9aa21",
  "#139c87",
  "#477cce",
  "#8757c1",
  "#d64d95",
];
const pad = (i: number) => String(i + 1).padStart(2, "0");
const label = (i: number) =>
  '<i style="background:' + colors[i] + '"></i>' + emotions[i];
const seek = $("#seek") as HTMLInputElement;
const dialog = $("dialog") as HTMLDialogElement;
const speed = $("#speed") as HTMLSelectElement;
let live = false;
const end = frames.length - 1;
let index = 4,
  timer = 0;
$("#legend").innerHTML = emotions
  .map(
    (_, i) =>
      `<button aria-pressed="false" title="Highlight ${emotions[i]}">${label(i)}</button>`,
  )
  .join("");
frames.forEach((f, i) => {
  const btn = document.createElement("button");
  btn.innerHTML = "<b>" + pad(i) + "</b><span></span>";
  btn.lastElementChild!.textContent = f.line;
  btn.onclick = () => jump(i);
  $("#lines").append(btn);
  $("#ticks").innerHTML += "<span>" + pad(i) + "</span>";
});
// Join adjacent widths with horizontal tangents. Only the seven knots are predictions.
function ribbon(values: number[], lane: number) {
  const end = values.length - 1;
  const y = 30 + lane * 60;
  const edge = (i: number, sign: number) => y + sign * values[i] * 26;
  let d = "M0 " + edge(0, -1);
  for (let i = 1; i <= end; i++)
    d +=
      " C" +
      (i * 100 - 50) +
      " " +
      edge(i - 1, -1) +
      " " +
      (i * 100 - 50) +
      " " +
      edge(i, -1) +
      " " +
      i * 100 +
      " " +
      edge(i, -1);
  d += " L" + end * 100 + " " + edge(end, 1);
  for (let i = end - 1; i >= 0; i--)
    d +=
      " C" +
      (i * 100 + 50) +
      " " +
      edge(i + 1, 1) +
      " " +
      (i * 100 + 50) +
      " " +
      edge(i, 1) +
      " " +
      i * 100 +
      " " +
      edge(i, 1);
  return d + "Z";
}
for (const w of windows) {
  const block = document.createElement("div");
  const paths = emotions
    .map(
      (e, j) =>
        '<path fill="' +
        colors[j] +
        '" d="' +
        ribbon(
          frames.map((f) => f[w].probabilities[e]),
          j,
        ) +
        '"/>',
    )
    .join("");
  block.innerHTML = `<h2>${w === "short" ? "Short" : "Long"} term <small>Last ${w === "short" ? 20 : 80} words</small></h2>
 <div class="plot"><div class="graph">
 <svg viewBox="0 0 600 360" preserveAspectRatio="none" aria-hidden="true">
 <defs><clipPath id="${w}"><rect width="0" height="360"/></clipPath></defs>
 ${frames.map((_, i) => `<path d="M${i * 100} 0v360" stroke="#e3e3dc"/>`).join("")}
 ${emotions.map((_, i) => `<path d="M0 ${30 + i * 60}h600" stroke="${colors[i]}" stroke-opacity=".32" stroke-dasharray="3 4"/>`).join("")}
 <g opacity=".18">${paths}</g><g clip-path="url(#${w})">${paths}</g></svg>
 <div class="cursor">${colors.map((c, i) => `<em style="border-color:${c};top:${((i + 0.5) * 100) / colors.length}%"></em>`).join("")}</div></div>
 <div class="trend" role="img"></div><div class="values"></div></div>`;
  $("#charts").append(block);
  const graph = block.querySelector<HTMLElement>(".graph")!;
  const scrub = (e: PointerEvent) => {
    if (live) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    jump(
      Math.round(
        Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * end,
      ),
    );
  };
  const trend = block.querySelector<HTMLElement>(".trend")!;
  for (const surface of [graph, trend]) {
    surface.addEventListener("pointerdown", (e) => {
      surface.setPointerCapture(e.pointerId);
      scrub(e as PointerEvent);
    });
    surface.addEventListener("pointermove", (e) => {
      if (surface.hasPointerCapture(e.pointerId)) scrub(e as PointerEvent);
    });
  }
}
type Probabilities = Reading["short"]["probabilities"];
type Point = { time: number; short: Probabilities; long: Probabilities };
const demoPoints = frames.map((f, i) => ({
  time: i,
  short: f.short.probabilities,
  long: f.long.probabilities,
}));
const points: Point[] = [];
let start = 0,
  elapsed = 0,
  tick = 0,
  highlight = -1;
const views = $("#views");
$("#capture").append(views);
for (const button of Array.from(views.querySelectorAll("button"))) {
  button.onclick = () => {
    document.body.classList.toggle("series", button.id === "series");
    for (const b of Array.from(views.querySelectorAll("button")))
      b.setAttribute("aria-pressed", String(b === button));
    drawTrends();
  };
}
$("#legend")
  .querySelectorAll("button")
  .forEach((button, i) => {
    button.onclick = () => {
      highlight = highlight === i ? -1 : i;
      $("#legend")
        .querySelectorAll("button")
        .forEach((b, j) =>
          b.setAttribute("aria-pressed", String(j === highlight)),
        );

      drawTrends();
    };
  });

function drawTrends() {
  for (const graph of Array.from(
    document.querySelectorAll(".graph g,.graph .cursor"),
  )) {
    Array.from(graph.children).forEach((el, i) => {
      if (el instanceof SVGElement || el instanceof HTMLElement)
        el.style.opacity = highlight < 0 || i === highlight ? "1" : "0.15";
    });
  }
  if (!document.body.classList.contains("series")) return;
  const data = live ? points : demoPoints;
  const max = live ? Math.max(5, Math.ceil(elapsed)) : end;
  const selected = live ? data.at(-1) : data[index];
  const x = (t: number) => (t / max) * 100;
  const y = (n: number) => (1 - n) * 100;
  const divisions = live
    ? matchMedia("(max-width:600px)").matches
      ? 2
      : 4
    : end;
  const ticks = Array.from({ length: divisions + 1 }, (_, i) => {
    const time = live ? Math.round((i * max) / divisions) : i;
    return `<small style="left:${x(time)}%">${live ? time + "s" : pad(i)}</small>`;
  }).join("");
  windows.forEach((w, i) => {
    const chart =
      $("#charts").children[i].querySelector<HTMLElement>(".trend")!;
    chart.setAttribute(
      "aria-label",
      (i ? "80" : "20") +
        " word probabilities by " +
        (live ? "elapsed seconds" : "replay moment"),
    );
    const paths = emotions.map((emotion, j) => {
      const coords = data
        .map((p) => x(p.time) + "," + y(p[w][emotion]))
        .join(" ");
      return `<polyline points="${coords}" stroke="${colors[j]}" stroke-width="${highlight === j ? 3 : 2}" opacity="${highlight < 0 || highlight === j ? 1 : 0.12}" fill="none" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`;
    });
    const markers = selected
      ? emotions
          .map((emotion, j) =>
            highlight >= 0 && highlight !== j
              ? ""
              : `<i style="background:${colors[j]};left:${x(selected.time)}%;top:${y(selected[w][emotion])}%"></i>`,
          )
          .join("")
      : "";
    chart.innerHTML = `<div class="axis">${[100, 75, 50, 25, 0].map((v) => `<small style="top:${100 - v}%">${v}%</small>`).join("")}</div><div class="ticks">${ticks}</div>
 ${selected ? `<div class="needle" style="left:${x(selected.time)}%"></div>` : ""}
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${paths.join("")}</svg>${markers}`;
  });
}
function render() {
  if (live) return;
  drawTrends();
  const pct = (index / end) * 100 + "%";
  seek.value = String(index + 1);
  seek.style.setProperty("--pos", pct);
  $("#number").textContent = pad(index) + " / " + pad(end);
  Array.from($("#lines").children).forEach((line, i) => {
    line.setAttribute("aria-current", String(index === i));
    $("#ticks").children[i].classList.toggle("active", index === i);
    if (index === i) {
      const box = $("#lines");
      const current = line as HTMLElement;
      const prior = current.previousElementSibling as HTMLElement | null;
      const showPrior =
        prior && box.clientHeight >= prior.clientHeight + current.clientHeight;
      box.scrollTop = showPrior ? prior.offsetTop : current.offsetTop;
    }
  });
  windows.forEach((w, i) => {
    const panel = $("#charts").children[i];
    panel.querySelector("rect")!.style.width = index * 100 + "px";
    panel.querySelector<HTMLElement>(".cursor")!.style.left = pct;
    panel.querySelector(".values")!.innerHTML = emotions
      .map(
        (e, j) =>
          "<div><span>" +
          label(j) +
          "</span><strong>" +
          percent(frames[index][w].probabilities[e]) +
          "</strong></div>",
      )
      .join("");
  });
  $("#play").innerHTML =
    '<svg viewBox="0 0 24 24" fill="currentColor">' +
    (timer
      ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'
      : '<path d="M7 4v16l13-8Z"/>') +
    "</svg>";
  $("#play").setAttribute("aria-label", timer ? "Pause" : "Play");
  $("#play").title = timer ? "Pause" : "Play";
}
function jump(i: number, play = false) {
  clearTimeout(timer);
  index = i;
  timer =
    play && index < end
      ? window.setTimeout(
          () => jump(index + 1, true),
          3200 / parseFloat(speed.value),
        )
      : 0;
  render();
}
$("#play").onclick = () => jump(!timer && index === end ? 0 : index, !timer);
$("#restart").onclick = () => jump(0, true);
seek.oninput = () => jump(seek.valueAsNumber - 1);
speed.onchange = () => jump(index, !!timer);
function openPanel(title: string, body: string) {
  jump(index);
  $("article").innerHTML = "<h1>" + title + "</h1>" + body;
  dialog.showModal();
  dialog.scrollTop = 0;
}
$("#close").onclick = () => dialog.close();
$("#help").onclick = () =>
  openPanel(
    "Reading the charts",
    `<p>Time series shows independent Jev probabilities from 0% to 100%. Tap an emotion above the chart to highlight it, then tap again to reset. Live time starts when listening begins. Points mark when results arrive. Lines connect observations, including across pauses.</p><p>Each numbered moment adds one transcript line. Click a line or drag across either chart to compare the last 20 and 80 words available at that point.</p><p>Thicker ribbons mean Jev assigns a higher probability that the words express that emotion. Each question is independent, so percentages can add up to more than 100%. A vivid earlier event can stay visible in the longer window after a topic change.</p><p>The vertical line marks the selected reading. Pale ribbons preview later readings. Curves connect measured points for readability. Spacing and playback speed are illustrative.</p><p>In dictation mode, the right edge shows the latest classified excerpt. The ribbons follow up to 30 recent readings. Jev evaluates words alone, not vocal tone or the speaker’s internal state. Inspect shows the selected replay moment or latest live reading.</p>`,
  );

type Reading = Pick<(typeof frames)[number], "short" | "long">;
const history: Reading[] = [];
function escapeText(value: string) {
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
$("#inspect").onclick = () => {
  const reading = live ? history.at(-1) : frames[index];
  if (!reading) return;
  openPanel(
    live ? "Latest reading" : "Moment " + pad(index),
    windows
      .map((w) => {
        const r = reading[w];
        return `<h2>${w === "short" ? "Short" : "Long"} term <small>${r.state.split(" ").length} words · ${r.latency_ms} ms</small></h2><p>${escapeText(r.state)}</p>
 <table><thead><tr><th>Emotion</th><th>Yes</th><th>No</th></tr></thead><tbody>${emotions.map((e, j) => `<tr><td>${label(j)}</td><td>${percent(r.probabilities[e])}</td><td>${percent(1 - r.probabilities[e])}</td></tr>`).join("")}</tbody></table>`;
      })
      .join("") +
      `<p>${reading.short.model} · Noul probabilities for each excerpt. Several emotions can be present together.</p><details><summary>Exact questions</summary>${emotions.map((e) => "<p>" + questions[e] + "</p>").join("")}</details>`,
  );
};
function drawLive() {
  windows.forEach((w, i) => {
    const panel = $("#charts").children[i];
    const svg = panel.querySelector("svg")!;
    const count = Math.max(1, history.length - 1);
    const paths = emotions
      .map((e, j) => {
        const values = history.map((r) => r[w].probabilities[e]);
        if (!values.length) return "";
        if (values.length === 1) values.unshift(values[0]);
        return `<path transform="scale(${6 / count} 1)" fill="${colors[j]}" d="${ribbon(values, j)}"/>`;
      })
      .join("");
    svg.querySelector("g")!.innerHTML = "";
    svg.querySelectorAll("g")[1].innerHTML = paths;
    panel.querySelector("rect")!.style.width = "600px";
    panel.querySelector<HTMLElement>(".cursor")!.style.left = "100%";
    panel.querySelector(".values")!.innerHTML = emotions
      .map(
        (e, j) =>
          "<div><span>" +
          label(j) +
          "</span><strong>" +
          (history.length
            ? percent(history.at(-1)![w].probabilities[e])
            : "···") +
          "</strong></div>",
      )
      .join("");
  });
  drawTrends();
}
const mic = $("#mic") as HTMLButtonElement;
const speech = $("#speech");
const inspect = $("#inspect") as HTMLButtonElement;
let stop: (() => void) | undefined;
if (location.host !== "127.0.0.1:8765") {
  mic.textContent = "Open dictation";
  $("#status").textContent =
    "Live input requires the local server (uv run python live.py).";
  mic.onclick = () => location.assign("http://127.0.0.1:8765/");
} else
  mic.onclick = () => {
    if (stop) {
      stop();
      return;
    }
    jump(index);
    live = true;
    history.length = 0;
    points.length = 0;
    elapsed = 0;
    document.body.classList.add("live");
    $("#lines").hidden = true;
    speech.hidden = false;
    speech.textContent = "Waiting for speech…";
    $(".tag").textContent = "Microphone · OpenAI + Jev";
    $("h1").textContent = "Live dictation";
    $("#number").textContent = "";
    $("#demo").hidden = true;
    $("footer span").textContent = "Latest Jev readings";
    mic.textContent = "Cancel";
    inspect.disabled = true;
    $("#status").textContent =
      "Connecting · Allow microphone access when prompted";
    drawLive();
    let revision = 0;
    stop = dictate(
      (data) => {
        if (data.listening) {
          start = performance.now();
          tick = window.setInterval(() => {
            elapsed = (performance.now() - start) / 1000;
            drawTrends();
          }, 1000);
          mic.textContent = "Stop dictation";
          $("#status").textContent =
            "Listening · OpenAI transcription · Jev probabilities";
        } else if (data.stopping) {
          mic.disabled = true;
          $("#status").textContent = "Finalizing transcript…";
        } else if (data.text) {
          revision = data.revision;
          speech.textContent = data.text;
          speech.scrollTop = speech.scrollHeight;
          $("#number").textContent = data.text.split(/\s+/).length + " words";
        } else if (data.short && data.revision === revision) {
          elapsed = (performance.now() - start) / 1000;
          points.push({
            time: elapsed,
            short: data.short.probabilities,
            long: data.long.probabilities,
          });
          history.push(data);
          if (history.length > 30) history.shift();
          drawLive();
          inspect.disabled = false;
        }
      },
      (message) => {
        clearInterval(tick);
        stop = undefined;
        mic.disabled = false;
        mic.textContent = "Start dictation";
        $("#status").textContent = message;
        if (!revision) speech.textContent = "No transcript";
        $("#demo").hidden = false;
      },
    );
  };
$("#demo").onclick = () => location.reload();
render();
document.fonts.ready.then(() => {
  render();
  requestAnimationFrame(() => document.body.classList.add("ready"));
});
