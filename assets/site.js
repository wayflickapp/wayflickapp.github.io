"use strict";

const stillness = matchMedia("(prefers-reduced-motion: reduce)");

/** The list of languages closes on a click elsewhere and on Escape, and remembers what was chosen. */
function runLanguages(list) {
  document.addEventListener("click", (event) => { if (!list.contains(event.target)) list.open = false; });
  list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    list.open = false;
    list.firstElementChild.focus();
  });
  list.addEventListener("toggle", () => list.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" }));
  for (const link of list.querySelectorAll("a")) {
    link.addEventListener("click", () => {
      // Private windows may refuse storage; the page still opens in the language of the link.
      try { localStorage.setItem("lang", link.lang); } catch { return; }
    });
  }
}

/**
 * Depth: a layer lags behind the page by its share of the scroll and leans after the pointer.
 * The first screen is drawn for the moment its lower edge is in sight, everything else for the middle of the window.
 */
function runDepth(elements) {
  const layers = [...elements].map((element) => ({
    element, drift: Number(element.dataset.drift), lean: Number(element.dataset.lean ?? 0),
    hero: element.closest(".hero"), scenery: element.closest(".scenery") !== null, home: 0, height: 0,
  }));
  const place = { scroll: scrollY, x: 0, y: 0 };
  const pointer = { x: 0, y: 0 };
  let running = false;

  const paint = () => {
    const strength = Math.min(1, 0.45 + innerWidth / 2400);
    // Pictures stand next to text and must not reach it: the limits are smaller than the gaps in the styles.
    const room = innerWidth > 860 ? 34 : 14;
    for (const { element, drift, lean, scenery, home, height } of layers) {
      const travel = place.scroll - home;
      if (Math.abs(travel) > innerHeight * 1.5 + height) continue;
      const lag = travel * drift * strength;
      const shift = scenery ? lag : Math.max(-room, Math.min(room, lag));
      element.style.transform = `translate3d(${(-place.x * lean).toFixed(1)}px, ${(shift - place.y * lean * 0.4).toFixed(1)}px, 0)`;
    }
  };
  const step = () => {
    let left = 0;
    for (const [key, target] of [["scroll", scrollY], ["x", pointer.x], ["y", pointer.y]]) {
      const gap = target - place[key];
      place[key] = Math.abs(gap) < 0.002 ? target : place[key] + gap * 0.16;
      left += Math.abs(target - place[key]);
    }
    paint();
    running = left > 0;
    if (running) requestAnimationFrame(step);
  };
  const wake = () => {
    if (running || stillness.matches) return;
    running = true;
    requestAnimationFrame(step);
  };
  const measure = () => {
    for (const layer of layers) {
      layer.element.style.transform = "";
      const box = layer.element.getBoundingClientRect();
      layer.height = box.height;
      layer.home = scrollY + (layer.hero
        ? Math.max(0, layer.hero.getBoundingClientRect().bottom - innerHeight)
        : box.top + (box.height - innerHeight) / 2);
    }
    if (!stillness.matches) paint();
  };

  addEventListener("scroll", wake, { passive: true });
  addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType !== "mouse") return;
    pointer.x = clientX / innerWidth * 2 - 1;
    pointer.y = clientY / innerHeight * 2 - 1;
    wake();
  }, { passive: true });
  stillness.addEventListener("change", () => { place.scroll = scrollY; measure(); });
  new ResizeObserver(measure).observe(document.body);
}

/** The film of the first screen plays by itself, except for those who asked for less motion. */
function runFilm(film, button) {
  const show = () => {
    film.parentElement.classList.toggle("playing", !film.paused);
    button.setAttribute("aria-label", film.paused ? button.dataset.play : button.dataset.pause);
  };
  // Browsers may refuse to start a video, for example in Low Power Mode: the poster and the button stay.
  const play = () => film.play().catch(show);
  film.addEventListener("play", show);
  film.addEventListener("pause", show);
  button.addEventListener("click", () => (film.paused ? play() : film.pause()));
  if (!stillness.matches) play();
}

/** The route from stop to stop: down past the text of a stop, then over to the next one. It never goes up. */
function routeThrough(stops, frame) {
  let line = "";
  let x = 0;
  let y = 0;
  for (const stop of stops) {
    const box = stop.getBoundingClientRect();
    const nextX = box.left + box.width / 2 - frame.left;
    const nextY = box.top + box.height / 2 - frame.top;
    const middle = (y + nextY) / 2;
    line += line ? `C${x} ${middle} ${nextX} ${middle} ${nextX} ${nextY}` : `M${nextX} ${nextY}`;
    x = nextX;
    y = Math.max(nextY, stop.parentElement.getBoundingClientRect().bottom - frame.top);
    if (stop !== stops.at(-1)) line += `V${y}`;
  }
  return line;
}

/** The line fills up behind the plane as the page scrolls, the way it does in the app's videos. */
function runRoute(journey, route) {
  const stops = [...journey.querySelectorAll("[data-stop]")];
  route.innerHTML = '<path class="ahead"/><path class="casing"/><path class="done"/><g><circle r="22"/><path class="plane" d="M13 0c0-1.6-1.3-2.4-3-2.4H4.200L-1.800-11.500h-3L-2-2.400h-5.200L-9.600-5.500h-2.200L-10.300 0-11.800 5.500h2.200L-7.200 2.400H-2L-4.800 11.500h3L4.200 2.400H10C11.700 2.400 13 1.600 13 0z"/></g>';
  const [ahead, casing, done] = route.querySelectorAll("path");
  const plane = route.querySelector("g");
  let heights = [];
  let length = 0;

  const move = () => {
    // Even at the top of the page the plane has already left the first stop.
    const target = Math.max(innerHeight * 0.6 - journey.getBoundingClientRect().top, heights[0] + 64);
    const index = heights.findIndex((height) => height >= target);
    const share = index < 0 ? 1 : index / (heights.length - 1);
    const flown = stillness.matches ? length : length * share;
    for (const path of [casing, done]) path.style.strokeDasharray = `${flown} ${length + 1}`;
    const here = ahead.getPointAtLength(flown);
    const next = ahead.getPointAtLength(Math.min(flown + 2, length));
    const behind = ahead.getPointAtLength(Math.max(flown - 2, 0));
    const heading = Math.atan2(next.y - behind.y, next.x - behind.x) * 180 / Math.PI;
    plane.setAttribute("transform", `translate(${here.x} ${here.y})`);
    plane.lastElementChild.setAttribute("transform", `rotate(${heading})`);
    plane.style.display = stillness.matches ? "none" : "";
  };

  const lay = () => {
    const frame = journey.getBoundingClientRect();
    route.setAttribute("width", frame.width);
    route.setAttribute("height", frame.height);
    for (const path of [ahead, casing, done]) path.setAttribute("d", routeThrough(stops, frame));
    length = ahead.getTotalLength();
    const steps = Math.ceil(length / 6);
    heights = Array.from({ length: steps + 1 }, (_, step) => ahead.getPointAtLength(length * step / steps).y);
    move();
  };

  let waiting = false;
  addEventListener("scroll", () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; move(); });
  }, { passive: true });
  addEventListener("resize", move);
  stillness.addEventListener("change", move);
  new ResizeObserver(lay).observe(journey);
}

runLanguages(document.getElementById("lang"));
runDepth(document.querySelectorAll("[data-drift]"));
const film = document.getElementById("film");
if (film) runFilm(film, document.getElementById("toggle"));
const journey = document.getElementById("journey");
if (journey) runRoute(journey, document.getElementById("route"));
