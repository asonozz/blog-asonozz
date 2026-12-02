const TOKEN_ENDPOINT = "https://accounts.spotify.com/api/token";
const SCOPES = [
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-top-read"
].join(" ");

function getRedirectUri(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "asonozz.vercel.app";
  const proto = host.startsWith("127.0.0.1") ? "http" : "https";
  return `${proto}://${host}/api/lastfm`;
}

function getBasicAuth(clientId, clientSecret) {
  return Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
}

function formatTrack(item, { nowPlaying = false, playedAt = null, fallbackUrl = "https://open.spotify.com" } = {}) {
  if (!item) return null;
  const images = Array.isArray(item.album?.images) ? item.album.images : [];
  const cover = images[1]?.url || images[0]?.url || "";
  const artist = Array.isArray(item.artists)
    ? item.artists.map(a => a.name).filter(Boolean).join(", ")
    : "";

  return {
    name: item.name || "",
    artist,
    album: item.album?.name || "",
    url: item.external_urls?.spotify || fallbackUrl,
    cover,
    nowPlaying,
    playedAt
  };
}

export default async function handler(req, res) {
  const clientId = (process.env.SPOTIFY_CLIENT_ID || "").trim();
  const clientSecret = (process.env.SPOTIFY_CLIENT_SECRET || "").trim();
  const refreshToken = (process.env.SPOTIFY_REFRESH_TOKEN || "").trim();

  if (!clientId || !clientSecret) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ configured: false });
  }

  // === FLUXO DE CONFIGURAÇÃO INICIAL (só funciona enquanto SPOTIFY_REFRESH_TOKEN estiver vazio) ===
  if (!refreshToken) {
    res.setHeader("Cache-Control", "no-store");
    const redirectUri = getRedirectUri(req);

    if (req.query.error) {
      return res.status(400).json({ error: String(req.query.error) });
    }

    if (req.query.code) {
      try {
        const tokenRes = await fetch(TOKEN_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Basic ${getBasicAuth(clientId, clientSecret)}`,
            "Content-Type": "application/x-www-form-urlencoded"
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: String(req.query.code),
            redirect_uri: redirectUri
          })
        });

        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || !tokenData.refresh_token) {
          return res.status(400).json({
            error: "Não foi possível gerar o refresh_token.",
            details: tokenData
          });
        }

        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.status(200).send(`<!doctype html>
<html lang="pt-BR">
<body style="font-family:monospace;background:#130f10;color:#f7f1f1;padding:32px;max-width:720px;line-height:1.6;">
  <h2>SPOTIFY_REFRESH_TOKEN gerado!</h2>
  <p>Copie o código abaixo, salve como variável <strong>SPOTIFY_REFRESH_TOKEN</strong> na Vercel e faça Redeploy:</p>
  <textarea readonly onclick="this.select()" style="width:100%;height:110px;padding:12px;background:#1b1517;color:#f7f1f1;border:1px solid #e33d48;border-radius:8px;font-family:monospace;">${tokenData.refresh_token}</textarea>
  <p style="opacity:.75;">Depois do Redeploy com essa variável salva, esta página de login é desativada automaticamente.</p>
</body>
</html>`);
      } catch (err) {
        return res.status(500).json({ error: "Erro ao trocar o código do Spotify.", message: err.message });
      }
    }

    if (req.query.login === "1") {
      const authParams = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        scope: SCOPES,
        redirect_uri: redirectUri,
        show_dialog: "true"
      });
      return res.redirect(302, `https://accounts.spotify.com/authorize?${authParams.toString()}`);
    }

    return res.status(200).json({
      configured: false,
      nextStep: `Abra ${redirectUri}?login=1 para autorizar sua conta do Spotify.`
    });
  }

  // === MODO NORMAL DO BLOG ===
  res.setHeader("Cache-Control", "s-maxage=25, stale-while-revalidate=30");

  try {
    const tokenRes = await fetch(TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Basic ${getBasicAuth(clientId, clientSecret)}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return res.status(200).json({
        configured: true,
        track: null,
        topTracks: [],
        spotifyError: tokenData?.error_description || tokenData?.error || "Falha ao renovar token."
      });
    }

    const headers = { Authorization: `Bearer ${tokenData.access_token}` };

    const [currentRes, recentRes, topRes, meRes] = await Promise.all([
      fetch("https://api.spotify.com/v1/me/player/currently-playing", { headers }),
      fetch("https://api.spotify.com/v1/me/player/recently-played?limit=1", { headers }),
      fetch("https://api.spotify.com/v1/me/top/tracks?time_range=short_term&limit=5", { headers }),
      fetch("https://api.spotify.com/v1/me", { headers })
    ]);

    let profileUrl = "https://open.spotify.com";
    if (meRes.ok) {
      const meData = await meRes.json().catch(() => null);
      if (meData?.external_urls?.spotify) {
        profileUrl = meData.external_urls.spotify;
      }
    }

    let track = null;
    let pausedTrack = null;

    if (currentRes.status === 200) {
      const currentData = await currentRes.json().catch(() => null);
      if (currentData?.currently_playing_type === "track" && currentData.item) {
        if (currentData.is_playing) {
          track = formatTrack(currentData.item, { nowPlaying: true, fallbackUrl: profileUrl });
        } else {
          pausedTrack = formatTrack(currentData.item, { nowPlaying: false, fallbackUrl: profileUrl });
        }
      }
    }

    if (!track && recentRes.ok) {
      const recentData = await recentRes.json().catch(() => null);
      const latest = recentData?.items?.[0];
      if (latest?.track) {
        const playedAt = latest.played_at ? Math.floor(Date.parse(latest.played_at) / 1000) : null;
        track = formatTrack(latest.track, { nowPlaying: false, playedAt, fallbackUrl: profileUrl });
      }
    }

    if (!track && pausedTrack) {
      track = pausedTrack;
    }

    let topTracks = [];
    if (topRes.ok) {
      const topData = await topRes.json().catch(() => null);
      const items = Array.isArray(topData?.items) ? topData.items : [];
      topTracks = items.slice(0, 5).map(item => ({
        name: item.name || "",
        artist: Array.isArray(item.artists) ? item.artists.map(a => a.name).join(", ") : "",
        url: item.external_urls?.spotify || profileUrl,
        playcount: 0
      }));
    }

    return res.status(200).json({
      configured: true,
      profileUrl,
      track,
      topTracks
    });
  } catch (err) {
    console.error("Erro em /api/lastfm (Spotify):", err);
    return res.status(200).json({ configured: true, track: null, topTracks: [] });
  }
}