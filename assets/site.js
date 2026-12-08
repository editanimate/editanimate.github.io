"use strict";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const teaser = document.querySelector("#teaser-video");
if (matchMedia("(max-width: 760px)").matches || navigator.connection?.saveData) {
  teaser.src = teaser.dataset.compactSrc;
}
const filmFile = teaser.getAttribute("src");
const filmStatus = document.querySelector("#film-status");
const chapterButtons = [...document.querySelectorAll(".chapters button")];
let firstFilmLoad;
let filmCue;
let pendingFilmPause;

async function loadFilmMetadata(newSource = false) {
  if (!newSource && !teaser.error && teaser.readyState >= HTMLMediaElement.HAVE_METADATA) return;
  await new Promise((resolve, reject) => {
    const ready = () => { clean(); resolve(); };
    const failed = () => { clean(); reject(new Error("The teaser could not load")); };
    function clean() {
      teaser.removeEventListener("loadedmetadata", ready);
      teaser.removeEventListener("error", failed);
    }
    teaser.addEventListener("loadedmetadata", ready);
    teaser.addEventListener("error", failed);
    teaser.load();
  });
}
async function prepareFilm() {
  if (teaser.error) {
    releaseUrl(teaser.getAttribute("src"));
    teaser.src = filmFile;
  }
  teaser.preload = "metadata";
  await loadFilmMetadata();
  const ranges = teaser.seekable;
  if (ranges.length && ranges.end(ranges.length - 1) >= teaser.duration - 0.1) return;
  if (await serverSupportsRanges(filmFile)) return;

  // End the native metadata request before fetching the same file for seeking.
  // Otherwise Firefox can attach the fetch to a suspended media-cache entry.
  teaser.removeAttribute("src");
  teaser.load();
  teaser.src = await playableUrl(filmFile, undefined, "reload");
  await loadFilmMetadata(true);
}
function waitForFilmEvent(type, signal) {
  return new Promise((resolve, reject) => {
    function finish(event) {
      if (event.type === "seeked" && teaser.seeking) return;
      teaser.removeEventListener(type, finish);
      teaser.removeEventListener("error", finish);
      signal?.removeEventListener("abort", finish);
      if (event.type === "error") reject(teaser.error);
      else resolve();
    }
    teaser.addEventListener(type, finish);
    teaser.addEventListener("error", finish);
    signal?.addEventListener("abort", finish);
  });
}
async function playFilm(time) {
  filmCue?.abort();
  filmCue = new AbortController();
  const {signal} = filmCue;
  filmStatus.hidden = false;
  filmStatus.textContent = "Loading film…";
  try {
    if (time != null && !teaser.paused) {
      // Even a newer chapter click must wait for this native pause to finish.
      pendingFilmPause ??= waitForFilmEvent("pause").finally(() => { pendingFilmPause = null; });
      teaser.pause();
    }
    if (pendingFilmPause) {
      await pendingFilmPause;
      if (signal.aborted) return;
    }
    firstFilmLoad ??= prepareFilm();
    await firstFilmLoad;
    if (signal.aborted) return;
    if (time != null && teaser.currentTime !== time) teaser.currentTime = time;
    if (teaser.seeking) {
      await waitForFilmEvent("seeked", signal);
      if (signal.aborted) return;
    }
    await teaser.play();
    if (!signal.aborted) filmStatus.hidden = true;
  } catch (error) {
    if (signal.aborted || error?.name === "AbortError") return;
    firstFilmLoad = null;
    filmStatus.textContent = "Playback paused. Press play to retry.";
  }
}

document.querySelector(".chapters").hidden = false;
const posterPlay = document.querySelector(".film-poster-hit");
teaser.controls = false;
posterPlay.hidden = false;
posterPlay.addEventListener("click", () => playFilm(null));
document.querySelector(".hero-film-link").addEventListener("click", event => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  document.getElementById("teaser").scrollIntoView({block: "start", behavior: "instant"});
  playFilm(null);
});
chapterButtons.forEach(button => button.addEventListener("click", () => {
  const bounds = teaser.getBoundingClientRect();
  if (bounds.bottom < Math.min(innerHeight, bounds.height) * 0.3) {
    teaser.scrollIntoView({block:"center", behavior:"instant"});
  }
  playFilm(Number(button.dataset.time));
}));
teaser.addEventListener("playing", () => {
  teaser.controls = true;
  if (document.activeElement === posterPlay) teaser.focus({preventScroll: true});
  posterPlay.hidden = true;
  filmStatus.hidden = true;
});
teaser.addEventListener("error", () => {
  if (!teaser.hasAttribute("src")) return;
  firstFilmLoad = null;
  filmStatus.hidden = false;
  posterPlay.hidden = false;
  filmStatus.textContent = "Video unavailable. Press play to retry.";
});
teaser.addEventListener("timeupdate", () => {
  const active = chapterButtons.filter(button => Number(button.dataset.time) <= teaser.currentTime).pop();
  for (const button of chapterButtons) {
    if (button === active) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  }
});
new IntersectionObserver(([entry]) => {
  if (entry.intersectionRatio < 0.2 && document.pictureInPictureElement !== teaser && !document.fullscreenElement) {
    filmCue?.abort();
    teaser.pause();
    filmStatus.hidden = true;
  }
}, {threshold:[0, 0.2]}).observe(teaser);

