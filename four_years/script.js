const root = document.documentElement;
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => value * value * (3 - 2 * value);

/* ---------- Opening the envelope ---------- */

const envelope = document.querySelector("#envelope");
const letter = document.querySelector("#letter");

// Always start at the sealed envelope, even after a refresh.
history.scrollRestoration = "manual";
window.scrollTo(0, 0);

envelope.addEventListener("click", () => {
  const firstTime = root.classList.contains("sealed");
  root.classList.remove("sealed");
  root.classList.add("opened");
  window.setTimeout(
    () => letter.scrollIntoView({ behavior: calm ? "auto" : "smooth" }),
    firstTime && !calm ? 1700 : 0,
  );
});

document.querySelectorAll(".trees").forEach((trees) => {
  for (let index = 0; index < 9; index += 1) {
    const firefly = document.createElement("span");
    firefly.className = "firefly";
    firefly.style.left = `${(index * 41 + 9) % 95}%`;
    firefly.style.top = `${45 + ((index * 23) % 45)}%`;
    firefly.style.animationDelay = `${-index * 1.7}s`;
    trees.appendChild(firefly);
  }
});

/* ---------- Words glow in, one paragraph after another ---------- */

const paragraphs = [...document.querySelectorAll(".letter p")];

paragraphs.forEach((paragraph) => {
  let count = 0;
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);

  textNodes.forEach((node) => {
    // Split on spaces only: splitting inside a word would break Telugu letters.
    const pieces = node.textContent.split(/(\s+)/).map((piece) => {
      if (!piece.trim()) return piece;
      const word = document.createElement("span");
      word.className = "word";
      word.style.setProperty("--i", count);
      word.textContent = piece;
      count += 1;
      return word;
    });
    node.replaceWith(...pieces);
  });
});

const WORD_DELAY = 55; // milliseconds, as in style.css
let litParagraphs = 0;
let glowEndsAt = 0;

function lightUpTo(count) {
  if (count <= litParagraphs) return;
  const now = performance.now();
  paragraphs.slice(litParagraphs, count).forEach((paragraph) => {
    // Wait for the paragraph above to finish, so the letter reads top to bottom.
    const startsAt = Math.max(now, glowEndsAt);
    paragraph.style.setProperty("--wait", `${Math.round(startsAt - now)}ms`);
    paragraph.classList.add("lit");
    glowEndsAt = startsAt + paragraph.querySelectorAll(".word").length * WORD_DELAY;
  });
  litParagraphs = count;
}

const paragraphWatcher = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) lightUpTo(paragraphs.indexOf(entry.target) + 1);
    });
  },
  { rootMargin: "0px 0px -22% 0px" },
);
paragraphs.forEach((paragraph) => paragraphWatcher.observe(paragraph));

/* ---------- The sky, and the heart its stars become ---------- */

const canvas = document.querySelector("#sky");
const context = canvas.getContext("2d");
const finale = document.querySelector("#finale");
const heartStage = document.querySelector("#heartStage");
const heartName = document.querySelector("#heartName");

// Repeatable random numbers, so the sky looks the same after a resize.
function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const HEART_STARS = 24;
const heart = heartOutline(HEART_STARS);
let width = 0;
let height = 0;
let backgroundStars = [];
let letterStars = [];

// Evenly spaced points around a heart, starting from the dip at the top.
function heartOutline(count) {
  const curve = [];
  for (let step = 0; step <= 720; step += 1) {
    const t = (step / 720) * Math.PI * 2;
    curve.push({
      x: 16 * Math.sin(t) ** 3,
      y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
    });
  }
  const lengths = [0];
  for (let index = 1; index < curve.length; index += 1) {
    lengths.push(
      lengths[index - 1] +
        Math.hypot(curve[index].x - curve[index - 1].x, curve[index].y - curve[index - 1].y),
    );
  }
  const total = lengths[lengths.length - 1];
  return Array.from({ length: count }, (_, index) =>
    curve[lengths.findIndex((length) => length >= (total * index) / count)],
  );
}

