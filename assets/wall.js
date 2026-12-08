(() => {
  const reel = document.querySelector(".motion-reel");
  const slides = [...reel.querySelectorAll(".reel-slide")];
  const title = reel.querySelector("#reel-title");
  const position = reel.querySelector("#reel-position");
  const paging = reel.querySelector(".reel-paging");
  const player = new FigurePlayback(reel.querySelector(".playback-controls"), "featured comparison", {releaseOffscreen: true});
  let index = 0;

  function show(next) {
    slides[index].hidden = true;
    index = (next + slides.length) % slides.length;
    const slide = slides[index];
    slide.hidden = false;
    title.textContent = slide.dataset.title;
    position.textContent = (index + 1) + " / " + slides.length;
    position.setAttribute("aria-label", "Comparison " + (index + 1) + " of " + slides.length);
    const video = slide.querySelector("video");
    player.select(video, [video]);
  }
  for (const button of paging.querySelectorAll("button")) {
    button.addEventListener("click", () => show(index + Number(button.dataset.step)));
  }
  paging.hidden = false;
  show(0);
})();
