"use strict";

const genres = [
  ["Arcade", /\b(arcade|slope|flappy|tunnel rush|subway surfers|geometry dash|snow rider|doodle jump|pac.man|snake|pinball|vex|run (2|3)|tetris|burrito bison|crossy road|osu|breakout)\b/i],
  ["Racing", /\b(racing|race|driving|polytrack|moto x3m|drive mad|rider|drift|traffic|kart|car circle|super star car|speed racing|highway|monster truck|hypercars)\b/i],
  ["Action", /\b(action|shooting|shooter|fighting|ragdoll archers|gun|combat|doom|warfare|arena|battle|shooter|superhot|1v1|krunker|stick fight)\b/i],
  ["Puzzle", /\b(puzzle|portal|2048|sudoku|wordle|minesweeper|bloxorz|mahjong|nonogram|escape room|hextris|block blast|little alchemy|cut the rope|unblock)\b/i],
  ["Sports", /\b(sports|football|basketball|baseball|soccer|tennis|badminton|bowl|cricket|volleyball|hockey|golf|skater|rocket league|boxing)\b/i],
  ["Multiplayer", /\b(multiplayer|2 player|two player|tag|1v1|fireboy|rocket league|bad ice.cream|getaway shootout|rooftop snipers|basket random|soccer random|volley random|boxing random)\b/i],
  ["Retro", /\b(retro|flash|emulator|gba|snes|n64|pokemon|zelda|kirby|sonic|super mario|mega man|gameboy)\b/i],
  ["Strategy", /\b(strategy|tower.defense|bloons|chess|plants vs|age of war|kingdom rush|civilization)\b/i],
];
const featuredNames = [
  "Slope", "Retro Bowl", "Snow Rider 3D", "Geometry Dash", "Subway Surfers [Fixed]",
  "Moto X3M", "Ragdoll Archers", "Cookie Clicker", "Drive Mad", "Rocket League Unity", "2048",
];
const featuredOrder = new Map(featuredNames.map((name, index) => [name, index]));
const games = window.arcadeCatalog.map((game, index) => ({
  ...game,
  order: index,
  genres: genres.filter(([, pattern]) => pattern.test(game.name + " " + (game.tags || ""))).map(([label]) => label),
}));
const byId = new Map(games.map(game => [game.id, game]));
const featured = games.find(game => game.name === "PolyTrack");
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const pageSize = 32;
const views = {
  browse: ["Game Library", "Find and play games from the Hypackel library.", "All games"],
  favorites: ["Favorites", "Games you’ve saved on this device.", "Saved games"],
  recent: ["Recently played", "Pick up a game you opened on this device.", "Play history"],
};
const $ = id => document.getElementById(id);
const search = $("search");
const sort = $("sort");
const filters = $("filters");
const grid = $("grid");
const empty = $("empty");
const more = $("more");
const player = $("player");
const playerBody = $("player-body");
const playerStatus = $("player-status");
const fullscreen = $("fullscreen");
const openGame = $("open-game");
const mobileNav = $("mobile-nav");
const navLinks = [...document.querySelectorAll("[data-view]")];
let view = "browse";
let genre = "";
let limit = pageSize;
let results = [];
let playerTimer;
let launchControl;
let favorites = new Set(readList("favorites"));
let recent = readList("recent");

function readList(key) {
  try {
    const list = JSON.parse(localStorage.getItem("arcade-shelf:" + key) || "[]");
    return Array.isArray(list) ? [...new Set(list)].filter(id => byId.has(id)) : [];
  } catch {
    return [];
  }
}

function writeList(key, values) {
  try {
    localStorage.setItem("arcade-shelf:" + key, JSON.stringify([...values]));
  } catch {
    // The current session can still use the list when storage is disabled.
  }
}

function make(tag, className, label) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (label) element.textContent = label;
  return element;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  svg.classList.add("icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#i-" + name);
  svg.append(use);
  return svg;
}

function normalize(value) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function setFavoriteButton(button, game) {
  const saved = favorites.has(game.id);
  button.setAttribute("aria-pressed", String(saved));
  button.setAttribute("aria-label", "Favorite " + game.name);
  button.title = saved ? "Remove from favorites" : "Add to favorites";
}

function drawFavoriteCount() {
  $("favorites-count").textContent = favorites.size || "";
}

