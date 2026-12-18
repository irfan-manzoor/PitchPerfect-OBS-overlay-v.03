import { jsPDF } from 'jspdf';
import {
  computePointsTable,
  computeTournamentLeaderboards,
  Tournament,
} from '../engine/tournament';
import { ComputedMatchState, DeliveryEvent, InningsState } from '../engine/types';
import { BrandSettings, DEFAULT_BRAND_SETTINGS } from './brandSettings';
import { PostMatchEditorial } from './offlineStorage';

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
let cachedLogoImage: HTMLImageElement | null = null;

function loadBrandLogoImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  if (cachedLogoImage) {
    return Promise.resolve(cachedLogoImage);
  }
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        cachedLogoImage = img;
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = '/assets/aistudio/sahir_fe10f315.png';
    });
  }
  return cachedLogoPromise;
}

if (typeof window !== 'undefined') {
  void loadBrandLogoImage();
}

function imageToPngDataUrl(img: HTMLImageElement | null): string | null {
  if (!img || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cx = c.getContext('2d');
    if (!cx) return null;
    cx.drawImage(img, 0, 0);
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

function csvCell(val: string | number | boolean | null | undefined): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(csvCell).join(',');
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function safeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'sahir_cricket_export'
  );
}

export function exportMatchScorecardJson(
  match: ComputedMatchState,
  events: readonly DeliveryEvent[],
  editorial?: PostMatchEditorial | null,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    organization: brandSettings.organizationName,
    subtitle: brandSettings.tournamentSubtitle,
    config: match.config,
    status: match.status,
    resultText: match.resultText,
    innings: match.inningsOrder.map((n) => {
      const inn = match.inningsMap[n];
      return {
        inningsNumber: inn.inningsNumber,
        battingTeam: inn.battingTeam.name,
        bowlingTeam: inn.bowlingTeam.name,
        score: `${inn.runs}/${inn.wickets}`,
        overs: inn.oversDisplay,
        currentRunRate: inn.currentRunRate,
        extras: inn.extras,
        batting: inn.batters
          .filter((b) => b.didBat)
          .map((b) => ({
            name: b.player.name,
            dismissal: b.dismissalText,
            runs: b.runs,
            balls: b.balls,
            fours: b.fours,
            sixes: b.sixes,
            strikeRate: b.strikeRate,
          })),
        bowling: inn.bowlers
          .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0)
          .map((bw) => ({
            name: bw.player.name,
            overs: bw.oversDisplay,
            maidens: bw.maidens,
            runs: bw.runsConceded,
            wickets: bw.wickets,
            economy: bw.economy,
            dots: bw.dots,
            wides: bw.wides,
            noballs: bw.noballs,
          })),
        fallOfWickets: inn.fallOfWickets,
        partnerships: inn.partnerships,
      };
    }),
    aiEditorial: editorial ?? null,
    eventCount: events.length,
    events,
  };

  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${safeSlug(match.config.title)}_scorecard.json`
  );
}

export function exportMatchScorecardCsv(
  match: ComputedMatchState,
  events: readonly DeliveryEvent[],
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): void {
  const lines: string[] = [];

  lines.push(csvRow([`${brandSettings.organizationName} — Match Scorecard`]));
  if (brandSettings.tournamentSubtitle) {
    lines.push(csvRow(['Division', brandSettings.tournamentSubtitle]));
  }
  lines.push(csvRow(['Match', match.config.title]));
  lines.push(csvRow(['Venue', match.config.venue]));
  lines.push(csvRow(['Format', `${match.config.format} (${match.config.totalOvers} overs)`]));
  lines.push(csvRow(['Result', match.resultText]));
  lines.push('');

  for (const innNum of match.inningsOrder) {
    const inn = match.inningsMap[innNum];
    if (!inn) continue;

    lines.push(
      csvRow([
        `INNINGS ${innNum}: ${inn.battingTeam.name}`,
        `${inn.runs}/${inn.wickets} (${inn.oversDisplay} ov)`,
        `CRR ${inn.currentRunRate.toFixed(2)}`,
      ])
    );
    lines.push(csvRow(['Batter', 'Dismissal', 'R', 'B', '4s', '6s', 'SR']));
    inn.batters
      .filter((b) => b.didBat)
      .forEach((b) => {
        lines.push(
          csvRow([
            b.player.name,
            b.dismissalText,
            b.runs,
            b.balls,
            b.fours,
            b.sixes,
            b.strikeRate.toFixed(1),
          ])
        );
      });

    lines.push(
      csvRow([
        'Extras',
        `wd ${inn.extras.wides}, nb ${inn.extras.noballs}, b ${inn.extras.byes}, lb ${inn.extras.legbyes}, p ${inn.extras.penalty}`,
        inn.extras.total,
      ])
    );

    if (inn.fallOfWickets.length > 0) {
      lines.push(csvRow(['Fall of Wickets', 'Score', 'Over', 'Batter', 'Dismissal']));
      inn.fallOfWickets.forEach((f) => {
        lines.push(
          csvRow([
            f.wicketNumber,
            f.score,
            f.oversDisplay,
            f.dismissedPlayerName,
            f.dismissalText,
          ])
        );
      });
    }

    lines.push(csvRow(['Bowler', 'O', 'M', 'R', 'W', 'Econ', 'Dots', 'Wd', 'NB']));
    inn.bowlers
      .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0)
      .forEach((bw) => {
        lines.push(
          csvRow([
            bw.player.name,
            bw.oversDisplay,
            bw.maidens,
            bw.runsConceded,
            bw.wickets,
            bw.economy.toFixed(2),
            bw.dots,
            bw.wides,
            bw.noballs,
          ])
        );
      });

    lines.push('');
  }

  if (events.length > 0) {
    lines.push(csvRow(['BALL-BY-BALL EVENT LOG']));
    lines.push(
      csvRow([
        'Seq',
        'Innings',
        'Over',
        'Ball',
        'StrikerId',
        'NonStrikerId',
        'BowlerId',
        'BatRuns',
        'ExtraType',
        'ExtraRuns',
        'Legal',
        'WicketType',
        'ShotZone',
        'Timestamp',
      ])
    );
    events.forEach((ev, idx) => {
      lines.push(
        csvRow([
          idx + 1,
          ev.innings,
          ev.over,
          ev.ballInOver,
          ev.strikerId,
          ev.nonStrikerId,
          ev.bowlerId,
          ev.runsOffBat,
          ev.extraType,
          ev.extraRuns,
          ev.isLegalDelivery,
          ev.wicketType,
          ev.shotZone ?? '',
          ev.timestamp,
        ])
      );
    });
  }

  triggerDownload(
    new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }),
    `${safeSlug(match.config.title)}_scorecard.csv`
  );
}

export function exportTournamentJson(
  tournament: Tournament,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): void {
  const standings = computePointsTable(tournament, 'ALL');
  const leaderboards = computeTournamentLeaderboards(tournament);
  const payload = {
    exportedAt: new Date().toISOString(),
    organization: brandSettings.organizationName,
    subtitle: brandSettings.tournamentSubtitle,
    tournament,
    standings,
    leaderboards,
  };
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    `${safeSlug(tournament.name)}_tournament.json`
  );
}

export function exportTournamentCsv(
  tournament: Tournament,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): void {
  const standings = computePointsTable(tournament, 'ALL');
  const leaderboards = computeTournamentLeaderboards(tournament);
  const lines: string[] = [];

  lines.push(csvRow([brandSettings.organizationName, tournament.name, tournament.season, tournament.format]));
  lines.push('');
  lines.push(csvRow(['POINTS TABLE & NRR']));
  lines.push(csvRow(['Pos', 'Team', 'Code', 'Group', 'P', 'W', 'L', 'T', 'NR', 'Pts', 'NRR', 'For', 'Against']));
  standings.forEach((r, idx) => {
    lines.push(
      csvRow([
        idx + 1,
        r.team.name,
        r.team.shortCode,
        r.group,
        r.played,
        r.won,
        r.lost,
        r.tied,
        r.noResult,
        r.points,
        r.nrr.toFixed(3),
        `${r.runsFor}/${r.oversForDisplay}`,
        `${r.runsAgainst}/${r.oversAgainstDisplay}`,
      ])
    );
  });

  lines.push('');
  lines.push(csvRow(['FIXTURES']));
  lines.push(csvRow(['Match #', 'Label', 'Stage', 'Team A', 'Score A', 'Team B', 'Score B', 'Status', 'Result']));
  tournament.fixtures.forEach((f) => {
    const tA = tournament.teams.find((t) => t.id === f.teamAId);
    const tB = tournament.teams.find((t) => t.id === f.teamBId);
    lines.push(
      csvRow([
        f.matchNumber,
        f.label,
        f.stage,
        tA?.name ?? f.homeSeedLabel ?? 'TBD',
        f.teamASummary ?? '',
        tB?.name ?? f.awaySeedLabel ?? 'TBD',
        f.teamBSummary ?? '',
        f.status,
        f.resultText,
      ])
    );
  });

  lines.push('');
  lines.push(csvRow(['MOST RUNS']));
  lines.push(csvRow(['Rank', 'Player', 'Team', 'Inns', 'Runs', 'HS', 'Avg', 'SR', '4s', '6s']));
  leaderboards.mostRuns.slice(0, 15).forEach((b, idx) => {
    lines.push(
      csvRow([
        idx + 1,
        b.playerName,
        b.teamShortCode,
        b.innings,
        b.runs,
        `${b.highestScore}${b.highestNotOut ? '*' : ''}`,
        b.average.toFixed(1),
        b.strikeRate.toFixed(1),
        b.fours,
        b.sixes,
      ])
    );
  });

  lines.push('');
  lines.push(csvRow(['MOST WICKETS']));
  lines.push(csvRow(['Rank', 'Player', 'Team', 'Inns', 'Ov', 'M', 'R', 'W', 'Econ', 'Best']));
  leaderboards.mostWickets.slice(0, 15).forEach((bw, idx) => {
    lines.push(
      csvRow([
        idx + 1,
        bw.playerName,
        bw.teamShortCode,
        bw.innings,
        bw.oversDisplay,
        bw.maidens,
        bw.runsConceded,
        bw.wickets,
        bw.economy.toFixed(2),
        bw.bestDisplay,
      ])
    );
  });

  lines.push('');
  lines.push(csvRow(['MVP LEADERBOARD']));
  lines.push(csvRow(['Rank', 'Player', 'Team', 'Mat', 'Runs', 'Wkts', 'BatPts', 'BowlPts', 'FldPts', 'TotalMVP']));
  leaderboards.mvp.slice(0, 15).forEach((m, idx) => {
    lines.push(
      csvRow([
        idx + 1,
        m.playerName,
        m.teamShortCode,
        m.matches,
        m.runs,
        m.wickets,
        m.battingPoints,
        m.bowlingPoints,
        m.fieldingPoints,
        m.totalPoints,
      ])
    );
  });

  triggerDownload(
    new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }),
    `${safeSlug(tournament.name)}_tournament.csv`
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > maxWidth) {
    t = t.slice(0, -1);
  }
  return `${t}…`;
}

function drawSahirEmblemOnCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  alpha = 1
): void {
  const s = size / 48;
  const x = (vx: number) => cx - (24 - vx) * s;
  const y = (vy: number) => cy - (26 - vy) * s;

  const fillPoly = (pts: Array<[number, number]>, color: string) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(x(px), y(py));
      else ctx.lineTo(x(px), y(py));
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  // Top diamond crown
  fillPoly([[24, 2], [42, 14], [24, 20]], '#256BB2');
  fillPoly([[24, 2], [6, 14], [24, 20]], '#184285');
  // Upper hourglass facets
  fillPoly([[6, 14], [24, 20], [24, 26]], '#256BB2');
  fillPoly([[42, 14], [24, 20], [24, 26]], '#9BD2E9');
  // Lower hourglass facets
  fillPoly([[24, 26], [6, 38], [24, 32]], '#0095D9');
  fillPoly([[24, 26], [42, 38], [24, 32]], '#9BD2E9');
  // Bottom diamond base
  fillPoly([[6, 38], [24, 32], [24, 50]], '#256BB2');
  fillPoly([[42, 38], [24, 32], [24, 50]], '#184285');
  ctx.restore();
}

export function renderMatchSummaryCanvas(
  match: ComputedMatchState,
  editorial?: PostMatchEditorial | null,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS,
  logoImg: HTMLImageElement | null = cachedLogoImage
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d')!;

  const isLight = brandSettings.exportTheme === 'light';
  const isDefaultSahir =
    brandSettings.organizationName.trim().toLowerCase() === 'sahir associates';

  // Theme tokens
  const theme = isLight
    ? {
        bgStart: '#F8FAFC',
        bgEnd: '#E8F2FA',
        titleText: '#070E1A',
        resultBg: 'rgba(24, 66, 133, 0.08)',
        resultBorder: '#256BB2',
        resultText: '#184285',
        cardBg: '#FFFFFF',
        cardBorder: '#CBD5E1',
        divider: '#E2E8F0',
        primaryText: '#070E1A',
        secondaryText: '#3B5563',
        mutedText: '#475569',
        runsHighlight: '#0095D9',
        bowlHighlight: '#184285',
        footerBg: '#FFFFFF',
        footerBorder: '#CBD5E1',
        watermarkAlpha: 0.06,
      }
    : {
        bgStart: '#070E1A',
        bgEnd: '#0F1B2E',
        titleText: '#F8FAFC',
        resultBg: 'rgba(0, 149, 217, 0.14)',
        resultBorder: 'rgba(0, 149, 217, 0.55)',
        resultText: '#9BD2E9',
        cardBg: '#0F1B2E',
        cardBorder: 'rgba(155, 210, 233, 0.22)',
        divider: '#1E304A',
        primaryText: '#F8FAFC',
        secondaryText: '#CBD5E1',
        mutedText: '#9BD2E9',
        runsHighlight: '#0095D9',
        bowlHighlight: '#9BD2E9',
        footerBg: '#070E1A',
        footerBorder: 'rgba(155, 210, 233, 0.2)',
        watermarkAlpha: 0.06,
      };

  // Canvas background
  const bg = ctx.createLinearGradient(0, 0, 1200, 675);
  bg.addColorStop(0, theme.bgStart);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 675);

  // Subtle background geometric Sahir watermark
  drawSahirEmblemOnCanvas(ctx, 1075, 420, 290, theme.watermarkAlpha);

  // Top Sahir Associates Header Banner (#184285 + #0095D9 accent bar)
  ctx.fillStyle = '#184285';
  ctx.fillRect(0, 0, 1200, 82);
  ctx.fillStyle = '#0095D9';
  ctx.fillRect(0, 82, 1200, 4);

  // Crisp #F8FAFC logo container pill on the left of the dark #184285 banner
  let pillWidth = 228;
  if (isDefaultSahir && logoImg && logoImg.naturalWidth > 0) {
    const targetH = 38;
    const drawW = Math.min(200, (logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
    pillWidth = Math.round(drawW + 28);
    drawRoundedRect(ctx, 48, 15, pillWidth, 52, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = 'rgba(155, 210, 233, 0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.drawImage(logoImg, 62, 22, drawW, targetH);
  } else {
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = ctx.measureText(brandSettings.organizationName.toUpperCase()).width;
    pillWidth = Math.min(340, Math.max(190, Math.round(textW + 68)));
    drawRoundedRect(ctx, 48, 15, pillWidth, 52, 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    drawSahirEmblemOnCanvas(ctx, 74, 41, 32, 1);

    ctx.fillStyle = '#3B5563';
    ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      truncateText(ctx, brandSettings.organizationName.toUpperCase(), pillWidth - 56),
      96,
      40
    );
    ctx.fillStyle = '#0095D9';
    ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('MATCH OPERATIONS', 96, 55);
  }

  // Brand subtitle & right metadata inside header banner
  const subX = 48 + pillWidth + 18;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('OFFICIAL MATCH SUMMARY', subX, 36);
  ctx.fillStyle = '#9BD2E9';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    truncateText(
      ctx,
      brandSettings.tournamentSubtitle || 'Official Cricket Scoring & Match Operations',
      450
    ),
    subX,
    57
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${match.config.format} · ${match.config.totalOvers} Overs`, 1152, 36);
  ctx.fillStyle = '#9BD2E9';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, match.config.venue, 360), 1152, 57);
  ctx.textAlign = 'left';

  // Match title & Result Banner
  ctx.fillStyle = theme.titleText;
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, match.config.title, 1100), 48, 128);

  drawRoundedRect(ctx, 48, 144, 1104, 44, 10);
  ctx.fillStyle = theme.resultBg;
  ctx.fill();
  ctx.strokeStyle = theme.resultBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = theme.resultText;
  ctx.font = '700 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(truncateText(ctx, match.resultText, 1060), 68, 172);

  // Two innings cards side-by-side
  const drawInningsCard = (inn: InningsState | undefined, x: number, label: string) => {
    drawRoundedRect(ctx, x, 204, 536, 362, 16);
    ctx.fillStyle = theme.cardBg;
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle geometric emblem watermark inside card corner
    drawSahirEmblemOnCanvas(ctx, x + 488, 524, 62, 0.07);

    if (!inn) {
      ctx.fillStyle = theme.mutedText;
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`${label} · Yet to bat`, x + 28, 252);
      return;
    }

    // Team color strip
    ctx.fillStyle = inn.battingTeam.color || '#0095D9';
    drawRoundedRect(ctx, x + 24, 228, 6, 46, 3);
    ctx.fill();

    ctx.fillStyle = theme.mutedText;
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`${label.toUpperCase()} · CRR ${inn.currentRunRate.toFixed(2)}`, x + 42, 242);

    ctx.fillStyle = theme.primaryText;
    ctx.font = '700 23px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(truncateText(ctx, inn.battingTeam.name, 255), x + 42, 272);

    // Big Score
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.primaryText;
    ctx.font = '700 34px "IBM Plex Mono", monospace';
    ctx.fillText(`${inn.runs}/${inn.wickets}`, x + 510, 260);
    ctx.fillStyle = theme.mutedText;
    ctx.font = '500 14px "IBM Plex Mono", monospace';
    ctx.fillText(`(${inn.oversDisplay} / ${inn.totalOversAllowed}.0 ov)`, x + 510, 282);
    ctx.textAlign = 'left';

    // Divider
    ctx.strokeStyle = theme.divider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 24, 298);
    ctx.lineTo(x + 512, 298);
    ctx.stroke();

    // Top 3 Batters
    ctx.fillStyle = theme.secondaryText;
    ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('TOP BATTERS', x + 24, 322);

    const topBat = [...inn.batters]
      .filter((b) => b.didBat)
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls)
      .slice(0, 3);

    topBat.forEach((b, idx) => {
      const y = 348 + idx * 29;
      ctx.fillStyle = theme.primaryText;
      ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
      const star = b.status === 'not_out' ? '*' : '';
      ctx.fillText(truncateText(ctx, `${b.player.shortName}${star}`, 215), x + 24, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.runsHighlight;
      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillText(`${b.runs} (${b.balls})`, x + 510, y);
      ctx.textAlign = 'left';
    });

    // Divider
    ctx.strokeStyle = theme.divider;
    ctx.beginPath();
    ctx.moveTo(x + 24, 430);
    ctx.lineTo(x + 512, 430);
    ctx.stroke();

    // Top 3 Bowlers
    ctx.fillStyle = theme.secondaryText;
    ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(`TOP BOWLERS (${inn.bowlingTeam.shortCode})`, x + 24, 454);

    const topBowl = [...inn.bowlers]
      .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0)
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
      .slice(0, 3);

    topBowl.forEach((bw, idx) => {
      const y = 480 + idx * 28;
      ctx.fillStyle = theme.primaryText;
      ctx.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(truncateText(ctx, bw.player.shortName, 215), x + 24, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.bowlHighlight;
      ctx.font = '700 15px "IBM Plex Mono", monospace';
      ctx.fillText(
        `${bw.wickets}/${bw.runsConceded} (${bw.oversDisplay})`,
        x + 510,
        y
      );
      ctx.textAlign = 'left';
    });
  };

  drawInningsCard(match.inningsMap[1], 48, '1st Innings');
  drawInningsCard(match.inningsMap[2], 616, '2nd Innings');

  // Footer strip
  drawRoundedRect(ctx, 48, 582, 1104, 58, 12);
  ctx.fillStyle = theme.footerBg;
  ctx.fill();
  ctx.strokeStyle = theme.footerBorder;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  if (editorial?.playerOfTheMatch) {
    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('PLAYER OF THE MATCH', 68, 604);

    ctx.fillStyle = theme.primaryText;
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    const potm = `${editorial.playerOfTheMatch.playerName} (${editorial.playerOfTheMatch.teamShortCode}) — ${editorial.playerOfTheMatch.performanceLine}`;
    ctx.fillText(truncateText(ctx, potm, 830), 68, 626);
  } else {
    ctx.fillStyle = theme.mutedText;
    ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(
      `Events recorded: ${match.totalEvents} · Official Scorecard · ${brandSettings.organizationName}`,
      68,
      616
    );
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.secondaryText;
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${brandSettings.organizationName} · ${new Date().toISOString().slice(0, 10)}`,
    1132,
    616
  );
  ctx.textAlign = 'left';

  return canvas;
}

export async function downloadMatchSummaryPng(
  match: ComputedMatchState,
  editorial?: PostMatchEditorial | null,
  tryShare = false,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): Promise<'shared' | 'downloaded'> {
  const logoImg = await loadBrandLogoImage();
  const canvas = renderMatchSummaryCanvas(match, editorial, brandSettings, logoImg);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) throw new Error('Unable to render PNG summary card.');

  const filename = `${safeSlug(match.config.title)}_summary.png`;

  if (tryShare && typeof navigator !== 'undefined' && navigator.share) {
    const file = new File([blob], filename, { type: 'image/png' });
    if (!navigator.canShare || navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `${brandSettings.organizationName} · ${match.config.title}`,
          text: match.resultText,
          files: [file],
        });
        return 'shared';
      } catch {
        // User cancelled or browser rejected file share -> fall back to download
      }
    }
  }

  triggerDownload(blob, filename);
  return 'downloaded';
}

export async function downloadMatchSummaryPdf(
  match: ComputedMatchState,
  editorial?: PostMatchEditorial | null,
  brandSettings: BrandSettings = DEFAULT_BRAND_SETTINGS
): Promise<void> {
  const logoImg = await loadBrandLogoImage();
  const logoDataUrl = imageToPngDataUrl(logoImg);
  const isDefaultSahir =
    brandSettings.organizationName.trim().toLowerCase() === 'sahir associates';
  const isLight = brandSettings.exportTheme === 'light';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });
  const pageW = doc.internal.pageSize.getWidth(); // ~841.89
  const pageH = doc.internal.pageSize.getHeight(); // ~595.28

  // Page 1: Branded Summary Card Image + AI Editorial
  const canvas = renderMatchSummaryCanvas(match, editorial, brandSettings, logoImg);
  const imgData = canvas.toDataURL('image/png');

  if (isLight) {
    doc.setFillColor(248, 250, 252);
  } else {
    doc.setFillColor(9, 19, 34);
  }
  doc.rect(0, 0, pageW, pageH, 'F');

  const imgW = pageW - 56;
  const imgH = (imgW * 675) / 1200;
  doc.addImage(imgData, 'PNG', 28, 24, imgW, Math.min(imgH, 415));

  let cursorY = 24 + Math.min(imgH, 415) + 20;
  if (editorial) {
    doc.setTextColor(0, 149, 217);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(editorial.headline, 32, cursorY);
    cursorY += 16;

    if (isLight) {
      doc.setTextColor(9, 19, 34);
    } else {
      doc.setTextColor(226, 232, 240);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const bodyText = editorial.summaryParagraphs.join(' ');
    const wrapped = doc.splitTextToSize(bodyText, pageW - 64);
    doc.text(wrapped.slice(0, 5), 32, cursorY);
  } else {
    doc.setTextColor(isLight ? 59 : 155, isLight ? 85 : 210, isLight ? 99 : 233);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      `${brandSettings.organizationName} · ${match.config.title} · ${match.resultText}`,
      32,
      cursorY + 6
    );
  }

  // Page 2+: Full Scorecard Tables with Sahir Associates Header Banner
  match.inningsOrder.forEach((innNum) => {
    const inn = match.inningsMap[innNum];
    if (!inn) return;

    doc.addPage('a4', 'landscape');
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Deep Royal Blue Header Banner (#184285) + Cyan-Blue Bottom Bar (#0095D9)
    doc.setFillColor(24, 66, 133);
    doc.rect(0, 0, pageW, 54, 'F');
    doc.setFillColor(0, 149, 217);
    doc.rect(0, 54, pageW, 3, 'F');

    // Crisp #F8FAFC Logo Pill on right side of header
    if (isDefaultSahir && logoDataUrl && logoImg && logoImg.naturalWidth > 0) {
      const targetH = 24;
      const drawW = Math.min(128, (logoImg.naturalWidth / logoImg.naturalHeight) * targetH);
      const pillW = drawW + 16;
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(pageW - 32 - pillW, 11, pillW, 32, 6, 6, 'F');
      doc.addImage(logoDataUrl, 'PNG', pageW - 32 - pillW + 8, 15, drawW, targetH);
    } else {
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(pageW - 180, 13, 148, 28, 6, 6, 'F');
      doc.setTextColor(59, 85, 99);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(brandSettings.organizationName.toUpperCase().slice(0, 22), pageW - 106, 31, {
        align: 'center',
      });
    }

    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(
      `Innings ${innNum}: ${inn.battingTeam.name} — ${inn.runs}/${inn.wickets} (${inn.oversDisplay} ov)`,
      32,
      25
    );
    doc.setTextColor(155, 210, 233);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `${match.config.title} · ${match.config.venue} · Extras: ${inn.extras.total} (wd ${inn.extras.wides}, nb ${inn.extras.noballs}, b ${inn.extras.byes}, lb ${inn.extras.legbyes}, p ${inn.extras.penalty})`,
      32,
      42
    );

    let y = 82;

    // Batting Header (#256BB2 Mid Royal Blue)
    doc.setFillColor(37, 107, 178);
    doc.rect(32, y - 12, pageW - 64, 18, 'F');
    doc.setTextColor(248, 250, 252);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Batter', 38, y);
    doc.text('Dismissal', 220, y);
    doc.text('R', 520, y, { align: 'right' });
    doc.text('B', 570, y, { align: 'right' });
    doc.text('4s', 620, y, { align: 'right' });
    doc.text('6s', 670, y, { align: 'right' });
    doc.text('SR', 740, y, { align: 'right' });
    y += 18;

    doc.setFont('helvetica', 'normal');
    inn.batters
      .filter((b) => b.didBat)
      .forEach((b) => {
        if (y > pageH - 80) return;
        doc.setTextColor(9, 19, 34);
        doc.text(b.player.name, 38, y);
        doc.setTextColor(59, 85, 99);
        doc.text(b.dismissalText.slice(0, 48), 220, y);
        doc.setTextColor(9, 19, 34);
        doc.text(String(b.runs), 520, y, { align: 'right' });
        doc.text(String(b.balls), 570, y, { align: 'right' });
        doc.text(String(b.fours), 620, y, { align: 'right' });
        doc.text(String(b.sixes), 670, y, { align: 'right' });
        doc.text(b.strikeRate.toFixed(1), 740, y, { align: 'right' });
        y += 16;
      });

    y += 14;
    if (y < pageH - 110) {
      doc.setFillColor(37, 107, 178);
      doc.rect(32, y - 12, pageW - 64, 18, 'F');
      doc.setTextColor(248, 250, 252);
      doc.setFont('helvetica', 'bold');
      doc.text(`${inn.bowlingTeam.name} Bowling`, 38, y);
      doc.text('O', 380, y, { align: 'right' });
      doc.text('M', 440, y, { align: 'right' });
      doc.text('R', 500, y, { align: 'right' });
      doc.text('W', 560, y, { align: 'right' });
      doc.text('Econ', 630, y, { align: 'right' });
      doc.text('Dots', 700, y, { align: 'right' });
      y += 18;

      doc.setFont('helvetica', 'normal');
      inn.bowlers
        .filter((bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noballs > 0)
        .forEach((bw) => {
          if (y > pageH - 40) return;
          doc.setTextColor(9, 19, 34);
          doc.text(bw.player.name, 38, y);
          doc.text(bw.oversDisplay, 380, y, { align: 'right' });
          doc.text(String(bw.maidens), 440, y, { align: 'right' });
          doc.text(String(bw.runsConceded), 500, y, { align: 'right' });
          doc.text(String(bw.wickets), 560, y, { align: 'right' });
          doc.text(bw.economy.toFixed(2), 630, y, { align: 'right' });
          doc.text(String(bw.dots), 700, y, { align: 'right' });
          y += 16;
        });
    }

    // Footer line on Scorecard page
    doc.setTextColor(59, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `${brandSettings.organizationName}${brandSettings.tournamentSubtitle ? ` · ${brandSettings.tournamentSubtitle}` : ''}`,
      32,
      pageH - 18
    );
    doc.text(`Result: ${match.resultText}`, pageW - 32, pageH - 18, {
      align: 'right',
    });
  });

  doc.save(`${safeSlug(match.config.title)}_summary.pdf`);
}
