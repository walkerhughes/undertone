import "./style.css";
import { frames, questions } from "../samples/windows.json";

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
  const y = 30 + lane * 60;
  const edge = (i: number, sign: number) => y + sign * values[i] * 8.7;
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
  d += " L600 " + edge(end, 1);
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
          frames.map((f) => f[w].answers[e].score),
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
          frames[index][w].answers[e].score.toFixed(2) +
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
    `<p>Each numbered moment adds one transcript line. Click a line or drag across either chart to compare the last 20 and 80 words available at that point.</p><p>Thicker ribbons mean stronger expression in the words. Jev scores each emotion independently from 0 (none) to 3 (emphatic). A vivid earlier event can stay visible in the longer window after a topic change.</p><p>The vertical line marks the selected reading. Pale ribbons preview later readings. Curves connect measured points for readability. Spacing and playback speed are illustrative.</p><p>These are recorded scores for entire excerpts, not judgments about vocal tone or the speaker’s internal state. Inspect any moment to see the exact inputs.</p>`,
  );
$("#inspect").onclick = () =>
  openPanel(
    "Moment " + pad(index),
    windows
      .map((w) => {
        const r = frames[index][w];
        return `<h2>${w === "short" ? "Short" : "Long"} term <small>${r.state.split(" ").length} words · ${r.latency_ms} ms</small></h2><p>${r.state}</p>
 <table><thead><tr><th>Emotion</th><th>Score</th><th>Conf.</th><th>P(0)</th><th>P(1)</th><th>P(2)</th><th>P(3)</th></tr></thead>
 <tbody>${emotions
   .map((e, j) => {
     const a = r.answers[e];
     return (
       "<tr><td>" +
       label(j) +
       "</td>" +
       [a.score, a.confidence, ...Object.values(a.probabilities)]
         .map((v) => "<td>" + v.toFixed(2) + "</td>")
         .join("") +
       "</tr>"
     );
   })
   .join("")}</tbody></table>`;
      })
      .join("") +
      `<p>Recorded SDK round trips · ${frames[index].short.model}. Confidence and level probabilities are separate from intensity.</p><details><summary>Questions and scoring rubric</summary>${emotions.map((e) => "<p>" + questions[e].instructions + '</p><ol start="0">' + questions[e].criteria.map((c) => "<li>" + c + "</li>").join("") + "</ol>").join("")}</details>`,
  );
render();

document.fonts.ready.then(() => {
  render();
  requestAnimationFrame(() => document.body.classList.add("ready"));
});
