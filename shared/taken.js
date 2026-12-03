/**
 * Family hub — rekenregels voor taken (gedeeld door de Taken-app en het startscherm).
 * Dezelfde regels staan in Python in taken_week.py (weekkaarten); pas ze samen aan.
 *
 * Eén document per taak: taken/<id> = {
 *   titel, wie: 'feline' | 'aaron' | 'mila' | 'finn',
 *   herhaal: 'nee' | 'dag' | 'week' | '2week' | 'maand',
 *   tegen: 'JJJJ-MM-DD' of ''   — enkel bij eenmalig: deadline (leeg = geen deadline),
 *   start: 'JJJJ-MM-DD'         — bij herhaling: vanaf wanneer (bij 'maand' ook de dag van de maand),
 *   dagen: [1..7]               — bij 'week' en '2week' (1 = maandag),
 *   vast: true/false            — bij herhaling: niet gedaan op de dag zelf = te laat (anders vervalt hij gewoon),
 *   punten: 1..3                — sterren voor de kinderen,
 *   icoon: 'tanden' | ...       — prentje voor de kinderen,
 *   gedaan: { '<datum van de beurt>' of 'x' (eenmalig): { op: 'JJJJ-MM-DD', p: punten } },
 *   weg: true                   — verwijderd, maar de verdiende sterren blijven tellen
 * }
 */
(function () {
  'use strict';
  const P = (n) => String(n).padStart(2, '0');
  const dd = (s) => new Date(s + 'T12:00:00Z');
  const iso = (d) => d.getUTCFullYear() + '-' + P(d.getUTCMonth() + 1) + '-' + P(d.getUTCDate());
  const plus = (s, n) => { const d = dd(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const weekdag = (s) => { const w = dd(s).getUTCDay(); return w === 0 ? 7 : w; }; // 1 = maandag
  const verschil = (a, b) => Math.round((dd(b) - dd(a)) / 864e5);
  const maandagVan = (s) => plus(s, 1 - weekdag(s));
  function vandaag() { const n = new Date(); return n.getFullYear() + '-' + P(n.getMonth() + 1) + '-' + P(n.getDate()); }

  const TERUGKIJKEN = 14; // zoveel dagen blijft een gemiste vaste beurt als "te laat" staan
  const VOORUIT = 7;      // "binnenkort" = de komende 7 dagen

  function herhaalt(t) { return !!t.herhaal && t.herhaal !== 'nee'; }

  function valtOp(t, s) {
    if (!herhaalt(t)) return false;
    const start = t.start || s;
    if (s < start) return false;
    switch (t.herhaal) {
      case 'dag': return true;
      case 'week': return (t.dagen || []).indexOf(weekdag(s)) >= 0;
      case '2week': return (t.dagen || []).indexOf(weekdag(s)) >= 0 && (verschil(maandagVan(start), maandagVan(s)) / 7) % 2 === 0;
      case 'maand': {
        const d = dd(s);
        const laatste = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
        return d.getUTCDate() === Math.min(Number(start.slice(8, 10)), laatste);
      }
    }
    return false;
  }

  function beurten(t, van, tot) {
    const out = [];
    for (let s = van; s <= tot; s = plus(s, 1)) if (valtOp(t, s)) out.push(s);
    return out;
  }

  /**
   * Wat er van één taak op de lijst staat, gezien vanaf dag `nu`.
   * Elk item: { taak, sleutel ('x' of datum van de beurt), datum ('' = geen), status }
   * status: 'telaat' | 'vandaag' | 'binnenkort' | 'later' | 'gedaan'
   */
  function items(t, nu) {
    nu = nu || vandaag();
    if (t.weg) return [];
    const gedaan = t.gedaan || {};
    if (!herhaalt(t)) {
      if (gedaan.x) return gedaan.x.op >= plus(nu, -1) ? [{ taak: t, sleutel: 'x', datum: t.tegen || '', status: 'gedaan', op: gedaan.x.op }] : [];
      const d = t.tegen || '';
      const status = !d ? 'later' : d < nu ? 'telaat' : d === nu ? 'vandaag' : d <= plus(nu, VOORUIT) ? 'binnenkort' : 'later';
      return [{ taak: t, sleutel: 'x', datum: d, status }];
    }
    const out = [];
    const b = beurten(t, plus(nu, -TERUGKIJKEN), plus(nu, VOORUIT));
    let volgende = false;
    b.forEach((s) => {
      const klaar = gedaan[s];
      if (s < nu) {
        if (!klaar && t.vast) out.push({ taak: t, sleutel: s, datum: s, status: 'telaat' });
      } else if (s === nu) {
        out.push({ taak: t, sleutel: s, datum: s, status: klaar ? 'gedaan' : 'vandaag', op: klaar && klaar.op });
      } else if (t.herhaal !== 'dag') {
        // Enkel de eerstvolgende open beurt tonen, en niet als die van vandaag nog open is.
        // (Een dagelijkse taak staat er morgen vanzelf weer.) Op voorhand afgevinkt = gedaan.
        if (klaar) out.push({ taak: t, sleutel: s, datum: s, status: 'gedaan', op: klaar.op });
        else if (!volgende && !out.some((i) => i.status === 'vandaag')) { out.push({ taak: t, sleutel: s, datum: s, status: 'binnenkort' }); volgende = true; }
      }
    });
    return out;
  }

  function telLaat(taken, nu) {
    let n = 0;
    taken.forEach((t) => items(t, nu).forEach((i) => { if (i.status === 'telaat') n++; }));
    return n;
  }

  // Sterren: verdiend met afgevinkte taken, min wat ingewisseld is.
  function verdiend(taken, wie) {
    let n = 0;
    taken.forEach((t) => {
      if (t.wie !== wie) return;
      Object.values(t.gedaan || {}).forEach((g) => { n += Number(g && g.p) || 0; });
    });
    return n;
  }

  window.hubTaken = { vandaag, plus, weekdag, valtOp, beurten, items, telLaat, verdiend, herhaalt };
})();
