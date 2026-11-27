import { GAME_CONFIG } from "../../config/game.config.js";
import { LEVELS, worldOf } from "../../config/levels.js";

const PLAY_URL = "https://pipygames.com";
const HASHTAG = "#LumiPop";
const CARD_SIZE = 1080;

function hexToRgb(hex) {
  const clean = String(hex || "#ffffff").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return { r: 255, g: 255, b: 255 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return "rgba(" + r + "," + g + "," + b + "," + alpha + ")";
}

function mix(hex, target, amount) {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  const t = Math.max(0, Math.min(1, amount));
  const to = (x, y) => Math.round(x + (y - x) * t);
  return "rgb(" + to(a.r, b.r) + "," + to(a.g, b.g) + "," + to(a.b, b.b) + ")";
}

function font(size, weight) {
  return (weight || 800) + " " + size + 'px "Segoe UI", system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h) {
  if (!img || !img.width || !img.height) return false;
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  return true;
}

function starPath(ctx, cx, cy, outer) {
  const inner = outer * 0.44;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export class ShareKit {
  constructor({ i18n, save, assets }) {
    this.i18n = i18n;
    this.save = save;
    this.assets = assets;
  }

  describe(ctx) {
    const raw = ctx || {};
    const levelId = Math.max(1, Math.min(16, Number(raw.level) || this.save.continueLevel()));
    const def = LEVELS[levelId - 1];
    const world = worldOf(def, GAME_CONFIG.worlds);
    const kind =
      raw.kind === "fail"
        ? "fail"
        : raw.final
          ? "final"
          : raw.kind === "menu" || raw.shareKind === "menu"
            ? "menu"
            : raw.kind === "boss"
              ? "boss"
              : "clear";
    const stars = Math.max(0, Math.min(3, Number(raw.stars) || 0));
    return {
      levelId,
      levelName: raw.levelName || this.i18n.t(def.nameKey),
      world,
      worldName: raw.worldName || this.i18n.t(world.nameKey),
      kind,
      stars,
      totalStars: Math.max(0, Number(raw.totalStars) || 0),
      score: Math.max(0, Number(raw.score) || 0),
      rescued: Math.max(0, Number(raw.rescued) || 0),
      target: Math.max(0, Number(raw.target) || 0),
      shotsLeft: raw.shotsLeft == null ? null : Math.max(0, Number(raw.shotsLeft) || 0),
      bossName: raw.bossName || ""
    };
  }

  cardTitle(detail) {
    if (detail.kind === "fail") return this.i18n.t("lose.title");
    if (detail.kind === "final") return this.i18n.t("win.finalTitle");
    if (detail.kind === "menu") return this.i18n.t("share.cardJourney");
    if (detail.kind === "boss") return this.i18n.t("win.bossTitle");
    return this.i18n.t("win.title");
  }

  caption(ctx, name) {
    const detail = this.describe(ctx);
    const vars = {
      stage: detail.levelId,
      stars: detail.kind === "final" && detail.totalStars ? detail.totalStars : detail.stars,
      score: this.i18n.num(detail.score),
      rescued: this.i18n.num(detail.rescued),
      boss: detail.bossName
    };
    let key = "share.textClear";
    if (detail.kind === "fail") key = "share.textFail";
    else if (detail.kind === "final") key = "share.textFinal";
    else if (detail.kind === "menu") key = "share.textMenu";
    else if (detail.kind === "boss") key = "share.textBoss";
    let text = this.i18n.t(key, vars);
    const who = String(name || "").trim().slice(0, 16);
    if (who) text = who + " — " + text;
    return text + "\n" + PLAY_URL + " " + HASHTAG;
  }

  draw(canvas, ctx, name) {
    if (!canvas) return null;
    const detail = this.describe(ctx);
    const dpr = 1;
    canvas.width = CARD_SIZE;
    canvas.height = CARD_SIZE;
    const g = canvas.getContext("2d");
    if (!g) return null;
    const world = detail.world;
    const accent = world.accent || "#7ff0d0";
    const accent2 = world.accent2 || "#ffe27a";
    const sky0 = (world.sky && world.sky[0]) || "#bfeaff";
    const sky1 = (world.sky && world.sky[1]) || "#fff1cf";

    g.save();
    g.textBaseline = "alphabetic";

    const bg = g.createLinearGradient(0, 0, 0, CARD_SIZE);
    bg.addColorStop(0, sky0);
    bg.addColorStop(0.6, sky1);
    bg.addColorStop(1, mix(sky1, "#102f30", 0.72));
    g.fillStyle = bg;
    g.fillRect(0, 0, CARD_SIZE, CARD_SIZE);

    const cardKey = { meadow: "cardMeadow", coral: "cardCoral", frost: "cardFrost", ember: "cardEmber" }[world.id] || "cardMeadow";
    const art = this.assets && this.assets.get ? this.assets.get(cardKey) : null;
    const heroH = 585;
    if (art) {
      drawCover(g, art, 0, 0, CARD_SIZE, heroH);
    } else {
      const fallback = g.createLinearGradient(0, 0, CARD_SIZE, heroH);
      fallback.addColorStop(0, accent);
      fallback.addColorStop(1, accent2);
      g.fillStyle = fallback;
      g.fillRect(0, 0, CARD_SIZE, heroH);
    }

    const heroShade = g.createLinearGradient(0, 190, 0, heroH);
    heroShade.addColorStop(0, rgba("#0b2628", 0));
    heroShade.addColorStop(0.72, rgba("#0b2628", 0.35));
    heroShade.addColorStop(1, mix("#102f30", sky1, 0.1));
    g.fillStyle = heroShade;
    g.fillRect(0, 0, CARD_SIZE, heroH);

    g.globalAlpha = 0.2;
    g.fillStyle = accent2;
    g.beginPath();
    g.arc(80, 90, 220, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(1010, 520, 260, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;

    // Brand
    g.shadowColor = "rgba(4,20,22,0.45)";
    g.shadowBlur = 22;
    g.shadowOffsetY = 4;
    g.fillStyle = "#fffdf5";
    g.font = font(58, 900);
    g.fillText(this.i18n.t("brand.name"), 64, 108);
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    g.globalAlpha = 0.85;
    g.font = font(19, 700);
    g.fillText("PIPY GAMES · SKY GARDENS", 67, 140);
    g.globalAlpha = 1;

    // Stage chip
    const chipText = this.i18n.t("share.cardStage", { n: detail.levelId });
    g.font = font(30, 800);
    const chipW = Math.max(170, g.measureText(chipText).width + 62);
    roundRect(g, CARD_SIZE - 64 - chipW, 66, chipW, 66, 33);
    g.fillStyle = "rgba(12,38,40,0.55)";
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.34)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.fillText(chipText, CARD_SIZE - 64 - chipW / 2, 110);
    g.textAlign = "left";

    // Mascot
    const mascot = this.assets && this.assets.get ? this.assets.get("mascot") : null;
    if (mascot && mascot.width) {
      const mw = 320;
      const mh = (mascot.height / mascot.width) * mw;
      const mx = CARD_SIZE - 84 - mw;
      const my = heroH - mh + 10;
      const shadow = g.createRadialGradient(mx + mw / 2, heroH - 30, 10, mx + mw / 2, heroH - 30, 190);
      shadow.addColorStop(0, "rgba(8,30,32,0.4)");
      shadow.addColorStop(1, "rgba(8,30,32,0)");
      g.fillStyle = shadow;
      g.beginPath();
      g.ellipse(mx + mw / 2, heroH - 18, 190, 40, 0, 0, Math.PI * 2);
      g.fill();
      g.drawImage(mascot, mx, my, mw, mh);
    }

    // Lower panel sheen
    const lower = g.createLinearGradient(0, heroH, 0, CARD_SIZE);
    lower.addColorStop(0, mix("#102f30", sky1, 0.06));
    lower.addColorStop(1, mix("#102f30", "#06191b", 0.55));
    g.fillStyle = lower;
    g.fillRect(0, heroH, CARD_SIZE, CARD_SIZE - heroH);
    g.strokeStyle = rgba(accent, 0.5);
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(64, heroH);
    g.lineTo(CARD_SIZE - 64, heroH);
    g.stroke();

    // Title
    g.fillStyle = "#fffdf5";
    g.font = font(66, 900);
    g.fillText(this.cardTitle(detail), 64, 680);
    g.fillStyle = rgba(accent2, 0.92);
    g.font = font(30, 700);
    g.fillText(detail.levelName + "  ·  " + detail.worldName, 66, 724);

    // Name
    const who = String(name || "").trim() || this.i18n.t("share.anonymous");
    g.fillStyle = "rgba(255,255,255,0.66)";
    g.font = font(22, 700);
    g.fillText(this.i18n.t("share.cardPlayer"), 66, 782);
    g.fillStyle = "#ffffff";
    g.font = font(40, 800);
    const clipped = who.length > 20 ? who.slice(0, 19) + "…" : who;
    g.fillText(clipped, 66, 824);

    // Stars
    for (let i = 0; i < 3; i += 1) {
      const cx = 96 + i * 84;
      const cy = 884;
      starPath(g, cx, cy, 32);
      if (i < detail.stars) {
        g.fillStyle = accent2;
        g.shadowColor = rgba(accent2, 0.6);
        g.shadowBlur = 24;
        g.fill();
        g.shadowBlur = 0;
      } else {
        g.fillStyle = "rgba(255,255,255,0.08)";
        g.fill();
        g.strokeStyle = "rgba(255,255,255,0.3)";
        g.lineWidth = 2.5;
        g.stroke();
      }
    }

    // Stats
    const stats = [
      { label: this.i18n.t("share.cardScore"), value: this.i18n.num(detail.score) },
      { label: this.i18n.t("share.cardRescued"), value: this.i18n.num(detail.rescued) }
    ];
    stats.forEach((stat, i) => {
      const x = 368 + i * 300;
      roundRect(g, x, 844, 280, 92, 22);
      g.fillStyle = "rgba(255,255,255,0.08)";
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.16)";
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.font = font(19, 700);
      g.fillText(stat.label, x + 24, 877);
      g.fillStyle = "#ffffff";
      g.font = font(38, 900);
      g.fillText(stat.value, x + 24, 918);
    });

    // Boss ribbon
    if (detail.kind === "boss" && detail.bossName) {
      g.fillStyle = rgba(accent, 0.92);
      roundRect(g, CARD_SIZE - 430, 742, 366, 54, 27);
      g.fill();
      g.fillStyle = "#0c2a2b";
      g.font = font(23, 800);
      g.textAlign = "center";
      g.fillText(detail.bossName.toUpperCase(), CARD_SIZE - 247, 777);
      g.textAlign = "left";
    }

    // CTA
    const ctaH = 92;
    roundRect(g, 0, CARD_SIZE - ctaH, CARD_SIZE, ctaH, 0);
    g.fillStyle = rgba(accent, 0.94);
    g.fill();
    g.fillStyle = "#08292a";
    g.font = font(29, 900);
    g.fillText(this.i18n.t("share.cardCta"), 64, CARD_SIZE - 36);
    g.textAlign = "right";
    g.font = font(27, 800);
    g.fillText(HASHTAG, CARD_SIZE - 64, CARD_SIZE - 36);
    g.textAlign = "left";

    g.restore();
    return canvas;
  }

  filename(ctx) {
    const detail = this.describe(ctx);
    return "lumipop-" + detail.kind + "-stage-" + detail.levelId + ".png";
  }

  download(canvas, ctx) {
    return new Promise((resolve) => {
      const name = this.filename(ctx);
      const save = (url) => {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(false);
            return;
          }
          const url = URL.createObjectURL(blob);
          save(url);
          setTimeout(() => URL.revokeObjectURL(url), 6000);
          resolve(true);
        }, "image/png");
      } else {
        save(canvas.toDataURL("image/png"));
        resolve(true);
      }
    });
  }

  async copy(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* fall through to the textarea path */
    }
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  /** Open the network's composer. Returns a hint key for networks without link boxes. */
  openNetwork(key, caption) {
    const enc = encodeURIComponent;
    const short = caption.split("\n")[0];
    let url = "";
    let hintKey = "";
    if (key === "fb") {
      url = "https://www.facebook.com/sharer/sharer.php?u=" + enc(PLAY_URL) + "&quote=" + enc(short);
    } else if (key === "reddit") {
      url =
        "https://www.reddit.com/submit?url=" +
        enc(PLAY_URL) +
        "&title=" +
        enc(short.slice(0, 280));
    } else if (key === "x") {
      url = "https://twitter.com/intent/tweet?text=" + enc(caption);
    } else if (key === "wa") {
      url = "https://wa.me/?text=" + enc(caption);
    } else if (key === "ig") {
      url = "https://www.instagram.com/";
      hintKey = "share.hintIg";
    } else if (key === "tt") {
      url = "https://www.tiktok.com/upload?lang=en";
      hintKey = "share.hintTt";
    } else if (key === "yt") {
      url = "https://studio.youtube.com/";
      hintKey = "share.hintYt";
    }
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    return { hintKey, url };
  }

  async native(caption, ctx, canvas) {
    if (!navigator.share) return { ok: false, unsupported: true };
    const data = { title: "LUMIPOP", text: caption, url: PLAY_URL };
    try {
      if (canvas && canvas.toBlob && navigator.canShare) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (blob) {
          const file = new File([blob], this.filename(ctx), { type: "image/png" });
          if (navigator.canShare({ files: [file] })) data.files = [file];
        }
      }
      await navigator.share(data);
      return { ok: true };
    } catch (e) {
      return { ok: false, cancelled: e && e.name === "AbortError" };
    }
  }
}

export { PLAY_URL, HASHTAG };