function buildSky() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  const random = randomFrom(2023);
  backgroundStars = Array.from({ length: Math.min(320, Math.round((width * height) / 4200)) }, () => ({
    x: random() * width,
    y: random() * height,
    size: 0.4 + random() ** 3 * 1.3,
    phase: random() * Math.PI * 2,
    speed: 0.5 + random() * 1.4,
  }));

  // On wide screens the letter's stars wait beside the text, not behind it.
  letterStars = Array.from({ length: HEART_STARS }, (_, index) => {
    const x = random();
    const side = index % 2 ? 0.76 + x * 0.21 : 0.03 + x * 0.21;
    return {
      x: width > 1000 ? side : 0.05 + x * 0.9,
      y: 0.07 + random() * 0.86,
      litAt: letterStars[index]?.litAt ?? null,
    };
  });
}

/* ---------- The photo inside the heart, and the dust it is made of ---------- */

// The part of photo.webp shown in the heart, as fractions of its width and
// height, chosen so that both faces sit in the two halves of the heart. It ends
// just below the photo: the tip of the heart is filled with PHOTO_SHADE instead.
const PHOTO_CROP = { x: 0, y: 0.08, width: 0.738, height: 1 };
const PHOTO_SHADE = "#1a1417";
const DUST_COLUMNS = 84;
const DUST_TINTS = 5; // from the photo's own colour to starlight gold

const heartTop = Math.min(...heart.map((point) => point.y));
const heartHeight = Math.max(...heart.map((point) => point.y)) - heartTop;
const DUST_ROWS = Math.round((DUST_COLUMNS * heartHeight) / 32);

const photo = new Image();
const photoLayer = document.createElement("canvas");
const dustMask = document.createElement("canvas");
const dustColours = document.createElement("canvas");
let dust = [];
let shownPhoto = 0; // follows the scroll a little late, so the dust drifts
let lastTime = 0;

function traceHeart(target, scale, left, top) {
  target.beginPath();
  heart.forEach((point) => target.lineTo(left + point.x * scale, top + point.y * scale));
  target.closePath();
}

function drawPhotoInto(target, x, y, drawWidth, drawHeight) {
  target.fillStyle = PHOTO_SHADE;
  target.fillRect(x, y, drawWidth, drawHeight);
  target.drawImage(
    photo,
    PHOTO_CROP.x * photo.naturalWidth, PHOTO_CROP.y * photo.naturalHeight,
    PHOTO_CROP.width * photo.naturalWidth, PHOTO_CROP.height * photo.naturalHeight,
    x, y, drawWidth, drawHeight,
  );
}

function buildDust() {
  dustMask.width = DUST_COLUMNS;
  dustMask.height = DUST_ROWS;

  // One pixel per grain, repeated once for every tint.
  dustColours.width = DUST_COLUMNS;
  dustColours.height = DUST_ROWS * DUST_TINTS;
  const colours = dustColours.getContext("2d");
  for (let tint = 0; tint < DUST_TINTS; tint += 1) {
    drawPhotoInto(colours, 0, tint * DUST_ROWS, DUST_COLUMNS, DUST_ROWS);
    colours.fillStyle = `rgba(255, 226, 165, ${(tint / (DUST_TINTS - 1)) * 0.9})`;
    colours.fillRect(0, tint * DUST_ROWS, DUST_COLUMNS, DUST_ROWS);
  }

  const random = randomFrom(414);
  traceHeart(colours, 1, 0, 0);
  dust = Array.from({ length: DUST_COLUMNS * DUST_ROWS }, (_, index) => {
    const column = index % DUST_COLUMNS;
    const row = Math.floor(index / DUST_COLUMNS);
    const x = ((column + 0.5) / DUST_COLUMNS) * 32 - 16;
    const y = heartTop + ((row + 0.5) / DUST_ROWS) * heartHeight;
    const nearest = heart
      .map((point, star) => ({ star, distance: Math.hypot(point.x - x, point.y - y) }))
      .sort((a, b) => a.distance - b.distance);
    return {
      column,
      row,
      x,
      y,
      inside: colours.isPointInPath(x, y),
      star: nearest[Math.floor(random() * 4)].star,
      // Grains by the edge leave first, the middle of the photo last.
      delay: 0.5 * (0.55 * random() + 0.45 * Math.min(1, nearest[0].distance / 8)),
      sway: (random() - 0.5) * 7,
      phase: random() * Math.PI * 2,
      size: 0.35 + random() * 0.5,
    };
  });
}

