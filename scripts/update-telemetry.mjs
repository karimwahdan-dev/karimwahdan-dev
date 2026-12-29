import fs from 'node:fs';

const token = process.env.GITHUB_TOKEN;
const username = process.env.GITHUB_REPOSITORY_OWNER || 'karimwahdan-dev';

const query = `
query($login: String!) {
  user(login: $login) {
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      nodes {
        stargazerCount
      }
    }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            weekday
          }
        }
      }
    }
  }
}
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'karim-telemetry-bot',
  },
  body: JSON.stringify({ query, variables: { login: username } }),
});

const json = await res.json();
if (!res.ok || json.errors) {
  console.error(JSON.stringify(json, null, 2));
  process.exit(1);
}

const user = json.data.user;
const totalRepos = user.repositories.totalCount;
const totalStars = user.repositories.nodes.reduce((sum, r) => sum + r.stargazerCount, 0);
const calendar = user.contributionsCollection.contributionCalendar;
const totalContributions = calendar.totalContributions;
const weeks = calendar.weeks;
const days = weeks.flatMap((w) => w.contributionDays);
const activeDays = days.filter((d) => d.contributionCount > 0).length;

// Longest Streak
let longestStreak = 0;
let running = 0;
for (const d of days) {
  if (d.contributionCount > 0) {
    running++;
    if (running > longestStreak) longestStreak = running;
  } else {
    running = 0;
  }
}

// Current Streak
let currentStreak = 0;
let idx = days.length - 1;
if (idx >= 0 && days[idx].contributionCount === 0) idx--;
while (idx >= 0 && days[idx].contributionCount > 0) {
  currentStreak++;
  idx--;
}

const pad = (n) => String(n).padStart(2, '0');
const f = (n) => n.toFixed(1);
const todayStr = new Date().toISOString().slice(0, 10);

// ==========================================
// 1. telemetry.svg (HUD + 30D Spectrum)
// ==========================================
const last30 = days.slice(-30);
const maxDay30 = Math.max(1, ...last30.map((d) => d.contributionCount));

const fmtDate = (str) =>
  new Date(`${str}T00:00:00Z`)
    .toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' })
    .toUpperCase();

const firstLabel = last30.length ? fmtDate(last30[0].date) : '30D AGO';

const barsSvg = last30
  .map((d, i) => {
    const x = f(592 + i * 18.8);
    const track = `<rect x="${x}" y="80" width="10" height="112" rx="2" fill="#141417"/>`;
    if (d.contributionCount > 0) {
      const h = Math.max(16, Math.round((d.contributionCount / maxDay30) * 112));
      const y = 192 - h;
      return `${track}
      <rect x="${x}" y="${y}" width="10" height="${h}" rx="2" fill="url(#barGrad)"/>
      <rect x="${x}" y="${y}" width="10" height="2.5" rx="1" fill="#ffffff"/>`;
    }
    return `${track}
    <rect x="${x}" y="188" width="10" height="4" rx="1" fill="#27272a"/>`;
  })
  .join('\n    ');

const telemetrySvg = `<svg width="1200" height="240" viewBox="0 0 1200 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#161619"/>
      <stop offset="100%" stop-color="#0b0b0d"/>
    </linearGradient>
    <linearGradient id="topHighlight" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="barGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="65%" stop-color="#a1a1aa"/>
      <stop offset="100%" stop-color="#3f3f46"/>
    </linearGradient>
  </defs>

  <style>
    .kicker { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 11px; letter-spacing: 2.2px; fill: #71717a; }
    .tile-label { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 10.5px; letter-spacing: 1.8px; fill: #71717a; }
    .tile-val { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; font-size: 30px; font-weight: 800; letter-spacing: 1.5px; fill: #ffffff; }
    .micro { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 10px; letter-spacing: 1.6px; fill: #71717a; }
  </style>

  <rect x="1" y="1" width="1198" height="238" rx="14" fill="url(#cardBg)" stroke="#27272a" stroke-width="1.2"/>
  <rect x="160" y="1" width="880" height="1.2" fill="url(#topHighlight)"/>
  <line x1="540" y1="24" x2="540" y2="216" stroke="#27272a" stroke-width="1"/>

  <text x="32" y="38" class="kicker">04 // LIVE GITHUB TELEMETRY</text>

  <rect x="32" y="56" width="230" height="72" rx="8" fill="#101012" stroke="#27272a" stroke-width="1"/>
  <rect x="32" y="70" width="2" height="44" fill="#ffffff"/>
  <text x="48" y="78" class="tile-label">CONTRIBUTIONS (1Y)</text>
  <text x="48" y="114" class="tile-val">${pad(totalContributions)}</text>

  <rect x="276" y="56" width="230" height="72" rx="8" fill="#101012" stroke="#27272a" stroke-width="1"/>
  <rect x="276" y="70" width="2" height="44" fill="#a1a1aa"/>
  <text x="292" y="78" class="tile-label">ACTIVE STREAK</text>
  <text x="292" y="114" class="tile-val">${pad(currentStreak)}D</text>

  <rect x="32" y="142" width="230" height="72" rx="8" fill="#101012" stroke="#27272a" stroke-width="1"/>
  <rect x="32" y="156" width="2" height="44" fill="#71717a"/>
  <text x="48" y="164" class="tile-label">PUBLIC REPOS</text>
  <text x="48" y="200" class="tile-val">${pad(totalRepos)}</text>

  <rect x="276" y="142" width="230" height="72" rx="8" fill="#101012" stroke="#27272a" stroke-width="1"/>
  <rect x="276" y="156" width="2" height="44" fill="#52525b"/>
  <text x="292" y="164" class="tile-label">LONGEST STREAK</text>
  <text x="292" y="200" class="tile-val">${pad(longestStreak)}D</text>

  <text x="572" y="38" class="kicker">ACTIVITY SPECTRUM // 30 DAYS</text>
  <text x="1168" y="38" text-anchor="end" class="micro">STARS: ${pad(totalStars)}  •  SYNC: ${todayStr}</text>

  <rect x="572" y="56" width="596" height="158" rx="8" fill="#09090b" stroke="#27272a" stroke-width="1"/>
  <line x1="588" y1="98" x2="1152" y2="98" stroke="#ffffff" stroke-opacity="0.04" stroke-width="1" stroke-dasharray="3 5"/>
  <line x1="588" y1="136" x2="1152" y2="136" stroke="#ffffff" stroke-opacity="0.04" stroke-width="1" stroke-dasharray="3 5"/>
  <line x1="588" y1="174" x2="1152" y2="174" stroke="#ffffff" stroke-opacity="0.04" stroke-width="1" stroke-dasharray="3 5"/>
  <line x1="588" y1="192" x2="1152" y2="192" stroke="#27272a" stroke-width="1"/>

  ${barsSvg}

  <text x="592" y="207" class="micro">${firstLabel}</text>
  <text x="870" y="207" text-anchor="middle" class="micro">PEAK: ${pad(maxDay30)} / DAY</text>
  <text x="1148" y="207" text-anchor="end" class="micro">TODAY</text>
</svg>
`;

fs.writeFileSync('telemetry.svg', telemetrySvg, 'utf8');

// ======================================================
// 2. contrib-3d.svg (3D Isometric Contribution Skyline)
// ======================================================
const W = weeks.length;
const maxAll = Math.max(1, ...days.map((d) => d.contributionCount));

const ux = 17.2, uy = 2.2;
const vx = -14.5, vy = 11.5;
const originX = 195, originY = 166;
const pt = (c, r) => [originX + c * ux + r * vx, originY + c * uy + r * vy];
const poly = (pts) => pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');

const cMin = -0.6, cMax = W + 0.35;
const rMin = -0.6, rMax = 7.35;
const slabThick = 14;
const S0 = pt(cMin, rMin);
const S1 = pt(cMax, rMin);
const S2 = pt(cMax, rMax);
const S3 = pt(cMin, rMax);
const S1b = [S1[0], S1[1] + slabThick];
const S2b = [S2[0], S2[1] + slabThick];
const S3b = [S3[0], S3[1] + slabThick];

const gap = 0.78;
const dux = ux * gap, duy = uy * gap;
const dvx = vx * gap, dvy = vy * gap;

const tiles = [];
weeks.forEach((w, col) => {
  for (const d of w.contributionDays) {
    const row = d.weekday;
    const [x, y] = pt(col, row);
    tiles.push({
      x,
      y,
      sortY: y + duy + dvy,
      count: d.contributionCount,
    });
  }
});
tiles.sort((a, b) => a.sortY - b.sortY);

const pillarsSvg = tiles
  .map(({ x, y, count }) => {
    let h = 3.5;
    let top = '#1a1a1e';
    let left = '#131316';
    let right = '#0d0d10';
    let stroke = '#27272a';
    let strokeOp = '0.55';

    if (count > 0) {
      const ratio = count / maxAll;
      h = 20 + Math.round(Math.pow(ratio, 0.72) * 68);
      stroke = '#09090b';
      strokeOp = '0.4';

      if (ratio <= 0.25) {
        top = '#71717a'; left = '#52525b'; right = '#27272a';
      } else if (ratio <= 0.5) {
        top = '#a1a1aa'; left = '#71717a'; right = '#3f3f46';
      } else if (ratio <= 0.75) {
        top = '#e4e4e7'; left = '#a1a1aa'; right = '#52525b';
      } else {
        top = '#ffffff'; left = '#d4d4d8'; right = '#71717a';
      }
    }

    const p0 = [x, y - h];
    const p1 = [x + dux, y + duy - h];
    const p2 = [x + dux + dvx, y + duy + dvy - h];
    const p3 = [x + dvx, y + dvy - h];

    const b1 = [x + dux, y + duy];
    const b2 = [x + dux + dvx, y + duy + dvy];
    const b3 = [x + dvx, y + dvy];

    return `<g>
      <polygon points="${poly([p3, p2, b2, b3])}" fill="${left}" stroke="${stroke}" stroke-opacity="${strokeOp}" stroke-width="0.5"/>
      <polygon points="${poly([p2, p1, b1, b2])}" fill="${right}" stroke="${stroke}" stroke-opacity="${strokeOp}" stroke-width="0.5"/>
      <polygon points="${poly([p0, p1, p2, p3])}" fill="${top}" stroke="${count > 0 ? '#ffffff' : stroke}" stroke-opacity="${count > 0 ? '0.28' : strokeOp}" stroke-width="0.5"/>
    </g>`;
  })
  .join('\n    ');

const monthLabels = [];
let lastMonth = '';
let lastCol = -4;
weeks.forEach((w, col) => {
  if (!w.contributionDays.length) return;
  const m = new Date(`${w.contributionDays[0].date}T00:00:00Z`)
    .toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
    .toUpperCase();
  if (m !== lastMonth && col - lastCol >= 3) {
    const [mx, my] = pt(col + 0.3, -1.15);
    monthLabels.push(`<text x="${f(mx)}" y="${f(my)}" class="axis">${m}</text>`);
    lastMonth = m;
    lastCol = col;
  }
});

const dayNames = [
  { row: 1, label: 'MON' },
  { row: 3, label: 'WED' },
  { row: 5, label: 'FRI' },
];
const dayLabels = dayNames
  .map(({ row, label }) => {
    const [dx, dy] = pt(-1.65, row + 0.55);
    return `<text x="${f(dx)}" y="${f(dy)}" text-anchor="end" class="axis">${label}</text>`;
  })
  .join('\n  ');

const contrib3dSvg = `<svg width="1200" height="430" viewBox="0 0 1200 430" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg3d" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#161619"/>
      <stop offset="100%" stop-color="#0a0a0c"/>
    </linearGradient>
    <radialGradient id="spot3d" cx="55%" cy="48%" r="55%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.07"/>
      <stop offset="100%" stop-color="#0a0a0c" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="topEdge3d" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <pattern id="dotGrid3d" width="26" height="26" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="0.8" fill="#ffffff" fill-opacity="0.05"/>
    </pattern>
  </defs>

  <style>
    .kicker { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 11px; letter-spacing: 2.2px; fill: #71717a; }
    .micro { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 10px; letter-spacing: 1.6px; fill: #71717a; }
    .micro-b { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 10px; font-weight: 700; letter-spacing: 1.6px; fill: #e4e4e7; }
    .axis { font-family: 'Consolas', 'SFMono-Regular', Menlo, Monaco, monospace; font-size: 9.5px; letter-spacing: 1.4px; fill: #52525b; }
  </style>

  <rect x="1" y="1" width="1198" height="428" rx="14" fill="url(#bg3d)" stroke="#27272a" stroke-width="1.2"/>
  <rect x="1" y="1" width="1198" height="428" rx="14" fill="url(#dotGrid3d)"/>
  <rect x="1" y="1" width="1198" height="428" rx="14" fill="url(#spot3d)"/>
  <rect x="160" y="1" width="880" height="1.2" fill="url(#topEdge3d)"/>

  <text x="32" y="38" class="kicker">05 // 3D ISOMETRIC CONTRIBUTION SKYLINE</text>
  <text x="1168" y="38" text-anchor="end" class="micro">
    TOTAL: <tspan class="micro-b">${pad(totalContributions)}</tspan>  •  ACTIVE DAYS: <tspan class="micro-b">${pad(activeDays)}</tspan>  •  PEAK: <tspan class="micro-b">${pad(maxAll)}/DAY</tspan>
  </text>

  <polygon points="${poly([S3, S2, S2b, S3b])}" fill="#121215" stroke="#27272a" stroke-width="1"/>
  <polygon points="${poly([S2, S1, S1b, S2b])}" fill="#0c0c0e" stroke="#27272a" stroke-width="1"/>
  <polygon points="${poly([S0, S1, S2, S3])}" fill="#101013" stroke="#3f3f46" stroke-width="1"/>

  ${monthLabels.join('\n  ')}
  ${dayLabels}

  ${pillarsSvg}

  <text x="32" y="408" class="micro">YEARLY TOPOGRAPHY // AUTO-SYNCED</text>

  <g transform="translate(972, 398)">
    <text x="0" y="10" class="micro">LESS</text>
    <rect x="44" y="1" width="12" height="10" rx="2" fill="#1a1a1e" stroke="#27272a"/>
    <rect x="62" y="1" width="12" height="10" rx="2" fill="#71717a"/>
    <rect x="80" y="1" width="12" height="10" rx="2" fill="#a1a1aa"/>
    <rect x="98" y="1" width="12" height="10" rx="2" fill="#e4e4e7"/>
    <rect x="116" y="1" width="12" height="10" rx="2" fill="#ffffff"/>
    <text x="140" y="10" class="micro">MORE</text>
  </g>
</svg>
`;

fs.writeFileSync('contrib-3d.svg', contrib3dSvg, 'utf8');
console.log('telemetry.svg and contrib-3d.svg generated successfully.');
