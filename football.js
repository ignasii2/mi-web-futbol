// Función de Netlify: consulta football-data.org sin exponer tu clave.
// La clave se guarda en Netlify como variable de entorno FOOTBALL_DATA_KEY.
const LIGAS = ["PD", "PL", "SA", "BL1", "FL1"];

exports.handler = async (event) => {
  const comp = (event.queryStringParameters || {}).comp || "PD";
  if (!LIGAS.includes(comp)) return { statusCode: 400, body: "Liga no válida" };

  const day = (n) => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const headers = { "X-Auth-Token": process.env.FOOTBALL_DATA_KEY || "" };
  const base = "https://api.football-data.org/v4/competitions/" + comp;
  const team = (t) => ({ id: t.id, n: t.shortName || t.name, c: t.crest });

  try {
    const [m, s] = await Promise.all([
      fetch(`${base}/matches?dateFrom=${day(-1)}&dateTo=${day(2)}`, { headers }),
      fetch(`${base}/standings`, { headers }),
    ]);
    if (!m.ok || !s.ok) {
      return { statusCode: 502, body: JSON.stringify({ error: "API " + m.status + "/" + s.status }) };
    }
    const mj = await m.json();
    const sj = await s.json();
    const tabla = (sj.standings.find((t) => t.type === "TOTAL") || sj.standings[0]).table;

    const body = JSON.stringify({
      matches: mj.matches.map((x) => ({
        id: x.id,
        date: x.utcDate,
        status: x.status,
        h: team(x.homeTeam),
        a: team(x.awayTeam),
        sc: { h: x.score.fullTime.home, a: x.score.fullTime.away },
      })),
      table: tabla.map((r) => ({
        ...team(r.team),
        pos: r.position, pj: r.playedGames, w: r.won, d: r.draw, l: r.lost,
        pts: r.points, gf: r.goalsFor, ga: r.goalsAgainst,
      })),
    });
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        // Guarda la respuesta 10 minutos para no pasar el límite de 10 peticiones por minuto
        "Cache-Control": "public, max-age=300",
        "Netlify-CDN-Cache-Control": "public, s-maxage=600",
      },
      body,
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: "Error de conexión" }) };
  }
};