// `gone` runs from 0 (the whole photo) to 1 (every grain is back in its star).
function drawPhoto(gone, points, scale, left, top, time) {
  const ratio = canvas.width / width;
  const boxWidth = 32 * scale;
  const boxHeight = heartHeight * scale;
  const layer = photoLayer.getContext("2d");
  photoLayer.width = Math.ceil(boxWidth * ratio);
  photoLayer.height = Math.ceil(boxHeight * ratio);
  layer.scale(ratio, ratio);
  traceHeart(layer, scale, boxWidth / 2, -heartTop * scale);
  layer.clip();
  drawPhotoInto(layer, 0, 0, boxWidth, boxHeight);

  // A little night around the edge settles the photo into the sky.
  const edge = layer.createRadialGradient(
    boxWidth / 2, boxHeight * 0.42, boxWidth * 0.25, boxWidth / 2, boxHeight * 0.42, boxWidth * 0.62);
  edge.addColorStop(0, "rgba(11, 33, 56, 0)");
  edge.addColorStop(1, "rgba(11, 33, 56, 0.55)");
  layer.fillStyle = edge;
  layer.fillRect(0, 0, boxWidth, boxHeight);

  const boxLeft = left - boxWidth / 2;
  const boxTop = top + heartTop * scale;

  if (calm) {
    context.globalAlpha = 1 - gone;
    context.drawImage(photoLayer, boxLeft, boxTop, boxWidth, boxHeight);
    context.globalAlpha = 1;
    return;
  }

  const travelOf = (grain) => clamp((gone - grain.delay) / 0.5);

  if (gone > 0) {
    const maskContext = dustMask.getContext("2d");
    const mask = maskContext.createImageData(DUST_COLUMNS, DUST_ROWS);
    dust.forEach((grain, index) => {
      mask.data[index * 4 + 3] = 255 * (1 - ease(clamp(travelOf(grain) / 0.22)));
    });
    maskContext.putImageData(mask, 0, 0);
    layer.globalCompositeOperation = "destination-in";
    layer.drawImage(dustMask, 0, 0, boxWidth, boxHeight);
  }
  context.drawImage(photoLayer, boxLeft, boxTop, boxWidth, boxHeight);
  if (gone === 0) return;

  const cell = boxWidth / DUST_COLUMNS;
  dust.forEach((grain) => {
    const travel = travelOf(grain);
    if (!grain.inside || travel <= 0 || travel >= 1) return;
    const star = points[grain.star];
    const along = travel * travel * (1.6 - 0.6 * travel);
    const drift = Math.sin(travel * Math.PI) * scale;
    const x = left + grain.x * scale;
    const y = top + grain.y * scale;
    const size = cell * grain.size * (1 - 0.65 * travel);
    context.globalAlpha = clamp(travel / 0.12) * clamp((1 - travel) / 0.2);
    context.drawImage(
      dustColours,
      grain.column, grain.row + DUST_ROWS * Math.round(travel * (DUST_TINTS - 1)), 1, 1,
      x + (star.x - x) * along + Math.cos(grain.phase + time * 0.7) * drift * 0.8 + grain.sway * drift * 0.35 - size / 2,
      y + (star.y - y) * along + Math.sin(grain.phase + time * 0.9) * drift * 0.8 - drift * 1.2 - size / 2,
      size, size,
    );
  });
  context.globalAlpha = 1;
}

photo.addEventListener("load", buildDust);
photo.src = "photo.webp";

/* ---------- Drawing it all ---------- */

