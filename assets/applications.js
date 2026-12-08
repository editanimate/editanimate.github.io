(() => {
  const gallery = document.getElementById("applications");
  const narrow = matchMedia("(max-width: 600px)");
  const paging = gallery.querySelector(".case-paging");
  const position = paging.querySelector(".case-position");
  const player = new FigurePlayback(gallery.querySelector(".playback-controls"), "application video");
  const cards = new CaseCards(gallery, index => {
    const variants = cards.panels[index].querySelectorAll("video");
    const video = narrow.matches && variants[1] ? variants[1] : variants[0];
    player.select(video, [video]);
    position.textContent = (index + 1) + " / " + cards.cards.length;
  });
  for (const button of paging.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      const count = cards.cards.length;
      cards.activate((cards.index + Number(button.dataset.step) + count) % count);
    });
  }
  paging.hidden = false;
  cards.followLocation();
  narrow.addEventListener("change", () => cards.select(cards.index));
})();
