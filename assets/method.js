(() => {
  if (!("IntersectionObserver" in window) || reducedMotion.matches) return;
  const visibleImageFraction = 0.9;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio < visibleImageFraction) continue;
      entry.target.closest(".pose-trial").classList.replace("pose-waiting", "pose-reveal");
      observer.unobserve(entry.target);
    }
  }, {threshold: visibleImageFraction});
  document.querySelectorAll(".pose-detail").forEach(detail => {
    detail.closest(".pose-trial").classList.add("pose-waiting");
    observer.observe(detail);
  });
})();