// A figure can be one composite film or several clips sharing a reference clock.
class FigurePlayback {
  constructor(controls, label, {releaseOffscreen = false} = {}) {
    this.label = label;
    this.button = controls.querySelector("button");
    this.status = controls.querySelector('[role="status"]');
    this.intent = !reducedMotion.matches && !navigator.connection?.saveData;
    this.videos = [];
    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target !== this.target) continue;
        this.visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
        if (releaseOffscreen && !entry.isIntersecting && this.request) {
          const reference = this.videos[0];
          if (reference.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) this.entryTime = reference.currentTime;
          this.releaseVideos();
        }
        this.update();
      }
    }, {threshold: [0, 0.15]});
    this.button.addEventListener("click", () => {
      if (this.failed) this.select(this.target, this.videos, this.entryTime);
      this.status.textContent = "";
      this.intent = !this.intent;
      this.update();
    });
    reducedMotion.addEventListener("change", () => {
      this.intent = !reducedMotion.matches && !navigator.connection?.saveData;
      this.update();
    });
    for (const event of ["play", "pause"]) teaser.addEventListener(event, () => this.update());
    document.addEventListener("visibilitychange", () => this.update());
    controls.hidden = false;
    this.renderButton();
  }

  renderButton() {
    const action = this.intent ? "Pause" : "Play";
    this.button.querySelector("span").textContent = action;
    this.button.querySelector("use").setAttribute("href", this.intent ? "#i-pause" : "#i-play");
    this.button.setAttribute("aria-label", action + " " + this.label);
  }

  releaseVideos() {
    this.request?.abort();
    for (const video of this.videos) {
      video.setAttribute("aria-hidden", "true");
      const url = video.getAttribute("src");
      if (!url) continue;
      video.pause();
      video.removeAttribute("src");
      video.load();
      releaseUrl(url);
    }
    this.request = null;
    this.sourcesReady = false;
    this.playing = false;
  }

  select(target, videos, entryTime = 0) {
    this.observer.disconnect();
    this.releaseVideos();
    this.target = target;
    this.videos = videos;
    this.entryTime = entryTime;
    this.visible = false;
    this.failed = false;
    this.status.textContent = "";
    this.observer.observe(target);
    this.renderButton();
  }

  async load() {
    this.request = new AbortController();
    const {signal} = this.request;
    const group = this.videos;
    const fail = event => {
      if (signal.aborted) return;
      event.currentTarget.setAttribute("aria-hidden", "true");
      this.failed = true;
      this.intent = false;
      this.status.textContent = "Video unavailable. Press Play to retry.";
      this.update();
    };
    for (const video of group) {
      video.addEventListener("loadedmetadata", () => {
        if (this.entryTime) video.currentTime = Math.min(this.entryTime, video.duration);
      }, {once: true, signal});
      // Mobile players can clear their native poster while play() is still waiting for data.
      video.addEventListener("playing", () => {
        const reveal = () => {
          if (!signal.aborted && !video.error) video.removeAttribute("aria-hidden");
        };
        if (typeof video.requestVideoFrameCallback === "function") {
          const frame = video.requestVideoFrameCallback(reveal);
          signal.addEventListener("abort", () => video.cancelVideoFrameCallback(frame), {once: true});
        } else {
          requestAnimationFrame(reveal);
        }
      }, {once: true, signal});
      video.addEventListener("error", fail, {signal});
    }
    if (group.length > 1) group[0].addEventListener("timeupdate", () => this.align(), {signal});
    await Promise.all(group.map(async video => {
      const url = group.length === 1 ? video.dataset.src : await playableUrl(video.dataset.src, signal);
      if (signal.aborted) { releaseUrl(url); return; }
      video.muted = true;
      video.loop = true;
      video.preload = "auto";
      video.src = url;
    }));
    if (signal.aborted) return;
    this.sourcesReady = true;
    this.update();
  }

  align() {
    const [reference, ...outputs] = this.videos;
    if (!this.playing || reference.seeking || !Number.isFinite(reference.duration)) return;
    for (const video of outputs) {
      const gap = Math.abs(reference.currentTime - video.currentTime);
      const drift = Math.min(gap, Math.abs(reference.duration - gap));
      if (drift > 0.075 && !video.seeking) video.currentTime = reference.currentTime;
    }
  }

  update() {
    this.renderButton();
    if (!this.intent || !this.visible || this.failed || document.hidden || !teaser.paused) {
      this.playing = false;
      this.videos.forEach(video => video.pause());
      return;
    }
    if (!this.request) { this.load(); return; }
    // play() itself waits for media readiness. Some browsers defer decoding until it is called.
    if (this.playing || !this.sourcesReady) return;
    this.playing = true;
    const {signal} = this.request;
    Promise.all(this.videos.map(video => video.play())).catch(error => {
      if (signal.aborted || error.name === "AbortError") return;
      this.intent = false;
      this.status.textContent = "Press Play to resume.";
      this.update();
    });
  }
}

