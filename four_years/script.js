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

/* ---------- Words glow in, one paragraph at a time ---------- */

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

let litParagraphs = 0;

function lightUpTo(count) {
  if (count <= litParagraphs) return;
  paragraphs.slice(litParagraphs, count).forEach((paragraph) => paragraph.classList.add("lit"));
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

/* ---------- Photos inside stars ---------- */

const photo = document.querySelector("#photo");

document.querySelectorAll(".memory-star").forEach((star) => {
  star.addEventListener("click", () => {
    const image = document.querySelector("#photoImage");
    image.src = star.dataset.image;
    image.alt = star.dataset.caption;
    document.querySelector("#photoCaption").textContent = star.dataset.caption;
    document.querySelector("#photoDate").textContent = star.dataset.date;
    photo.showModal();
  });
});

photo.addEventListener("click", (event) => {
  if (event.target === photo) photo.close();
});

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

  // 0 to 1 while scrolling through the finale: gather, join up, then the name.
  let progress = 0;
  if (!root.classList.contains("sealed")) {
    const box = finale.getBoundingClientRect();
    progress = clamp((height * 0.35 - box.top) / (box.height - height * 0.9));
    if (box.top < height * 0.5) lightUpTo(paragraphs.length);
  }
  const gather = calm ? Number(progress > 0) : ease(clamp(progress / 0.45));
  const join = clamp((progress - 0.45) / 0.35);
  heartName.style.opacity = ease(clamp((progress - 0.78) / 0.14));

  const scale = Math.min(width * 0.43, height * 0.38) / 16;
  const stageTop = progress > 0 ? Math.min(0, heartStage.getBoundingClientRect().top) : 0;
  const litCount = Math.round((HEART_STARS * litParagraphs) / paragraphs.length);

  const points = letterStars.map((star, index) => ({
    x: star.x * width * (1 - gather) + (width / 2 + heart[index].x * scale) * gather,
    y: star.y * height * (1 - gather) + (height / 2 + heart[index].y * scale) * gather + stageTop,
  }));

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

  points.forEach((point, index) => {
    // Light them in a mixed-up order so the heart stays a surprise.
    if ((index * 7) % HEART_STARS >= litCount) return;
    const star = letterStars[index];
    star.litAt ??= time;
    const age = calm ? 9 : time - star.litAt;
    const flare = Math.max(0, 1 - age / 1.4);
    const pulse = calm ? 1 : 0.88 + 0.12 * Math.sin(time * 1.8 + index);
    drawGlow(point.x, point.y, (13 + flare * 34) * pulse, 0.9 * clamp(age / 0.25));
    context.fillStyle = "#fffaf0";
    context.beginPath();
    context.arc(point.x, point.y, 2.2 + flare * 2, 0, Math.PI * 2);
    context.fill();
  });

  window.requestAnimationFrame(drawSky);
}

buildSky();
window.addEventListener("resize", buildSky);
window.requestAnimationFrame(drawSky);
