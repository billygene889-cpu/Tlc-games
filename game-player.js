"use strict";

function getGameSource(game) {
  const usesTouch = Boolean(game.touchUrl && window.matchMedia("(max-width: 760px), (pointer: coarse)").matches);
  return { url: usesTouch ? game.touchUrl : game.url, usesTouch };
}

function createGameFrame(title) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.referrerPolicy = "no-referrer";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-orientation-lock");
  frame.setAttribute("allow", "autoplay; fullscreen; gamepad");
  frame.allowFullscreen = true;
  return frame;
}

function openFullTabPlayer(container) {
  const gameId = new URLSearchParams(location.search).get("game");
  const game = window.arcadeCatalog.find(entry => entry.id === gameId);
  const message = document.getElementById("full-tab-status");

  if (!game) {
    message.textContent = "Game not found.";
    return;
  }

  const { url, usesTouch } = getGameSource(game);
  document.title = game.name + " · TLC games";

  if (game.external || game.unavailable) {
    message.textContent = game.unavailable
      ? "A working browser launch is currently unavailable."
      : "This game requires its host site.";

    if (game.external || game.info) {
      const hostLink = document.getElementById("full-tab-host");
      hostLink.href = url;
      hostLink.hidden = false;
    }
    return;
  }

  const frame = createGameFrame(game.name);
  frame.classList.toggle("touch-game", usesTouch);
  frame.addEventListener("load", () => frame.focus(), { once: true });
  frame.src = url;
  container.replaceChildren(frame);
}

const fullTabPlayer = document.getElementById("full-tab-player");
if (fullTabPlayer) openFullTabPlayer(fullTabPlayer);