function makeCard(game, index) {
  const card = make("article", "game");
  const launch = make("button", "game-launch");
  launch.type = "button";
  launch.setAttribute("aria-label", "Play " + game.name);
  launch.addEventListener("click", () => launchGame(game));
  const cover = make("span", "game-cover");
  const initials = game.name.match(/[\p{L}\p{N}]/gu)?.slice(0, 2).join("").toUpperCase() || "?";
  const initial = make("span", "initial", initials);
  initial.setAttribute("aria-hidden", "true");
  const coverPlay = make("span", "cover-play");
  coverPlay.append(icon("play"));
  cover.append(initial);
  if (game.image) {
    const image = make("img");
    image.alt = "";
    image.loading = index < 8 ? "eager" : "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => image.remove(), { once: true });
    image.src = game.image;
    cover.append(image);
  }
  cover.append(coverPlay);
  const info = make("span", "game-info");
  const label = game.unavailable ? "Unavailable" : game.genres[0] || "Browser game";
  info.append(make("span", "game-title", game.name), make("span", "game-meta" + (game.unavailable ? " unavailable" : ""), label));
  launch.append(cover, info);
  const favorite = make("button", "favorite");
  favorite.type = "button";
  favorite.append(icon("heart"));
  setFavoriteButton(favorite, game);
  favorite.addEventListener("click", () => {
    if (favorites.has(game.id)) favorites.delete(game.id);
    else favorites.add(game.id);
    writeList("favorites", favorites);
    drawFavoriteCount();
    if (view === "favorites") {
      render();
      (grid.querySelectorAll(".favorite")[Math.min(index, grid.children.length - 1)] || empty).focus();
    } else {
      setFavoriteButton(favorite, game);
    }
  });
  card.append(launch, favorite);
  return card;
}

function preferredOrder(game) {
  return featuredOrder.get(game.name) ?? featuredNames.length + game.order;
}

function getResults() {
  const list = view === "recent" ? recent.map(id => byId.get(id)) : games;
  const terms = normalize(search.value).trim().split(/\s+/).filter(Boolean);
  const matches = list.filter(game => {
    if (view === "favorites" && !favorites.has(game.id)) return false;
    if (genre && !game.genres.includes(genre)) return false;
    return terms.every(term => normalize([game.name, game.tags, ...game.genres].join(" ")).includes(term));
  });
  if (sort.value === "asc") return matches.sort((a, b) => collator.compare(a.name, b.name));
  if (sort.value === "desc") return matches.sort((a, b) => collator.compare(b.name, a.name));
  if (view === "recent") return matches;
  return matches.sort((a, b) => preferredOrder(a) - preferredOrder(b));
}

function render() {
  results = getResults();
  const searching = Boolean(search.value.trim());
  $("spotlight").hidden = view !== "browse" || searching || Boolean(genre);
  $("game-list-title").textContent = searching ? "Search results" : genre || views[view][2];
  $("result-count").textContent = results.length + (results.length === 1 ? " game" : " games");
  empty.hidden = results.length !== 0;
  if (!empty.hidden) {
    const message = searching || genre ? "No games match. Try another search or genre."
      : view === "favorites" ? "Select the heart on any game to save it here."
      : "Open a game to start your play history.";
    empty.replaceChildren(make("p", "", message));
  }
  grid.replaceChildren(...results.slice(0, limit).map(makeCard));
  more.hidden = results.length <= limit;
}

function resetResults() {
  limit = pageSize;
  render();
}

function setGenre(next) {
  genre = next;
  for (const filter of filters.children) filter.setAttribute("aria-pressed", String(filter.dataset.genre === genre));
}

for (const label of ["", ...genres.map(([name]) => name)]) {
  const filter = make("button", "filter", label || "All games");
  filter.type = "button";
  filter.dataset.genre = label;
  filter.setAttribute("aria-pressed", String(!label));
  filter.addEventListener("click", () => {
    setGenre(label);
    resetResults();
  });
  filters.append(filter);
}

function toggleMenu(isOpen) {
  $("sidebar").classList.toggle("is-open", isOpen);
  mobileNav.setAttribute("aria-expanded", String(isOpen));
}

