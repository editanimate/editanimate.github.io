"use strict";

window.CaseCards = class CaseCards {
  constructor(section, onSelect, tabbed = true) {
    const list = section.querySelector('[role="tablist"]');
    this.list = list;
    this.cards = [...list.querySelectorAll('[role="tab"]')];
    this.panels = this.cards.map(card => document.getElementById(card.getAttribute("aria-controls")));
    this.panelLabels = this.panels.map(panel => panel.getAttribute("aria-labelledby"));
    this.onSelect = onSelect;
    this.index = 0;
    this.section = section;

    this.cards.forEach((card, index) => {
      card.addEventListener("click", () => this.activate(index));
      card.addEventListener("keydown", event => {
        const count = this.cards.length;
        const vertical = list.getAttribute("aria-orientation") === "vertical";
        const forward = (index + 1) % count;
        const back = (index + count - 1) % count;
        const next = {
          ArrowRight: forward,
          ArrowLeft: back,
          ArrowDown: vertical ? forward : undefined,
          ArrowUp: vertical ? back : undefined,
          Home: 0,
          End: count - 1
        }[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        this.cards[next].focus({preventScroll: true});
        this.activate(next);
      });
    });
    this.setTabbed(tabbed);
  }

  setTabbed(tabbed) {
    this.tabbed = tabbed;
    this.list.hidden = !tabbed;
    this.panels.forEach((panel, index) => {
      panel.setAttribute("role", tabbed ? "tabpanel" : "group");
      const label = tabbed ? this.cards[index].id : this.panelLabels[index];
      if (label) panel.setAttribute("aria-labelledby", label);
      else panel.removeAttribute("aria-labelledby");
      panel.tabIndex = tabbed ? 0 : -1;
      this.setActive(index, index === this.index);
    });
  }

  setActive(index, active) {
    const card = this.cards[index];
    card.setAttribute("aria-selected", String(active));
    card.tabIndex = active ? 0 : -1;
    this.panels[index].hidden = this.tabbed && !active;
  }

  select(index) {
    if (!this.cards[index]) return;
    if (index !== this.index) {
      this.setActive(this.index, false);
      this.index = index;
      this.setActive(index, true);
    }
    // Reveal the active thumbnail inside its strip without moving the page.
    if (this.tabbed && this.list.scrollWidth > this.list.clientWidth) {
      const card = this.cards[index].getBoundingClientRect();
      const strip = this.list.getBoundingClientRect();
      const offset = card.left < strip.left ? card.left - strip.left : Math.max(0, card.right - strip.right);
      if (offset) this.list.scrollBy({left: offset, behavior: "instant"});
    }
    this.onSelect(index);
  }

  activate(index) {
    this.select(index);
    history.replaceState(history.state, "", "#" + this.panels[index].id);
  }

  followLocation() {
    const selectTarget = () => {
      if (!location.hash) return false;
      const target = document.getElementById(location.hash.slice(1));
      const index = this.panels.findIndex(panel => target && panel.contains(target));
      if (index < 0) return false;
      this.select(index);
      const destination = this.tabbed ? this.section : target;
      destination.scrollIntoView({block: "start", behavior: "instant"});
      return true;
    };
    if (!selectTarget()) this.select(0);
    window.addEventListener("hashchange", selectTarget);
  }
};