const examples = document.getElementById("examples");
const stackedEdits = matchMedia("(max-width: 760px), (pointer: coarse) and (orientation: landscape) and (max-height: 540px)");
const allEdits = examples.querySelector('a[href="supplement/#edits"]');
const toolTemplate = document.getElementById("example-tools");
const motionEdits = Array.from(examples.querySelectorAll('[role="tab"]'), tab => {
  const panel = document.getElementById(tab.getAttribute("aria-controls"));
  const scene = panel.querySelector(".scene-comparison");
  const tools = toolTemplate.content.firstElementChild.cloneNode(true);
  panel.append(tools);
  const label = tab.textContent.trim() + " comparison";
  const player = new FigurePlayback(tools.querySelector(".playback-controls"), label, {releaseOffscreen: true});
  return {scene, tools, player};
});

function prepareExample({scene, player}) {
  player.select(scene, [...scene.querySelectorAll("video")], Number(scene.dataset.entryFrame) / 24);
}

let desktopExample;
const exampleCards = new CaseCards(examples, index => {
  if (stackedEdits.matches) {
    for (const edit of motionEdits) {
      if (!edit.player.target) prepareExample(edit);
    }
    motionEdits[motionEdits.length - 1].tools.append(allEdits);
    desktopExample = null;
    return;
  }
  const edit = motionEdits[index];
  if (desktopExample) edit.player.intent = desktopExample.player.intent;
  prepareExample(edit);
  edit.tools.append(allEdits);
  desktopExample = edit;
}, !stackedEdits.matches);
exampleCards.followLocation();
// A width change reflows the figures before the media-query event arrives.
let readingCase;
let readingTop;
function rememberReadingCase() {
  if (exampleCards.tabbed !== !stackedEdits.matches) return;
  readingCase = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(".motion-case");
  if (readingCase) readingTop = readingCase.getBoundingClientRect().top;
}
window.addEventListener("scroll", rememberReadingCase, {passive: true});
rememberReadingCase();
stackedEdits.addEventListener("change", () => {
  const focused = document.activeElement?.closest(".motion-case");
  const panel = readingCase || focused;
  const index = panel ? exampleCards.panels.indexOf(panel) : exampleCards.index;
  const tabHadFocus = exampleCards.list.contains(document.activeElement);
  exampleCards.setTabbed(!stackedEdits.matches);
  exampleCards.select(index);
  if (readingCase) scrollBy({top: readingCase.getBoundingClientRect().top - readingTop, behavior: "instant"});
  if (tabHadFocus && stackedEdits.matches) exampleCards.panels[index].focus({preventScroll: true});
  if (focused?.hidden) exampleCards.cards[index].focus({preventScroll: true});
  rememberReadingCase();
});

const navLinks = [...document.querySelectorAll(".site-header a[href^='#']")].filter(link => link.hash !== "#top");
const navObserver = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const link = navLinks.find(item => item.hash === "#" + entry.target.id);
    if (entry.isIntersecting) {
      navLinks.forEach(item => item.removeAttribute("aria-current"));
      link.setAttribute("aria-current", "location");
    } else link.removeAttribute("aria-current");
  }
}, {rootMargin: "-12% 0px -59% 0px"});
for (const link of navLinks) {
  const target = document.getElementById(link.hash.slice(1));
  if (target) navObserver.observe(target);
}

const header = document.querySelector(".site-header");
const menu = header.querySelector(".nav-toggle");
const compactNav = matchMedia("(max-width: 650px)");
header.classList.add("nav-ready");
function updateMenu() {
  menu.hidden = !compactNav.matches;
  menu.setAttribute("aria-expanded", "false");
}
updateMenu();
compactNav.addEventListener("change", updateMenu);
menu.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") !== "true"));
});
document.addEventListener("click", event => {
  if (!header.contains(event.target) || event.target.closest("a")) menu.setAttribute("aria-expanded", "false");
});
header.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    menu.setAttribute("aria-expanded", "false");
    menu.focus();
  }
});
new IntersectionObserver(([entry]) => {
  header.classList.toggle("over-wall", entry.isIntersecting);
}, {rootMargin: "-60px 0px 0px"}).observe(document.querySelector(".masthead"));
