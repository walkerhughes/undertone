import "./style.css";
import { dictate } from "./mic";
import { frames, questions } from "../samples/presence.json";

const percent = (n: number) => Math.round(n * 100) + "%";
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const emotions = ["frustration", "joy", "relief"] as const;
const windows = ["short", "long"] as const;
const colors = ["#ec684f", "#e9aa21", "#139c87"];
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
  .map((_, i) => "<span>" + label(i) + "</span>")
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
 <svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
 <defs><clipPath id="${w}"><rect width="0" height="180"/></clipPath></defs>
 ${frames.map((_, i) => `<path d="M${i * 100} 0v180" stroke="#e3e3dc"/>`).join("")}
 ${emotions.map((_, i) => `<path d="M0 ${30 + i * 60}h600" stroke="${colors[i]}" stroke-opacity=".32" stroke-dasharray="3 4"/>`).join("")}
 <g opacity=".18">${paths}</g><g clip-path="url(#${w})">${paths}</g></svg>
 <div class="cursor">${colors.map((c) => '<em style="border-color:' + c + '"></em>').join("")}</div></div>
 <div class="values"></div></div>`;
  $("#charts").append(block);
  const graph = block.querySelector<HTMLElement>(".graph")!;
  const scrub = (e: PointerEvent) => {
    if (live) return;
    const r = graph.getBoundingClientRect();
    jump(
      Math.round(
        Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * end,
      ),
    );
  };
  graph.addEventListener("pointerdown", (e) => {
    graph.setPointerCapture(e.pointerId);
    scrub(e as PointerEvent);
  });
  graph.addEventListener("pointermove", (e) => {
    if (graph.hasPointerCapture(e.pointerId)) scrub(e as PointerEvent);
  });
}
function render() {
  if (live) return;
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
    "Reading the ribbons",
    `<p>Each numbered moment adds one transcript line. Click a line or drag across either chart to compare the last 20 and 80 words available at that point.</p><p>Thicker ribbons mean Jev assigns a higher probability that the words express that emotion. Each question is independent, so percentages can add up to more than 100%. A vivid earlier event can stay visible in the longer window after a topic change.</p><p>The vertical line marks the selected reading. Pale ribbons preview later readings. Curves connect measured points for readability. Spacing and playback speed are illustrative.</p><p>In dictation mode, the right edge shows the latest classified excerpt. The ribbons follow up to 30 recent readings. Jev evaluates words alone, not vocal tone or the speaker’s internal state. Inspect any moment to see the exact inputs.</p>`,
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
          history.push(data);
          if (history.length > 30) history.shift();
          drawLive();
          inspect.disabled = false;
        }
      },
      (message) => {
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
