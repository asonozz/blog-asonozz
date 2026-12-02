function decodeEntities(str = "") {
  return String(str)
    .replace(/&/g, "&")
    .replace(/"/g, '"')
    .replace(/�?39;|'/gi, "'")
    .replace(/</g, "<")
    .replace(/>/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html = "") {
  return decodeEntities(String(html).replace(/<[^>]*>/g, " "));
}

function normalizeCoverUrl(rawUrl = "") {
  const url = String(rawUrl || "").trim();
  if (!url || url.includes("2a96cbd8b46e442fc41c2b86b821562f")) return "";
  return url.replace(/\/i\/u\/[^/]+\//, "/i/u/300x300/");
}

function parseTimestampToUnix(cellHtml = "") {
  const dtMatch = cellHtml.match(/datetime="([^"]+)"/i);
  if (dtMatch) {
    const ms = Date.parse(dtMatch[1]);
    if (!Number.isNaN(ms)) return Math.floor(ms / 1000);
  }
  const titleMatch = cellHtml.match(/title="([^"]+)"/i);
  if (titleMatch) {
    const cleaned = titleMatch[1].replace(/^[A-Za-z]+,\s*/, "");
    const ms = Date.parse(cleaned);
    if (!Number.isNaN(ms)) return Math.floor(ms / 1000);
  }
  return null;
}

function parseChartlistRows(sectionHtml = "") {
  const rows = [];
  const rowRegex = /<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi;
  let match;

  while ((match = rowRegex.exec(sectionHtml)) !== null) {
    const attrs = match[1] || "";
    const inner = match[2] || "";
    if (!/chartlist-row/i.test(attrs)) continue;

    const nowPlaying =
      /chartlist-row--now-scrobbling/i.test(attrs) ||
      /scrobbling now|js-scrobbling-now/i.test(inner);

    const nameCell = inner.match(/<td[^>]*class="[^"]*chartlist-name[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || "";
    const artistCell = inner.match(/<td[^>]*class="[^"]*chartlist-artist[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || "";
    const imageCell = inner.match(/<td[^>]*class="[^"]*chartlist-image[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || "";
    const timeCell = inner.match(/<td[^>]*class="[^"]*chartlist-timestamp[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] || "";
    const countCell = inner.match(/class="[^"]*chartlist-count-bar-value[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || "";

    const trackLinkMatch = nameCell.match(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    const name = trackLinkMatch ? stripTags(trackLinkMatch[2]) : stripTags(nameCell);
    const href = trackLinkMatch ? trackLinkMatch[1] : "";
    const url = href
      ? href.startsWith("http")
        ? href
        : `https://www.last.fm${href}`
      : "";

    const artist = stripTags(artistCell);
    if (!name || !artist) continue;

    const imgSrc = imageCell.match(/<img[^>]*src="([^"]+)"/i)?.[1] || "";
    const cover = normalizeCoverUrl(imgSrc);
    const playedAt = nowPlaying ? null : parseTimestampToUnix(timeCell);
    const playcountMatch = stripTags(countCell).match(/(\d[\d,.]*)/);
    const playcount = playcountMatch ? Number(playcountMatch[1].replace(/[,.]/g, "")) : 0;

    rows.push({
      name,
      artist,
      album: "",
      url,
      cover,
      nowPlaying,
      playedAt,
      playcount
    });
  }

  return rows;
}

async function fetchFromPublicProfile(username) {
  const profileUrl = `https://www.last.fm/user/${encodeURIComponent(username)}`;
  const pageRes = await fetch(profileUrl, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; asonozz-blog/1.0)",
      "Accept-Language": "en-US,en;q=0.9"
    }
  });

  if (!pageRes.ok) {
    return null;
  }

  const html = await pageRes.text();

  const recentSection =
    html.match(/<section[^>]*id="recent-tracks-section"[^>]*>([\s\S]*?)<\/section>/i)?.[1] ||
    html.split(/id="top-tracks"/i)[0] ||
    html;

  const recentRows = parseChartlistRows(recentSection);
  const latest = recentRows[0] || null;

  const topSection =
    html.match(/<section[^>]*id="top-tracks"[^>]*>([\s\S]*?)<\/section>/i)?.[1] || "";

  const topTracks = parseChartlistRows(topSection)
    .slice(0, 5)
    .map(item => ({
      name: item.name,
      artist: item.artist,
      url: item.url || profileUrl,
      playcount: item.playcount || 1
    }));

  return {
    configured: true,
    profileUrl,
    track: latest
      ? {
          name: latest.name,
          artist: latest.artist,
          album: latest.album,
          url: latest.url || profileUrl,
          cover: latest.cover,
          nowPlaying: latest.nowPlaying,
          playedAt: latest.playedAt
        }
      : null,
    topTracks
  };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=25, stale-while-revalidate=30");

  const apiKey = (process.env.LASTFM_API_KEY || "").trim();
  const username = (process.env.LASTFM_USERNAME || "").trim();

  if (!username) {
    return res.status(200).json({ configured: false });
  }

  const profileUrl = `https://www.last.fm/user/${encodeURIComponent(username)}`;

  try {
    if (apiKey) {
      const recentUrl = `https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=${encodeURIComponent(username)}&api_key=${encodeURIComponent(apiKey)}&format=json&limit=1`;
      const topUrl = `https://ws.audioscrobbler.com/2.0/?method=user.gettoptracks&user=${encodeURIComponent(username)}&api_key=${encodeURIComponent(apiKey)}&period=7day&format=json&limit=5`;

      const [recentRes, topRes] = await Promise.all([fetch(recentUrl), fetch(topUrl)]);

      if (recentRes.ok) {
        const recentData = await recentRes.json();
        const tracks = recentData?.recenttracks?.track || [];
        const latest = Array.isArray(tracks) ? tracks[0] : tracks;

        let topTracks = [];
        if (topRes.ok) {
          const topData = await topRes.json();
          const rawTop = topData?.toptracks?.track || [];
          const list = Array.isArray(rawTop) ? rawTop : [rawTop];
          topTracks = list.filter(Boolean).slice(0, 5).map(t => ({
            name: t.name || "",
            artist: t.artist?.name || t.artist?.["#text"] || "",
            url: t.url || profileUrl,
            playcount: Number(t.playcount || 0)
          }));
        }

        if (latest) {
          const images = Array.isArray(latest.image) ? latest.image : [];
          const bestImg =
            images.find(i => i.size === "extralarge")?.["#text"] ||
            images.find(i => i.size === "large")?.["#text"] ||
            images[images.length - 1]?.["#text"] ||
            "";

          return res.status(200).json({
            configured: true,
            profileUrl,
            track: {
              name: latest.name || "",
              artist: latest.artist?.["#text"] || latest.artist?.name || "",
              album: latest.album?.["#text"] || "",
              url: latest.url || profileUrl,
              cover: normalizeCoverUrl(bestImg),
              nowPlaying: latest["@attr"]?.nowplaying === "true",
              playedAt: latest.date?.uts ? Number(latest.date.uts) : null
            },
            topTracks
          });
        }
      }
    }

    const fallbackData = await fetchFromPublicProfile(username);
    if (fallbackData) {
      return res.status(200).json(fallbackData);
    }

    return res.status(200).json({ configured: true, profileUrl, track: null, topTracks: [] });
  } catch (err) {
    console.error("Erro em /api/lastfm:", err);
    return res.status(200).json({ configured: true, profileUrl, track: null, topTracks: [] });
  }
}