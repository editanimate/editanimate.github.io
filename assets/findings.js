"use strict";

(() => {
  const section = document.getElementById("results");
  if (!section) return;
  const rows = [...section.querySelectorAll(".bm-chart tr[data-model]")];
  const tip = document.createElement("span");
  tip.id = "bm-tip";
  tip.className = "bm-tooltip";
  tip.setAttribute("role", "tooltip");
  let activeRow = null;

  function showDetail(row) {
    if (activeRow === row) return;
    activeRow?.removeAttribute("aria-describedby");
    tip.remove();
    activeRow = row;
    for (const peer of rows) {
      peer.classList.toggle("bm-linked", Boolean(row && peer.dataset.model === row.dataset.model));
    }
    if (row) {
      tip.textContent = row.dataset.detail;
      row.lastElementChild.append(tip);
      row.setAttribute("aria-describedby", tip.id);
    }
  }

  const charts = section.querySelectorAll(".bm-chart");
  if ("IntersectionObserver" in window && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    const entrance = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.2) continue;
        entry.target.classList.replace("bm-pending", "bm-entered");
        entrance.unobserve(entry.target);
      }
    }, {threshold: 0.2});
    for (const chart of charts) {
      chart.classList.add("bm-pending");
      entrance.observe(chart);
    }
  }

  for (const chart of charts) {
    const series = [...chart.querySelectorAll("tr[data-model]")];
    series.forEach((row, index) => {
      row.tabIndex = index === 0 ? 0 : -1;
      row.addEventListener("pointerenter", event => {
        if (event.pointerType !== "touch") showDetail(row);
      });
      row.addEventListener("pointerleave", event => {
        if (event.pointerType !== "touch") showDetail(row.matches(":focus-visible") ? row : null);
      });
      row.addEventListener("click", () => showDetail(row));
      row.addEventListener("focus", () => {
        series.forEach(item => { item.tabIndex = item === row ? 0 : -1; });
        showDetail(row);
      });
      row.addEventListener("blur", () => {
        if (activeRow === row) showDetail(null);
      });
      row.addEventListener("keydown", event => {
        if (event.key === "Escape") {
          showDetail(null);
          return;
        }
        const destinations = {ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: series.length - 1};
        if (!(event.key in destinations)) return;
        event.preventDefault();
        series[Math.min(series.length - 1, Math.max(0, destinations[event.key]))].focus();
      });
    });
  }
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".bm-chart tr[data-model]")) showDetail(null);
  });
})();