function setView(next) {
  view = next;
  setGenre("");
  search.value = "";
  sort.value = "featured";
  sort.options[0].textContent = view === "recent" ? "Last played" : "Featured";
  $("page-title").textContent = views[view][0];
  $("page-description").textContent = views[view][1];
  filters.hidden = view !== "browse";
  toggleMenu(false);
  for (const link of navLinks) {
    if (link.dataset.view === view) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  resetResults();
}

function route() {
  const next = location.hash.substring(1);
  if (Object.hasOwn(views, next)) {
    setView(next);
    window.scrollTo(0, 0);
  } else if (!next) {
    setView("browse");
  }
}

function showPlayerStatus(message, linkLabel, linkUrl = openGame.href) {
  playerStatus.textContent = message;
  if (linkLabel) {
    const link = make("a", "", linkLabel);
    link.href = linkUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    playerStatus.append(" ", link);
  }
  playerStatus.hidden = false;
}

function launchGame(game) {
  if (player.open) return;
  const { url: launchUrl, usesTouch } = getGameSource(game);
  launchControl = document.activeElement;
  $("player-title").textContent = game.name;
  openGame.href = "play.html?game=" + encodeURIComponent(game.id);
  player.classList.toggle("is-touch-game", usesTouch);
  $("player-rotate").hidden = !usesTouch;
  playerBody.replaceChildren();
  playerStatus.hidden = true;
  fullscreen.hidden = game.external || game.unavailable || (usesTouch && !document.fullscreenEnabled);
  player.showModal();

  if (game.unavailable) {
    showPlayerStatus("A working browser launch is currently unavailable.", game.info ? "View official game page" : "", launchUrl);
    openGame.hidden = !game.info;
    return;
  }

  openGame.hidden = false;
  recent = [game.id, ...recent.filter(id => id !== game.id)].slice(0, 80);
  writeList("recent", recent);
  if (game.external) {
    showPlayerStatus("This game requires its host site.", "Open on the host site", launchUrl);
    return;
  }

  const frame = createGameFrame(game.name);
  showPlayerStatus("Loading game…");
  playerTimer = window.setTimeout(() => {
    showPlayerStatus("Still loading?", "Open game in a new tab");
  }, 8500);
  frame.addEventListener("load", () => {
    window.clearTimeout(playerTimer);
    playerStatus.hidden = true;
  }, { once: true });
  frame.src = launchUrl;
  playerBody.append(frame);
}

empty.tabIndex = -1;
search.addEventListener("input", resetResults);
sort.addEventListener("change", resetResults);
window.addEventListener("hashchange", route);
mobileNav.addEventListener("click", () => toggleMenu(mobileNav.getAttribute("aria-expanded") !== "true"));
more.addEventListener("click", () => {
  const next = results.slice(limit, limit + pageSize);
  grid.append(...next.map((game, index) => makeCard(game, limit + index)));
  grid.children[limit]?.querySelector(".game-launch").focus();
  limit += pageSize;
  more.hidden = results.length <= limit;
});
$("play-feature").addEventListener("click", () => launchGame(featured));
$("surprise").addEventListener("click", () => {
  const options = results.filter(game => !game.unavailable);
  const available = options.length ? options : games.filter(game => !game.unavailable);
  launchGame(available[Math.floor(Math.random() * available.length)]);
});
$("close-player").addEventListener("click", () => player.close());
fullscreen.addEventListener("click", async () => {
  try {
    await playerBody.requestFullscreen();
  } catch {
    showPlayerStatus("Fullscreen is unavailable here.", "Open game in a new tab");
  }
});
player.addEventListener("close", () => {
  window.clearTimeout(playerTimer);
  playerBody.replaceChildren();
  if (view === "recent") render();
  if (launchControl?.isConnected) launchControl.focus();
  else grid.querySelector(".game-launch")?.focus();
});
document.addEventListener("keydown", event => {
  if (player.open) return;
  if (event.key === "Escape" && mobileNav.getAttribute("aria-expanded") === "true") {
    toggleMenu(false);
    mobileNav.focus();
  }
  if (event.key === "/" && !event.altKey && !event.ctrlKey && !event.metaKey &&
      !event.target.matches("input, textarea, select, [contenteditable]")) {
    event.preventDefault();
    search.focus();
  }
});

$("catalog-count").textContent = games.length + " games";
drawFavoriteCount();
setView("browse");
route();