function drawGlow(x, y, radius, alpha) {
  const glow = context.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(255, 240, 200, ${alpha})`);
  glow.addColorStop(0.25, `rgba(255, 217, 138, ${alpha * 0.45})`);
  glow.addColorStop(1, "rgba(255, 217, 138, 0)");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

function drawShootingStar(time) {
  const cycle = Math.floor(time / 9);
  const progress = (time % 9) / 0.9;
  if (progress > 1) return;
  const random = randomFrom(cycle * 97 + 11);
  random();
  const x = (0.15 + random() * 0.6) * width + progress * 260;
  const y = (0.05 + random() * 0.3) * height + progress * 110;
  const trail = context.createLinearGradient(x, y, x - 120, y - 51);
  trail.addColorStop(0, `rgba(255, 250, 235, ${Math.sin(progress * Math.PI)})`);
  trail.addColorStop(1, "rgba(255, 250, 235, 0)");
  context.strokeStyle = trail;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x - 120, y - 51);
  context.stroke();
}

function drawSky(milliseconds) {
  const time = milliseconds / 1000;
  context.clearRect(0, 0, width, height);

  backgroundStars.forEach((star) => {
    const twinkle = calm ? 0.7 : 0.6 + 0.4 * Math.sin(time * star.speed + star.phase);
    context.fillStyle = `rgba(255, 248, 230, ${twinkle * 0.85})`;
    context.beginPath();
    context.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    context.fill();
  });
  if (!calm) drawShootingStar(time);

  // 0 to 1 while scrolling through the finale: gather, join up, photo, then the name.
  let progress = 0;
  if (!root.classList.contains("sealed")) {
    const box = finale.getBoundingClientRect();
    progress = clamp((height * 0.35 - box.top) / (box.height - height * 1.1));
    if (box.top < height * 0.5) lightUpTo(paragraphs.length);
  }
  const gather = calm ? Number(progress > 0) : ease(clamp(progress / 0.32));
  const join = clamp((progress - 0.32) / 0.26);
  const photoTarget = clamp((progress - 0.48) / 0.46);
  shownPhoto += (photoTarget - shownPhoto) * (calm ? 1 : 1 - Math.exp((lastTime - time) * 5));
  if (Math.abs(photoTarget - shownPhoto) < 0.002) shownPhoto = photoTarget;
  lastTime = time;
  heartName.style.opacity = ease(clamp((shownPhoto - 0.8) / 0.2));

  // The heart with the words below it, centred together on the screen.
  const scale = Math.min((width * 0.43) / 16, (height * 0.7) / heartHeight);
  const heartY = (height * 0.86 - heartHeight * scale) / 2 - heartTop * scale;
  heartName.style.top = `${heartY + (heartTop + heartHeight) * scale + height * 0.025}px`;
  const stageTop = progress > 0 ? Math.min(0, heartStage.getBoundingClientRect().top) : 0;
  const litCount = Math.round((HEART_STARS * litParagraphs) / paragraphs.length);

  const points = letterStars.map((star, index) => ({
    x: star.x * width * (1 - gather) + (width / 2 + heart[index].x * scale) * gather,
    y: star.y * height * (1 - gather) + (heartY + heart[index].y * scale) * gather + stageTop,
  }));

  if (shownPhoto > 0 && dust.length && stageTop > -height) {
    drawPhoto(1 - shownPhoto, points, scale, width / 2, heartY + stageTop, time);
  }

  if (join > 0) {
    const reach = join * HEART_STARS;
    context.strokeStyle = "rgba(255, 226, 165, 0.75)";
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 0; index < reach; index += 1) {
      const part = Math.min(1, reach - index);
      const from = points[index];
      const to = points[(index + 1) % HEART_STARS];
      context.lineTo(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part);
    }
    context.stroke();
  }

  // On narrow screens the stars sit behind the words, so keep them faint until they gather.
  const strength = width > 1000 ? 1 : 0.35 + 0.65 * gather;

  points.forEach((point, index) => {
    // Light them in a mixed-up order so the heart stays a surprise.
    if ((index * 7) % HEART_STARS >= litCount) return;
    const star = letterStars[index];
    star.litAt ??= time;
    const age = calm ? 9 : time - star.litAt;
    const flare = Math.max(0, 1 - age / 1.4);
    const pulse = calm ? 1 : 0.88 + 0.12 * Math.sin(time * 1.8 + index);
    drawGlow(point.x, point.y, (13 + flare * 34) * pulse, 0.9 * strength * clamp(age / 0.25));
    context.fillStyle = `rgba(255, 250, 240, ${strength})`;
    context.beginPath();
    context.arc(point.x, point.y, 2.2 + flare * 2, 0, Math.PI * 2);
    context.fill();
  });

  window.requestAnimationFrame(drawSky);
}

buildSky();
window.addEventListener("resize", buildSky);
window.requestAnimationFrame(drawSky);
