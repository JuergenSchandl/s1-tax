/* S1 Tax · Rechenlogik ohne Bildschirm
   UVA, Termine, Rücklage, Jahresvorschau, Bankabgleich, Abos, Excel für CNC.
   Alle Funktionen bekommen den Datenstand D und rechnen nur; gespeichert wird in app.js. */
(function (root) {
  'use strict';
  var L = {};

  /* ---------- Zahlen, Datum, Text ---------- */
  L.r2 = function (x) { return Math.round((Number(x) || 0) * 100 + (x >= 0 ? 1e-9 : -1e-9)) / 100; };
  L.n = function (x) { var v = Number(x); return isFinite(v) ? v : 0; };
  L.fmt = function (x, opt) {
    var v = L.r2(x), neg = v < 0, s = Math.abs(v).toFixed(2).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '−' : (opt && opt.plus && v > 0 ? '+' : '')) + s[0] + ',' + s[1];
  };
  L.eur = function (x, opt) { return L.fmt(x, opt) + ' €'; };
  L.eurRund = function (x) { var v = Math.round(L.n(x)); return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €'; };
  L.parse = function (s) {
    if (typeof s === 'number') return s;
    s = String(s || '').trim().replace(/[€\s]/g, '').replace('−', '-');
    if (!s) return NaN;
    if (/,\d{1,2}$/.test(s) || (s.indexOf(',') >= 0 && s.indexOf('.') >= 0)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return Number(s);
  };
  L.p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  L.MONATE = ['', 'Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  L.MON = ['', 'Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  L.datum = function (iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p[2] + '.' + p[1] + '.' + p[0]; };
  L.datumKurz = function (iso) { if (!iso) return ''; var p = String(iso).slice(0, 10).split('-'); return p[2] + '.' + p[1] + '.'; };
  L.isoAus = function (s) {
    s = String(s || '').trim();
    var m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
    if (m) { var y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); return y + '-' + L.p2(+m[2]) + '-' + L.p2(+m[1]); }
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    return '';
  };
  L.iso = function (d) { return d.getFullYear() + '-' + L.p2(d.getMonth() + 1) + '-' + L.p2(d.getDate()); };
  L.heute = function () { return L.iso(new Date()); };
  L.plusTage = function (iso, n) { var p = iso.split('-'); return L.iso(new Date(+p[0], +p[1] - 1, +p[2] + n)); };
  L.tageBis = function (iso, von) {
    var a = (von || L.heute()).split('-'), b = iso.split('-');
    return Math.round((Date.UTC(+b[0], +b[1] - 1, +b[2]) - Date.UTC(+a[0], +a[1] - 1, +a[2])) / 86400000);
  };
  L.monatsEnde = function (j, m) { return j + '-' + L.p2(m) + '-' + L.p2(new Date(j, m, 0).getDate()); };
  L.monatPlus = function (j, m, n) { var t = j * 12 + (m - 1) + n; return { jahr: Math.floor(t / 12), monat: (t % 12) + 1 }; };
  L.uvaFaellig = function (j, m) { var x = L.monatPlus(j, m, 2); return x.jahr + '-' + L.p2(x.monat) + '-15'; };
  /* ---------- eindeutige Belege selbst bestätigen ---------- */
  var RECHTSFORM = ['gmbh', 'ag', 'kg', 'og', 'eu', 'e', 'u', 'co', 'sarl', 's', 'a', 'r', 'l', 'ltd', 'inc', 'llc', 'bv', 'nv', 'srl', 'spa', 'sa', 'limited', 'austria', 'osterreich', 'oesterreich', 'deutschland', 'germany', 'ireland', 'und'];
  L.lieferantKey = function (s) {
    return (String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) || []).filter(function (w) { return RECHTSFORM.indexOf(w) < 0; }).join('');
  };
  L.gleicherLieferant = function (a, b) {
    var x = L.lieferantKey(a), y = L.lieferantKey(b);
    if (!x || !y) return false;
    return x === y || (x.length >= 5 && y.length >= 5 && (x.indexOf(y) === 0 || y.indexOf(x) === 0));
  };
  /* wie wurde dieser Lieferant bisher gebucht (bestätigt, nicht storniert, nicht privat) */
  L.verlauf = function (D, lieferant, ohneGruppe) {
    var paare = {}, gruppen = {};
    D.belege.forEach(function (b) {
      if (!b.bestaetigt || b.storniert || b.status === 'privat' || !b.konto || b.gruppe === ohneGruppe) return;
      if (!L.gleicherLieferant(b.lieferant, lieferant)) return;
      var p = b.konto + '|' + (b.steuerart || 'vst');
      paare[p] = (paare[p] || 0) + 1; gruppen[b.gruppe] = 1;
    });
    return { paare: paare, gruppen: Object.keys(gruppen).length };
  };
  L.paarText = function (p, n) { var x = p.split('|'); return x[0] + ' ' + (x[1] === 'vst' ? 'mit Vorsteuer' : L.STEUERART[x[1]] || x[1]) + (n ? ', ' + n + '×' : ''); };
  /* liefert den Grund, wenn der Beleg eindeutig ist, sonst null */
  L.autoPruefung = function (D, g) {
    if (!g || g.storniert || g.bestaetigt !== false || g.status === 'unklar') return null;
    var aktiv = g.rows.filter(function (b) { return !b.storniert; });
    if (!aktiv.length || !g.lieferant || !g.datum || g.nr) return null;
    if (aktiv.some(function (b) { return b.anlage || b.status === 'unklar'; })) return null;
    if (aktiv.some(function (b) { return Number(b.konto) === 7652 && b.status !== 'privat' && !(b.bewirtung && b.bewirtung.mit); })) return null; /* Bewirtung: erst eintragen, mit wem */
    var ids = aktiv.map(function (b) { return b.id; });
    if ((D.fragen || []).some(function (f) { return !f.erledigt && ids.indexOf(f.datensatz) >= 0; })) return null;
    if (aktiv.some(function (b) { var k = b.lesung && b.lesung.ki; return k && (k.doppelt || k.frage || k.an_s1 === false || (k.anzahlung && L.n(k.anzahlung.betrag) > 0)); })) return null;
    /* Datum passt zum Monat (höchstens zwei Monate daneben) */
    var dj = +g.datum.slice(0, 4), dm = +g.datum.slice(5, 7);
    if (Math.abs((dj * 12 + dm) - (g.jahr * 12 + g.monat)) > 2) return null;
    var gesch = aktiv.filter(function (b) { return b.status !== 'privat'; });
    if (!gesch.length) return null;
    var v = L.verlauf(D, g.lieferant, g.gruppe);
    if (!v.gruppen) return null;
    var ok = gesch.every(function (b) {
      var br = L.n(b.brutto), ne = L.n(b.netto), us = L.n(b.ust), art = b.steuerart || 'vst';
      if (!b.konto || !br) return false;
      if (Math.abs(ne + us - br) > 0.011) return false;
      if (art === 'vst') { var satz = L.n(b.steuersatz); if ([20, 13, 10, 19, 5].indexOf(satz) < 0 || Math.abs(us - L.r2(ne * satz / 100)) > 0.021) return false; }
      else if (us) return false;
      return !!v.paare[b.konto + '|' + art];
    });
    if (!ok) return null;
    /* zweite, unabhängige Quelle: E-Rechnung, Text im PDF oder zweite Lesung des Fotos; Bank darf nicht abweichen */
    var sich = L.sicherheit(D, g);
    if (!sich.ok) return null;
    var benutzt = {}; gesch.forEach(function (b) { benutzt[b.konto + '|' + (b.steuerart || 'vst')] = 1; });
    return 'Lieferant und Konten wie bisher (' + Object.keys(benutzt).map(function (p) { return L.paarText(p, v.paare[p]); }).join('; ') + ') · ' + sich.kurz;
  };

  /* ---------- Gegenprobe ohne KI: Text im PDF, eingebettete E-Rechnung, Bank ---------- */
  L.textNorm = function (t) { return String(t || '').replace(/[\u00a0\u202f\u2009\u2007\u2002\u2003]/g, ' ').replace(/[ \t]+/g, ' '); };
  /* alle üblichen Schreibweisen eines Betrags: 1234,50 · 1.234,50 · 1 234,50 · 1'234,50 · 1234.50 · 1,234.50 */
  L.betragFormen = function (x) {
    var c = Math.round(Math.abs(L.n(x)) * 100), ganz = String(Math.floor(c / 100)), dez = L.p2(c % 100), f = {};
    var mit = function (t) { return t ? ganz.replace(/\B(?=(\d{3})+(?!\d))/g, t) : ganz; };
    [',', '.'].forEach(function (d) { ['', '.', ',', ' ', "'"].forEach(function (t) { if (t !== d) f[mit(t) + d + dez] = 1; }); });
    return Object.keys(f);
  };
  function rx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function textVarianten(text) {
    var t = L.textNorm(text);
    return [t, t.replace(/(\d) ([.,]\d)/g, '$1$2').replace(/([.,]) (\d{2})(?!\d)/g, '$1$2')];
  }
  L.betragImText = function (text, x) {
    if (!L.n(x)) return false;
    var formen = L.betragFormen(x), tv = textVarianten(text);
    return formen.some(function (f) {
      var re = new RegExp('(^|[^\\d.,])' + rx(f) + '(?![\\d]|[.,]\\d)');
      return tv.some(function (t) { return re.test(t); });
    });
  };
  var MONATSNAMEN = [
    ['jänner', 'januar', 'jan', 'january', 'enero', 'gennaio', 'janvier'], ['februar', 'feber', 'feb', 'february', 'febrero', 'febbraio', 'février'],
    ['märz', 'mär', 'mar', 'march', 'marzo', 'mars'], ['april', 'apr', 'abril', 'aprile', 'avril'], ['mai', 'may', 'mayo', 'maggio'],
    ['juni', 'jun', 'june', 'junio', 'giugno', 'juin'], ['juli', 'jul', 'july', 'julio', 'luglio', 'juillet'], ['august', 'aug', 'agosto', 'août'],
    ['september', 'sep', 'sept', 'septiembre', 'settembre', 'septembre'], ['oktober', 'okt', 'oct', 'october', 'octubre', 'ottobre', 'octobre'],
    ['november', 'nov', 'noviembre', 'novembre'], ['dezember', 'dez', 'dec', 'december', 'diciembre', 'dicembre', 'décembre']];
  L.datumImText = function (text, iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
    var y = iso.slice(0, 4), yy = y.slice(2), m = +iso.slice(5, 7), d = +iso.slice(8, 10);
    var t = L.textNorm(text).toLowerCase().replace(/(\d)\. (?=\d)/g, '$1.');
    var ds = [L.p2(d), String(d)], ms = [L.p2(m), String(m)], f = [iso, y + '/' + L.p2(m) + '/' + L.p2(d), y + '.' + L.p2(m) + '.' + L.p2(d)];
    ds.forEach(function (a) { ms.forEach(function (b) { ['.', '/', '-'].forEach(function (s) { f.push(a + s + b + s + y, a + s + b + s + yy, b + s + a + s + y); }); }); });
    var fs = f.map(function (x) { return '(^|[^\\d])' + rx(x) + '(?!\\d)'; });
    MONATSNAMEN[m - 1].forEach(function (n) {
      ds.forEach(function (a) { fs.push('(^|[^\\d])' + a + '\\.? ?(de )?' + rx(n) + '\\.?,? (de )?(' + y + '|' + yy + ')(?!\\d)'); });
      fs.push('(^|[^a-zäöüé])' + rx(n) + '\\.? ' + d + ',? ' + y + '(?!\\d)');
    });
    return fs.some(function (r) { return new RegExp(r).test(t); });
  };
  L.nrImText = function (text, nr) {
    var n = String(nr || '').toLowerCase().replace(/\s+/g, '');
    if (n.length < 3) return null;
    return L.textNorm(text).toLowerCase().replace(/\s+/g, '').indexOf(n) >= 0;
  };
  function aktivRows(g) { return g.rows.filter(function (b) { return !b.storniert; }); }
  function summen(g) {
    var a = aktivRows(g), f = a[0] || g.rows[0] || {};
    var vst = a.filter(function (b) { return (b.steuerart || 'vst') === 'vst' && L.n(b.ust); });
    return { rows: a, f: f, brutto: L.r2(Math.abs(a.reduce(function (n, b) { return n + L.n(b.brutto); }, 0))), ust: L.r2(Math.abs(vst.reduce(function (n, b) { return n + L.n(b.ust); }, 0))), vst: vst };
  }
  /* Prüft die gelesenen Werte gegen den Text der PDF (ohne KI) */
  L.textPruefung = function (g, text) {
    var s = summen(g), t = String(text || '');
    if (t.replace(/\s/g, '').length < 20) return { quelle: 'keintext', summe: s.brutto };
    /* Fremdwährung: im Dokument steht der Betrag in der Fremdwährung (z. B. 200.00 USD), den Euro-Betrag liefert der Kontoauszug */
    var fw = s.f.lesung && s.f.lesung.fremd;
    if (fw && fw.waehrung) { var da = L.betragImText(t, fw.betrag); return { quelle: 'text', summe: s.brutto, fremd: fw.waehrung, fremdBetrag: L.n(fw.betrag), fremdOk: da, umgerechnet: true, ok: da }; }
    if (s.f.waehrung && s.f.waehrung !== 'EUR') { var fo = L.fremdWaehrung(g), fb = fo && fo.offen ? fo.gesamt : s.brutto; return { quelle: 'text', summe: s.brutto, fremd: s.f.waehrung, fremdBetrag: fb, fremdOk: L.betragImText(t, fb), ok: false }; }
    var br = L.betragImText(t, s.brutto);
    var ust = s.ust > 0 ? (L.betragImText(t, s.ust) || s.vst.every(function (b) { return L.betragImText(t, b.ust); })) : null;
    return { quelle: 'text', summe: s.brutto, ust_summe: s.ust, brutto: br, ust: ust, datum: L.datumImText(t, g.datum || s.f.datum), nr: (g.rechnungsnr || s.f.rechnungsnr) ? L.nrImText(t, g.rechnungsnr || s.f.rechnungsnr) : null, ok: br && ust !== false };
  };
  /* Eingebettete E-Rechnung (ZUGFeRD/Factur-X/XRechnung als CII oder UBL) lesen – exakte Werte */
  L.eRechnung = function (xml) {
    xml = String(xml || '');
    var cii = /CrossIndustryInvoice/.test(xml), ubl = !cii && /<(?:[\w-]+:)?(Invoice|CreditNote)\b[\s\S]*urn:oasis:names:specification:ubl/.test(xml);
    if (!cii && !ubl) return null;
    var block = function (name, scope) { var m = (scope === undefined ? xml : scope).match(new RegExp('<(?:[\\w-]+:)?' + name + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + name + '>')); return m ? m[1] : ''; };
    var bloecke = function (name, scope) { var re = new RegExp('<(?:[\\w-]+:)?' + name + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + name + '>', 'g'), out = [], m; while ((m = re.exec(scope === undefined ? xml : scope))) out.push(m[1]); return out; };
    var wert = function (name, scope) { var m = (scope === undefined ? xml : scope).match(new RegExp('<(?:[\\w-]+:)?' + name + '\\b[^>]*>([^<]*)</(?:[\\w-]+:)?' + name + '>')); return m ? m[1].trim() : null; };
    var zahl = function (v) { return v === null || v === '' || isNaN(Number(v)) ? null : Math.abs(Number(v)); };
    var name = function (scope) { return wert('Name', block('PartyName', scope)) || wert('RegistrationName', scope) || wert('Name', scope); };
    var x = { format: cii ? 'CII' : 'UBL', steuern: [] };
    if (cii) {
      var doc = block('ExchangedDocument'), d = wert('DateTimeString', block('IssueDateTime', doc)) || '';
      x.nr = wert('ID', doc); x.datum = /^\d{8}$/.test(d) ? d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8) : null;
      var hs = block('ApplicableHeaderTradeSettlement'), sum = block('SpecifiedTradeSettlementHeaderMonetarySummation', hs);
      x.waehrung = wert('InvoiceCurrencyCode', hs) || 'EUR';
      x.netto = zahl(wert('TaxBasisTotalAmount', sum)); x.ust = zahl(wert('TaxTotalAmount', sum)); x.brutto = zahl(wert('GrandTotalAmount', sum));
      bloecke('ApplicableTradeTax', hs).forEach(function (t) { var u = zahl(wert('CalculatedAmount', t)); if (u === null) return; x.steuern.push({ satz: zahl(wert('RateApplicablePercent', t)), basis: zahl(wert('BasisAmount', t)), ust: u, art: wert('CategoryCode', t) }); });
      x.verkaeufer = wert('Name', block('SellerTradeParty')); x.kaeufer = wert('Name', block('BuyerTradeParty'));
    } else {
      var kopf = xml.replace(/<(?:[\w-]+:)?(InvoiceLine|CreditNoteLine)\b[\s\S]*$/, '');
      x.nr = wert('ID', kopf.replace(/<(?:[\w-]+:)?(UBLVersionID|CustomizationID|ProfileID)\b[\s\S]*?<\/(?:[\w-]+:)?\1>/g, ''));
      x.datum = /^\d{4}-\d{2}-\d{2}/.test(wert('IssueDate', kopf) || '') ? wert('IssueDate', kopf).slice(0, 10) : null;
      x.waehrung = wert('DocumentCurrencyCode', kopf) || 'EUR';
      var lm = block('LegalMonetaryTotal', kopf);
      x.netto = zahl(wert('TaxExclusiveAmount', lm)); x.brutto = zahl(wert('TaxInclusiveAmount', lm)) || zahl(wert('PayableAmount', lm));
      var tt = block('TaxTotal', kopf); x.ust = zahl(wert('TaxAmount', tt));
      bloecke('TaxSubtotal', tt).forEach(function (t) { x.steuern.push({ satz: zahl(wert('Percent', t)), basis: zahl(wert('TaxableAmount', t)), ust: zahl(wert('TaxAmount', t)), art: wert('ID', block('TaxCategory', t)) }); });
      x.verkaeufer = name(block('AccountingSupplierParty', kopf)); x.kaeufer = name(block('AccountingCustomerParty', kopf));
    }
    if (x.brutto === null) return null;
    if (x.ust === null && x.netto !== null) x.ust = L.r2(x.brutto - x.netto);
    return x;
  };
  /* Gelesene Werte gegen die E-Rechnung: stimmt alles, oder lässt es sich eindeutig korrigieren? */
  L.eRechnungVergleich = function (g, x) {
    var s = summen(g), out = { quelle: 'xml', format: x.format, summe: s.brutto, brutto: x.brutto, ust: x.ust, nr: x.nr || null, datum: x.datum || null, abw: [] };
    if (x.waehrung && x.waehrung !== 'EUR') {
      var fw = s.f.lesung && s.f.lesung.fremd;
      out.fremd = x.waehrung; out.fremdBetrag = x.brutto;
      out.fremdOk = Math.abs(x.brutto - (fw && fw.waehrung === x.waehrung ? L.n(fw.betrag) : s.brutto)) <= 0.01;
      out.umgerechnet = !!(fw && fw.waehrung === x.waehrung); out.ok = out.umgerechnet && out.fremdOk; return out;
    }
    var alleVst = s.rows.every(function (b) { return (b.steuerart || 'vst') === 'vst'; });
    if (Math.abs(x.brutto - s.brutto) > 0.01) out.abw.push('brutto');
    if (alleVst && x.ust !== null && Math.abs(x.ust - s.ust) > 0.01) out.abw.push('ust');
    var korr = {};
    if (out.abw.length && alleVst && x.steuern.length === s.rows.length) {
      var frei = s.rows.slice(), zeilen = {};
      var passt = x.steuern.every(function (t) {
        var i = frei.findIndex(function (b) { return Math.abs(L.n(b.steuersatz) - L.n(t.satz)) < 0.01; });
        if (i < 0 || t.basis === null) return false;
        var b = frei.splice(i, 1)[0];
        zeilen[b.id] = { netto: L.r2(t.basis), ust: L.r2(t.ust), brutto: L.r2(t.basis + t.ust) };
        return true;
      });
      var neuSumme = L.r2(Object.keys(zeilen).reduce(function (n, k) { return n + zeilen[k].brutto; }, 0));
      if (passt && Math.abs(neuSumme - x.brutto) <= 0.011) { korr.zeilen = zeilen; out.vorher = s.brutto; out.summe = neuSumme; out.abw = []; }
    }
    if (x.datum && x.datum !== (g.datum || s.f.datum)) korr.datum = x.datum;
    if (x.nr && String(x.nr).replace(/\s/g, '') !== String(g.rechnungsnr || s.f.rechnungsnr || '').replace(/\s/g, '')) korr.rechnungsnr = String(x.nr).slice(0, 80);
    if (Object.keys(korr).length) out.korrektur = korr;
    out.ok = !out.abw.length;
    return out;
  };
  /* Gegenprobe mit dem Kontoauszug */
  L.bankProbe = function (D, g) {
    var s = summen(g);
    if (g.zahlung !== 'bank' || g.quelle === 'import') return null;
    var bks = D.bank.filter(function (x) { return x.beleg_gruppe === g.gruppe; });
    if (!bks.length) { var bis = L.bankBis(D); return { stufe: 'offen', bis: bis, abgedeckt: !!(bis && g.datum && bis >= g.datum) }; }
    /* mehrere Abbuchungen zu einem Beleg (z. B. Uber-Fahrten einer Reise) zählen zusammen */
    /* ein Teil bar bezahlt (z. B. Anzahlung): vom Konto kommt nur der Rest */
    var bar = L.barAnteil(g), soll = L.r2(s.brutto - bar);
    var betrag = L.r2(bks.reduce(function (n, x) { return n + Math.abs(L.n(x.betrag)); }, 0)), diff = L.r2(betrag - soll);
    return { stufe: Math.abs(diff) <= 0.05 ? 'ok' : 'diff', rund: Math.abs(diff) > 0.01 && Math.abs(diff) <= 0.05, bank: bks[0], n: bks.length, betrag: betrag, diff: diff, bar: bar, soll: soll };
  };
  /* Wie sicher sind die Werte eines Belegs? Zeilen für die Anzeige und ob die App ihn selbst bestätigen darf */
  L.sicherheit = function (D, g) {
    var s = summen(g), l = s.f.lesung || {}, p = l.pruefung, k = l.kontrolle, z = [], ok = false, kurz = '';
    var fr = function (x) { return Math.abs(L.n(x) - s.brutto) <= 0.011; };
    if (g.quelle === 'import') return { ok: true, zeilen: [], kurz: '', import: true };
    var fu = L.fremdWaehrung(g); fu = fu && !fu.offen && fr(fu.eur) ? fu : null;
    if (fu) {
      /* auf Euro umgerechnete Fremdwährung: das Dokument zeigt den Fremdbetrag, der Kontoauszug denselben Ursprungsbetrag und den Euro-Betrag */
      var fb = L.fmt(fu.betrag) + ' ' + fu.waehrung, fr2 = L.r2(fu.betrag - L.n((l.fremd || {}).bar));
      var pf = p && p.fremd === fu.waehrung && Math.abs(L.n(p.fremdBetrag !== undefined ? p.fremdBetrag : p.summe) - fu.betrag) <= 0.011 ? p : null;
      if (pf && pf.fremdOk === true) z.push({ a: 'ok', t: 'Im Dokument gefunden: ' + fb + '.' });
      else if (pf && pf.fremdOk === false) z.push({ a: 'warn', t: 'Der Betrag ' + fb + ' steht so nicht im Dokument. Bitte prüfen.' });
      var ub = D.bank.filter(function (x) { return x.beleg_gruppe === g.gruppe; }).map(L.ursprung).filter(Boolean);
      var umr = 'als ' + L.eur(fu.eur) + ' übernommen' + (fu.kurs ? ' (Kurs ' + String(fu.kurs).replace('.', ',') + ')' : '');
      if (ub.length === 1 && ub[0].waehrung === fu.waehrung && Math.abs(ub[0].betrag - fr2) < 0.005) {
        ok = !(pf && pf.fremdOk === false); kurz = 'Fremdwährung laut Kontoauszug';
        z.push({ a: 'ok', t: 'Rechnung ' + fb + ', im Kontoauszug derselbe Ursprungsbetrag; ' + umr + '.' });
      } else z.push({ a: 'info', t: 'Rechnung ' + fb + ', ' + umr + (fu.quelle === 'hand' ? ' (Euro-Betrag von Hand bestätigt)' : '') + '.' });
    } else if (p && p.quelle === 'xml' && fr(p.summe)) {
      if (p.ok) { ok = true; kurz = 'Beträge laut E-Rechnung'; z.push({ a: 'ok', t: 'E-Rechnung in der PDF: Betrag' + (p.nr ? ', Nummer' : '') + (p.datum ? ' und Datum' : '') + ' exakt übernommen.' + (p.vorher !== undefined ? ' Vorher gelesen: ' + L.eur(p.vorher) + '.' : '') }); }
      else if (p.fremd) z.push({ a: 'warn', t: 'E-Rechnung in ' + p.fremd + ': bitte den Euro-Betrag selbst prüfen.' });
      else z.push({ a: 'bad', t: 'Laut eingebetteter E-Rechnung ' + L.eur(p.brutto) + (p.ust !== null && p.abw.indexOf('ust') >= 0 ? ' (Steuer ' + L.eur(p.ust) + ')' : '') + ', gelesen ' + L.eur(s.brutto) + '. Bitte prüfen.' });
    } else if (p && p.quelle === 'text' && fr(p.summe)) {
      if (p.fremd) z.push({ a: 'warn', t: 'Rechnung in ' + p.fremd + ': bitte den Euro-Betrag selbst prüfen.' });
      else if (!p.brutto) z.push({ a: 'warn', t: 'Der Betrag ' + L.eur(s.brutto) + ' steht so nicht im Dokument. Bitte prüfen.' });
      else if (p.ust === false) z.push({ a: 'warn', t: 'Die Steuer ' + L.eur(p.ust_summe) + ' steht so nicht im Dokument. Bitte prüfen.' });
      else {
        ok = true; kurz = 'Betrag im Dokument gefunden';
        var ge = ['Betrag ' + L.eur(s.brutto)]; if (p.ust && p.ust_summe) ge.push('Steuer ' + L.eur(p.ust_summe)); if (p.datum) ge.push('Datum'); if (p.nr) ge.push('Rechnungsnummer');
        z.push({ a: 'ok', t: 'Im Dokument gefunden: ' + ge.join(', ') + '.' + (p.datum === false ? ' Das Datum steht in anderer Schreibweise da.' : '') + (p.nr === false ? ' Die Rechnungsnummer steht anders da.' : '') });
      }
    } else if (k && !k.fehler && k.brutto_erst !== undefined && fr(k.brutto_erst)) {
      if (k.gleich) { ok = true; kurz = 'zweimal gleich gelesen'; z.push({ a: 'ok', t: 'Foto zweimal unabhängig gelesen: beide Male ' + L.eur(s.brutto) + (k.ust !== null && k.ust !== undefined && s.ust ? ', Steuer ' + L.eur(k.ust) : '') + '.' }); }
      else z.push({ a: 'warn', t: 'Zweite Lesung: ' + (k.abweichung || []).join(', ') + '. Bitte prüfen.' });
    } else if (k && k.fehler) z.push({ a: 'info', t: 'Die zweite Lesung hat nicht geklappt. Bitte den Betrag selbst kurz prüfen.' });
    else if ((p && p.summe !== undefined && !fr(p.summe)) || (k && k.brutto_erst !== undefined && !fr(k.brutto_erst))) z.push({ a: 'info', t: 'Seit der Prüfung von Hand geändert.' });
    else if (p && p.quelle === 'keintext') z.push({ a: 'info', t: 'Die PDF enthält keinen Text (Scan). Bitte den Betrag selbst kurz prüfen.' });
    else if (p && p.quelle === 'fehler') z.push({ a: 'info', t: 'Das Dokument ließ sich nicht prüfen.' });
    else if (s.f.datei) z.push({ a: 'info', t: 'Noch nicht gegen das Dokument geprüft.', pruefen: /\.pdf$/i.test(s.f.datei) });
    var bp = L.bankProbe(D, g);
    if (bp && bp.stufe === 'ok') z.push({ a: 'ok', t: (bp.n > 1 ? bp.n + ' Abbuchungen ab ' : 'Abbuchung am ') + L.datum(bp.bank.datum) + ' über ' + L.eur(bp.betrag) + (bp.bar ? ' plus ' + L.eur(bp.bar) + ' bar' : '') + (bp.rund ? ' stimmt bis auf ' + L.eur(Math.abs(bp.diff)) + ' Rundung.' : ' stimmt.') });
    else if (bp && bp.stufe === 'diff') { ok = false; z.push({ a: 'bad', t: 'Abbuchung am ' + L.datum(bp.bank.datum) + ' über ' + L.eur(bp.betrag) + ': ' + L.eur(Math.abs(bp.diff)) + (bp.diff > 0 ? ' mehr' : ' weniger') + ' als ' + (bp.bar ? 'erwartet (Beleg ' + L.eur(s.brutto) + ' minus ' + L.eur(bp.bar) + ' bar).' : 'der Beleg.') + (bp.diff < 0 && !bp.bar ? ' War der Rest bar bezahlt (Anzahlung)?' : '') }); }
    /* noch keine Abbuchung: das sagt schon der Hinweis „noch nicht bezahlt“ im Beleg */
    var stufe = z.some(function (x) { return x.a === 'bad'; }) ? 'bad' : z.some(function (x) { return x.a === 'warn'; }) ? 'warn' : ok ? (bp && bp.stufe === 'offen' ? 'vorlaeufig' : 'geprueft') : 'offen';
    return { ok: ok, kurz: kurz, zeilen: z, stufe: stufe, bank: bp };
  };
  L.imMonat = function (iso, j, m) { return !!iso && iso.slice(0, 7) === j + '-' + L.p2(m); };
  L.esc = function (s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  L.STOP = ['gmbh', 'und', 'der', 'die', 'das', 'austria', 'tankstelle', 'service', 'sagt', 'danke', 'www', 'com', 'ag', 'eu', 'the', 'trip', 'business', 'mastercard'];
  L.tokens = function (s) {
    return (String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) || [])
      .filter(function (w) { return w.length >= 3 && L.STOP.indexOf(w) < 0 && !/^\d+$/.test(w); });
  };
  L.aehnlich = function (a, b) { var x = L.tokens(a), y = L.tokens(b); return x.some(function (w) { return y.some(function (v) { return v === w || (w.length >= 4 && v.length >= 4 && (v.indexOf(w) === 0 || w.indexOf(v) === 0)); }); }); };
  /* kurze Firmennamen, die L.tokens auslässt (z. B. „ZR“ in „ZR DENIA“ und „ZR Neumáticos“): erstes Wort gleich */
  L.ersterName = function (a, b) {
    var w = function (s) { var m = String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/); return m && /[a-z]/.test(m[0]) ? m[0] : ''; };
    var x = w(a);
    return x.length >= 2 && x === w(b) && L.STOP.indexOf(x) < 0;
  };
  L.anbieter = function (name) {
    var t = L.tokens(String(name || '').replace(/\*.*$/, ' ').replace(/\b(amzn|amazon)\b.*$/i, 'amazon'));
    return t.slice(0, 2).join(' ') || String(name || '').toLowerCase().trim();
  };

  /* ---------- Konten ---------- */
  L.kfz = function (k) { k = Number(k); return k === 630 || (k >= 7250 && k <= 7259); };
  L.ausgabeKonto = function (k) { k = Number(k); return k >= 4000 && k < 9000 || (k > 0 && k < 1000); };
  L.STEUERART = { vst: 'Vorsteuer', rc: 'Reverse Charge', ig: 'ig Erwerb', ausland: 'Ausländische Steuer', keine: 'ohne Vorsteuer' };

  /* ---------- Belege ---------- */
  L.aktiv = function (b) { return !b.storniert; };
  /* zählt in UVA, Excel und Summen: nicht storniert, nicht privat, kein ungeklärtes Doppel */
  L.doppelVerdacht = function (b) { return b.bestaetigt === false && !!(b.lesung && b.lesung.ki && b.lesung.ki.doppelt_gruppe); };
  /* Rechnung an jemand anderen (z. B. falsch hineingezogen): zählt erst, wenn sie bestätigt oder als S1 Secure markiert ist */
  L.fremdVerdacht = function (b) { var l = b.lesung; return b.bestaetigt === false && !!(l && l.ki && l.ki.an_s1 === false && !l.an_s1_ok); };
  /* „Nach der Prüfung geändert“ zählt nur, wenn jemand anders als Jürgen geprüft hat (Kontrolle durch Dagmar).
     Prüft Jürgen selbst, warnt nur die UVA-Selbstprüfung, wenn sich die Zahlen eines gemeldeten Monats ändern. */
  L.danachGeaendert = function (mo) { return !!(mo && mo.geprueft_am && mo.nach_pruefung_geaendert && mo.geprueft_von && mo.geprueft_von !== 'j'); };
  L.zaehlt = function (b) { return !b.storniert && b.status !== 'privat' && !L.doppelVerdacht(b) && !L.fremdVerdacht(b); };
  L.belegNr = function (b) { return b && b.nr ? b.nr + '/' + String(b.jahr).slice(2) : ''; };
  L.gruppen = function (belege, filter) {
    var map = {}, out = [];
    belege.forEach(function (b) {
      if (filter && !filter(b)) return;
      var g = map[b.gruppe];
      if (!g) { g = map[b.gruppe] = { gruppe: b.gruppe, rows: [], brutto: 0, netto: 0, ust: 0 }; out.push(g); }
      g.rows.push(b);
    });
    out.forEach(function (g) {
      var f = g.rows[0];
      ['jahr', 'monat', 'nr', 'datum', 'lieferant', 'text', 'zahlung', 'status', 'datei', 'storniert', 'bestaetigt', 'konto', 'steuerart', 'quelle', 'anlage', 'garantie_bis', 'notiz', 'rechnungsnr', 'waehrung'].forEach(function (k) { g[k] = f[k]; });
      g.rows.forEach(function (b) {
        if (b.storniert) return;
        g.brutto += L.n(b.brutto); g.netto += L.n(b.netto); g.ust += L.n(b.ust);
        if (!g.datum && b.datum) g.datum = b.datum;
        if (b.status === 'unklar') g.status = 'unklar';
        if (!b.bestaetigt) g.bestaetigt = false;
        if (b.datei && !g.datei) g.datei = b.datei;
        if (b.seiten && b.seiten.length && !g.seiten) g.seiten = b.seiten.slice();
        if (L.n(b.bar_anteil) > 0 && !g.bar_anteil) g.bar_anteil = L.r2(L.n(b.bar_anteil));
      });
      if (!g.seiten) g.seiten = [];
      if (!g.bar_anteil) g.bar_anteil = null;
      g.brutto = L.r2(g.brutto); g.netto = L.r2(g.netto); g.ust = L.r2(g.ust);
      g.storniert = g.rows.every(function (b) { return b.storniert; });
      /* einzelne Zeilen können privat sein (z. B. Getränk auf der Tankrechnung): ganz privat nur, wenn alle Zeilen privat sind */
      var aktiv = g.rows.filter(function (b) { return !b.storniert; }), priv = aktiv.filter(function (b) { return b.status === 'privat'; });
      g.privat = L.r2(priv.reduce(function (n, b) { return n + L.n(b.brutto); }, 0));
      g.privatNetto = L.r2(priv.reduce(function (n, b) { return n + L.n(b.netto); }, 0));
      g.privatUst = L.r2(priv.reduce(function (n, b) { return n + L.n(b.ust); }, 0));
      if (aktiv.length) {
        var gesch = aktiv.filter(function (b) { return b.status !== 'privat'; });
        g.status = !gesch.length ? 'privat' : gesch.some(function (b) { return b.status === 'unklar'; }) ? 'unklar' : gesch[0].status;
      }
    });
    return out;
  };
  /* alle Dateien eines Belegs: Seite 1 und weitere Seiten */
  L.dateien = function (g) {
    var out = [];
    [g && g.datei].concat((g && g.seiten) || []).forEach(function (p) { if (p && out.indexOf(p) < 0) out.push(p); });
    return out;
  };
  /* Teil bar bezahlt (z. B. Anzahlung), der Rest über das Konto; bei reinen Barbelegen 0 */
  L.barAnteil = function (g) {
    if (!g || g.zahlung !== 'bank') return 0;
    var b = L.r2(L.n(g.bar_anteil));
    return b > 0 ? Math.min(b, L.r2(L.n(g.brutto))) : 0;
  };
  /* so viel muss vom Konto abgehen */
  L.bankSoll = function (g) { return L.r2(L.n(g.brutto) - L.barAnteil(g)); };
  L.sortBelege = function (a, b) {
    if (a.nr && b.nr) return a.nr - b.nr;
    if (a.nr) return -1; if (b.nr) return 1;
    if (a.zahlung !== b.zahlung) return a.zahlung === 'bank' ? -1 : 1;
    return String(a.datum || '9').localeCompare(String(b.datum || '9'));
  };
  L.dateiname = function (g, seite, pfad) {
    var nr = g.nr ? g.nr + '-' + String(g.jahr).slice(2) : 'neu-' + String(g.gruppe).slice(0, 6);
    var name = String(g.lieferant || 'Beleg').normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'Beleg';
    var ext = (String(pfad || g.datei || '').match(/\.([a-z0-9]+)$/i) || [, 'pdf'])[1].toLowerCase();
    return nr + '_' + name + '_' + L.fmt(g.brutto).replace(/\./g, '').replace('−', '-') + (seite > 1 ? '_Seite-' + seite : '') + '.' + ext;
  };

  /* ---------- Ausgangsrechnungen ---------- */
  L.ausgestellt = function (a) { return !a.entwurf && !a.storniert; };
  L.bezahlt = function (a) { return !!a.bezahlt_am || (a.bezahlt_betrag !== null && a.bezahlt_betrag !== undefined); };
  L.offen = function (a) { return L.ausgestellt(a) && !L.bezahlt(a); };
  L.faelligAm = function (a) { return L.plusTage(a.datum, Number(a.ziel) || 14); };
  L.kundeName = function (D, a) { var k = (D.kunden || []).find(function (x) { return x.id === a.kunde_id; }); return k ? k.kurz : a.kunde; };
  L.rgAnteil = function (a) {
    var br = L.n(a.brutto), bz = a.bezahlt_betrag === null || a.bezahlt_betrag === undefined ? br : L.n(a.bezahlt_betrag);
    return br > 0 && Math.abs(bz - br) > 0.01 ? bz / br : 1;
  };

  /* ---------- Umsatzsteuer (Istbesteuerung) ---------- */
  L.istAb = function (D) { return (D.einst.steuer && D.einst.steuer.ist_ab) || '2026-01-01'; };
  L.uva = function (D, j, m) {
    var istAb = L.istAb(D), warte = L.wartend(D), r = { jahr: j, monat: m, umsaetze: [], vst: [], rc: [], ig: [], unklar: [], ohne: [], wartet: [] };
    var k000 = 0, ust = 0;
    D.ausgang.forEach(function (a) {
      if (!L.ausgestellt(a) || !L.imMonat(a.bezahlt_am, j, m) || a.datum < istAb) return;
      var f = L.rgAnteil(a); k000 += L.n(a.netto) * f; ust += L.n(a.ust) * f; r.umsaetze.push(a);
    });
    var k060 = 0, k057 = 0, k066 = 0, k070 = 0, k072 = 0, k065 = 0;
    D.belege.forEach(function (b) {
      if (b.jahr !== j || b.monat !== m || !L.zaehlt(b)) return;
      if (warte[b.gruppe]) { r.wartet.push(b); return; } /* noch nicht bezahlt: zählt im Monat der Zahlung */
      if (b.status === 'unklar') r.unklar.push(b);
      var satz = b.steuersatz === null || b.steuersatz === undefined || b.steuerart !== 'vst' ? 20 : L.n(b.steuersatz);
      if (b.steuerart === 'vst') { k060 += L.n(b.ust); r.vst.push(b); }
      else if (b.steuerart === 'rc') { var s = L.r2(L.n(b.netto) * (b.steuersatz ? L.n(b.steuersatz) : 20) / 100); k057 += s; if (!L.kfz(b.konto)) k066 += s; r.rc.push(b); }
      else if (b.steuerart === 'ig') { var t = L.r2(L.n(b.netto) * (b.steuersatz ? L.n(b.steuersatz) : 20) / 100); k070 += L.n(b.netto); k072 += t; if (!L.kfz(b.konto)) k065 += t; r.ig.push(b); }
      else r.ohne.push(b);
      void satz;
    });
    r.kz = { '000': L.r2(k000), '022': L.r2(k000), '057': L.r2(k057), '070': L.r2(k070), '072': L.r2(k072), '060': L.r2(k060), '065': L.r2(k065), '066': L.r2(k066) };
    r.ust = L.r2(ust);
    r.zahllast = L.r2(ust + k057 + k072 - k060 - k066 - k065);
    r.faellig = L.uvaFaellig(j, m);
    var mo = L.monat(D, j, m);
    r.gemeldet = mo && mo.uva_gemeldet_am;
    r.bezahlt = mo && (mo.uva_bezahlt_am || (mo.uva_bezahlt !== null && mo.uva_bezahlt !== undefined));
    r.gemeldetBetrag = mo && mo.uva_zahllast !== null && mo.uva_zahllast !== undefined ? L.n(mo.uva_zahllast) : null;
    r.bezahltBetrag = mo && mo.uva_bezahlt !== null && mo.uva_bezahlt !== undefined ? L.n(mo.uva_bezahlt) : null;
    r.zahlung = L.uvaZahlung(D, j, m);
    if (!r.bezahlt && r.zahlung) { r.bezahlt = true; r.bezahltBetrag = -L.n(r.zahlung.betrag); }
    r.erledigt = r.zahllast <= 0 ? !!r.gemeldet || r.bezahlt : r.bezahlt;
    return r;
  };
  /* Zahlung ans Finanzamt mit "U MM/JJ" im Verwendungszweck */
  L.uvaZahlung = function (D, j, m) {
    return D.bank.find(function (b) {
      if (b.betrag >= 0 || !/finanzamt/i.test(b.name)) return false;
      var x = String(b.info).match(/\bU\s*(\d{1,2})\s*\/\s*(\d{2,4})/);
      if (!x) return false;
      var y = Number(x[2]); if (y < 100) y += 2000;
      return Number(x[1]) === m && y === j;
    }) || null;
  };
  L.monat = function (D, j, m) { return D.monate.find(function (x) { return x.jahr === j && x.monat === m; }) || null; };

  /* ---------- Termine, Kontostand, Rücklage ---------- */
  L.kontostand = function (D) {
    var st = D.einst.start || {}, ab = st.kontostand_datum || '1900-01-01', v = L.n(st.kontostand), letzt = ab;
    D.bank.forEach(function (b) { if (b.datum > ab) { v += L.n(b.betrag); if (b.datum > letzt) letzt = b.datum; } });
    return { betrag: L.r2(v), stand: letzt };
  };
  /* bis zu welchem Tag Kontoauszüge eingelesen sind: danach kann die App Zahlungen noch nicht sehen */
  L.bankBis = function (D) { var s = null; D.bank.forEach(function (b) { if (!s || b.datum > s) s = b.datum; }); return s; };
  L.ESTQ = [[2, 15], [5, 15], [8, 15], [11, 15]];
  L.SVSQ = [[2, 28], [5, 31], [8, 31], [11, 30]];
  /* ---------- Ausblick: SVS und Einkommensteuer im nächsten Jahr ----------
     SVS (§ 25a GSVG): vorläufige monatliche Beitragsgrundlage = endgültige Beitragsgrundlage des drittvorangegangenen Jahres / 12
     × Aufwertungszahlen des Beitragsjahres und der beiden Jahre davor, mindestens MBG, höchstens HBG.
     Werte: af = Produkt der drei Aufwertungszahlen (2026 laut WKO 1,181; 2027 = 1,046 × 1,073 × 1,063, noch nicht kundgemacht),
     hbg = 35 × tägliche ASVG-Höchstbeitragsgrundlage, uv = Unfallversicherung je Monat (2027 = 12,95 × 1,046). */
  L.SVW = {
    2026: { af: 1.181, mbg: 551.10, hbg: 8085, uv: 12.95, amtlich: true },
    2027: { af: Math.round(1.046 * 1.073 * 1.063 * 1000) / 1000, mbg: 551.10, hbg: 8645, uv: 13.55, amtlich: false }
  };
  L.SVS_SATZ = { pv: 0.185, kv: 0.068, sv: 0.0153 };
  L.svsSchaetzung = function (st, jahr) {
    st = st || {};
    var w = L.SVW[jahr], bgl = L.n((st.svs_bgl || {})[jahr - 3]);
    if (!w || !(bgl > 0)) return null;
    var mon = Math.min(w.hbg, Math.max(w.mbg, Math.round(bgl / 12 * w.af * 100) / 100));
    var q = 3 * mon, laufend = L.r2(L.r2(q * L.SVS_SATZ.pv) + L.r2(q * L.SVS_SATZ.kv) + L.r2(q * L.SVS_SATZ.sv) + 3 * w.uv);
    var ausgleich = L.n((st.svs_ausgleich || {})[jahr]) || 0, aq = L.r2(ausgleich / 4);
    return { jahr: jahr, basisJahr: jahr - 3, bgl: bgl, af: w.af, monat: mon, laufend: laufend, ausgleich: ausgleich, quartal: L.r2(laufend + aq), amtlich: w.amtlich,
      text: 'berechnet: Beitragsgrundlage ' + (jahr - 3) + ' ' + L.eur(bgl) + ' × ' + String(w.af).replace('.', ',') + ' → ' + L.eur(mon) + ' im Monat' +
        (aq ? (aq > 0 ? ' + Nachzahlung ' : ' − Gutschrift ') + L.eur(Math.abs(aq)) + ' je Quartal' : '') + (w.amtlich ? '' : ' (Werte ' + jahr + ' noch vorläufig)') + ', bis die Vorschreibung ' + jahr + ' kommt' };
  };
  /* ESt-Vorauszahlung (§ 45 EStG): Basis ist die zuletzt veranlagte Steuer, + 4 % wenn der Bescheid erstmals für das Folgejahr wirkt,
     + 5 % für jedes weitere Jahr. Der Vorauszahlungsbescheid gilt „für … und Folgejahre“, also bis zum nächsten Bescheid.
     Vorauszahlungen bis 300 € werden nicht festgesetzt. */
  L.estVzNeu = function (est) { var v = Math.floor(L.n(est) * 1.04); return v > 300 ? v : 0; };
  L.ausblick = function (D, jahr) {
    var st = D.einst.steuer || {}, vj = jahr - 1;
    var bescheidJahr = st.est_vz_bescheid ? +String(st.est_vz_bescheid).slice(0, 4) : null;
    var vs = L.vorschau(D, vj), estVj = vs.jahr.est;
    var vzJahr = L.n(st.est_vz_jahr), neu = L.estVzNeu(estVj);
    var svs = L.svsSchaetzung(st, jahr), svsTermine = L.termine(D, jahr).filter(function (t) { return t.art === 'svs'; });
    var svsSumme = L.r2(svsTermine.reduce(function (s, t) { return s + (L.n(t.betrag) || 0); }, 0));
    return {
      jahr: jahr, vorjahr: vj, bescheid: st.est_vz_bescheid || null, bescheidJahr: bescheidJahr,
      vzJahr: vzJahr, vzQuartal: L.n(st.est_vz_quartal), estVorjahr: estVj, vzVorjahr: vs.jahr.vz, differenzVorjahr: vs.jahr.differenz, vorjahrMonate: vs.monate,
      vzNeu: neu, vzNeuQuartal: L.r2(neu / 4), vzAenderung: L.r2(neu - vzJahr),
      svs: svs, svsTermine: svsTermine, svsSumme: svsSumme
    };
  };
  L.bankNahe = function (D, iso, re, vor, nach) {
    return D.bank.find(function (b) { var t = L.tageBis(b.datum, iso); return b.betrag < 0 && re.test(b.name + ' ' + b.info) && t <= vor && -t <= nach; }) || null;
  };
  /* Betrag laut abgelegter Post (Benachrichtigung, Vorschreibung) für einen Termin, wenn die Fälligkeit passt */
  L.postBetrag = function (D, re, iso) {
    var u = (D.einst.unterlagen || []).filter(function (x) {
      var z = x.art === 'behoerde' && x.info && x.info.naechste_zahlung;
      return z && re.test(x.stelle || '') && z.faellig && Math.abs(L.tageBis(z.faellig, iso)) <= 10;
    }).sort(function (a, b) { return String(b.datum || b.am).localeCompare(String(a.datum || a.am)); })[0];
    return u ? { betrag: L.n(u.info.naechste_zahlung.betrag), was: u.info.naechste_zahlung.was || u.titel, quelle: u } : null;
  };
  L.termine = function (D, jahr) {
    var st = D.einst.steuer || {}, out = [];
    var istAb = L.istAb(D);
    for (var i = -2; i < 10; i++) {
      var x = L.monatPlus(jahr, 1, i);
      if (L.monatsEnde(x.jahr, x.monat) < istAb) continue;
      var u = L.uva(D, x.jahr, x.monat);
      if (x.jahr * 12 + x.monat > Number(L.heute().slice(0, 4)) * 12 + Number(L.heute().slice(5, 7)) && !u.gemeldet) {
        out.push({ datum: u.faellig, art: 'uva', titel: 'UVA ' + L.MONATE[x.monat] + ' ' + x.jahr, betrag: null, erledigt: false, offenNoch: true, jahr: x.jahr, monat: x.monat });
        continue;
      }
      out.push({ datum: u.faellig, art: 'uva', titel: 'UVA ' + L.MONATE[x.monat] + ' ' + x.jahr, betrag: u.gemeldetBetrag !== null ? u.gemeldetBetrag : u.zahllast, erledigt: u.erledigt, jahr: x.jahr, monat: x.monat, zahlung: u.zahlung });
    }
    var vzq = L.n(st.est_vz_quartal), man = D.einst.termine_erledigt || {};
    L.ESTQ.forEach(function (q) {
      var iso = jahr + '-' + L.p2(q[0]) + '-' + L.p2(q[1]);
      var z = L.bankNahe(D, iso, /finanzamt.*\bE\b/i, 25, 30), m = man['est|' + iso], p = L.postBetrag(D, /finanzamt/i, iso);
      out.push({ datum: iso, art: 'est', key: 'est|' + iso, titel: 'Einkommensteuer-Vorauszahlung', betrag: z ? Math.abs(L.n(z.betrag)) : p ? p.betrag : vzq, post: p, erledigt: !!z || !!m, zahlung: z, manuell: m || null });
    });
    var sq = L.n(st.svs_quartal);
    /* Quartalsbetrag eine Schätzung (kein Betrag aus einer Vorschreibung)? Dann geht die Rechnung nach § 25a GSVG vor, sobald die Basis eingetragen ist */
    var sqGeschaetzt = !!(st.svs_quartal_hinweis && L.n(st.svs_quartal_hinweis.betrag) === sq), sch = sqGeschaetzt ? L.svsSchaetzung(st, jahr) : null;
    L.SVSQ.forEach(function (q) {
      var iso = jahr + '-' + L.p2(q[0]) + '-' + L.p2(q[1]);
      var z = L.bankNahe(D, iso, /sozialversicherung|\bsvs\b/i, 25, 30), m = man['svs|' + iso], p = L.postBetrag(D, /svs|sozialversicherung/i, iso);
      var gs = !z && !p && sqGeschaetzt ? (sch ? sch.text : st.svs_quartal_hinweis.text) : null;
      var bt = z ? Math.abs(L.n(z.betrag)) : p ? p.betrag : sch ? sch.quartal : sq;
      out.push({ datum: iso, art: 'svs', key: 'svs|' + iso, titel: 'SVS-Beiträge', betrag: bt, post: p, geschaetzt: gs, erledigt: !!z || !!m, zahlung: z, manuell: m || null });
    });
    out.sort(function (a, b) { return a.datum.localeCompare(b.datum); });
    return out.filter(function (t) { return t.datum.slice(0, 4) === String(jahr); });
  };
  L.ruecklage = function (D) {
    var heute = L.heute(), j = +heute.slice(0, 4), m = +heute.slice(5, 7), posten = [];
    /* abgelaufene Monate ohne Zahlung und der laufende Monat bis heute */
    for (var i = -3; i <= 0; i++) {
      var x = L.monatPlus(j, m, i), u = L.uva(D, x.jahr, x.monat);
      if (u.bezahlt || u.zahllast <= 0) continue;
      if (u.gemeldetBetrag !== null && u.gemeldetBetrag <= 0) continue;
      posten.push({ titel: 'UVA ' + L.MONATE[x.monat] + (i === 0 ? ' (bis heute)' : ''), betrag: u.zahllast, datum: u.faellig, art: 'uva', jahr: x.jahr, monat: x.monat });
    }
    var bis = L.plusTage(heute, 45);
    [j, j + 1].forEach(function (jj) {
      L.termine(D, jj).forEach(function (t) {
        if (t.art === 'uva' || t.erledigt || t.datum < L.plusTage(heute, -20) || t.datum > bis) return;
        posten.push({ titel: t.titel, betrag: t.betrag, datum: t.datum, art: t.art, hinweis: t.post ? 'laut ' + (t.post.quelle.titel || 'Schreiben') + (t.post.quelle.datum ? ' vom ' + L.datum(t.post.quelle.datum) : '') : t.geschaetzt || undefined });
      });
    });
    /* Guthaben am Abgabenkonto verrechnet das Finanzamt mit den nächsten fälligen Abgaben (UVA, ESt), der Reihe nach.
       Was seit dem eingetragenen Stand schon fällig war, hat es bereits verbraucht (auch wenn die Abgabe als bezahlt vermerkt ist). */
    var gf = L.guthabenFrei(D), rest = gf.frei;
    posten.filter(function (p) { return p.art === 'est' || p.art === 'uva'; }).sort(function (a, b) { return String(a.datum).localeCompare(String(b.datum)); }).forEach(function (p) {
      if (rest <= 0 || !(p.betrag > 0)) return;
      var abz = Math.min(rest, p.betrag); rest = L.r2(rest - abz);
      p.hinweis = (p.hinweis ? p.hinweis + ', ' : '') + 'abzüglich Guthaben am Abgabenkonto ' + L.eur(abz); p.betrag = L.r2(p.betrag - abz);
    });
    var summe = L.r2(posten.reduce(function (n, p) { return n + L.n(p.betrag); }, 0));
    var kh = L.kontostandHeute(D);
    return { posten: posten, summe: summe, kontostand: kh.auszug, heute: kh, frei: L.r2(kh.betrag - summe), guthaben: gf };
  };
  /* Wie viel vom eingetragenen Guthaben am Abgabenkonto ist heute noch frei?
     Guthaben laut FinanzOnline am Stand-Tag − Abgaben, die seither fällig wurden (UVA laut Meldung bzw. App, ESt-Vorauszahlung)
     + Zahlungen ans Finanzamt seither (laut Kontoauszug) − Rückzahlungen vom Finanzamt. Nie unter 0. */
  L.guthabenFrei = function (D) {
    var st = (D.einst && D.einst.steuer) || {}, start = L.n(st.abgabenkonto_guthaben), stand = st.abgabenkonto_stand || null, heute = L.heute();
    var out = { start: start, stand: stand, frei: start, verrechnet: [], zahlungen: 0 };
    if (!stand || !start) return out;
    var ev = [], hj = +heute.slice(0, 4), hm = +heute.slice(5, 7), gesehen = {};
    for (var i = -6; i <= 0; i++) {
      var x = L.monatPlus(hj, hm, i), u = L.uva(D, x.jahr, x.monat);
      if (!u.faellig || u.faellig <= stand || u.faellig > heute || gesehen[u.faellig]) continue;
      gesehen[u.faellig] = 1;
      var bt = u.gemeldetBetrag !== null ? u.gemeldetBetrag : u.zahllast;
      if (bt) ev.push({ datum: u.faellig, schuld: { titel: 'UVA ' + L.MONATE[x.monat] + ' ' + x.jahr, betrag: L.r2(bt), datum: u.faellig, art: 'uva', jahr: x.jahr, monat: x.monat } });
    }
    [hj - 1, hj].forEach(function (jj) {
      L.termine(D, jj).forEach(function (t) {
        if (t.art !== 'est' || t.datum <= stand || t.datum > heute) return;
        ev.push({ datum: t.datum, schuld: { titel: t.titel, betrag: L.r2(t.betrag), datum: t.datum, art: 'est', key: t.key } });
      });
    });
    D.bank.forEach(function (k) { if (k.datum && k.datum > stand && /finanzamt/i.test(k.name || '')) ev.push({ datum: k.datum, zahlung: -L.n(k.betrag) }); });
    ev.sort(function (a, b) { return a.datum.localeCompare(b.datum); });
    var rest = start;
    ev.forEach(function (e) {
      if (e.schuld) { e.schuld.genutzt = e.schuld.betrag > 0 ? L.r2(Math.min(Math.max(rest, 0), e.schuld.betrag)) : 0; rest -= e.schuld.betrag; out.verrechnet.push(e.schuld); }
      else { rest += e.zahlung; out.zahlungen = L.r2(out.zahlungen + e.zahlung); }
    });
    out.frei = Math.max(0, L.r2(rest));
    return out;
  };
  /* Kontostand heute: letzter Kontoauszug oder der zuletzt eingetragene Stand (was neuer ist),
     dazu bekannte Bewegungen seither: Zahlungseingänge (als eingegangen markiert), Überweisungen („Habe überwiesen“),
     Finanzamt (bezahlt, abzüglich verrechnetem Guthaben), erledigte Termine, Karten- und Lastschrift-Belege. Diese sind geschätzt. */
  L.kontostandHeute = function (D) {
    var heute = L.heute(), k = L.kontostand(D), hand = D.einst.kontostand_aktuell || null;
    var s = hand && hand.datum && hand.datum > k.stand && hand.datum <= heute ? { betrag: L.n(hand.betrag), datum: hand.datum, quelle: 'hand' } : { betrag: k.betrag, datum: k.stand, quelle: 'auszug' };
    var ab = s.datum, bw = [], add = function (datum, text, betrag) { if (betrag && datum > ab && datum <= heute) bw.push({ datum: datum, text: text, betrag: L.r2(betrag) }); };
    D.ausgang.forEach(function (a) { if (a.bezahlt_am && !a.storniert && !a.entwurf) add(a.bezahlt_am, 'Zahlungseingang ' + a.nr + ' ' + (a.kunde || ''), L.n(a.bezahlt_betrag || a.brutto)); });
    var gf = L.guthabenFrei(D), genutzt = function (art, j, m, key) { var v = gf.verrechnet.find(function (x) { return x.art === art && (art === 'uva' ? x.jahr === j && x.monat === m : x.key === key); }); return v ? v.genutzt || 0 : 0; };
    (D.monate || []).forEach(function (mo) { if (mo.uva_bezahlt_am && mo.uva_bezahlt) add(mo.uva_bezahlt_am, 'UVA ' + L.MONATE[mo.monat] + ' ' + mo.jahr + ' ans Finanzamt', -(L.n(mo.uva_bezahlt) - genutzt('uva', mo.jahr, mo.monat))); });
    var te = D.einst.termine_erledigt || {};
    Object.keys(te).forEach(function (key) { var t = te[key]; if (t && t.am && t.betrag) add(t.am, (key.split('|')[0] === 'est' ? 'Einkommensteuer-Vorauszahlung' : key.split('|')[0] === 'svs' ? 'SVS-Beiträge' : key), -(L.n(t.betrag) - (key.split('|')[0] === 'est' ? genutzt('est', 0, 0, key) : 0))); });
    L.zuZahlen(D).forEach(function (x) {
      if (x.ueberwiesen) add(x.ueberwiesen, 'Überweisung ' + x.lieferant, -x.brutto);
      else if (x.weg !== 'ueberweisung' && x.datum) add(x.datum, (x.weg === 'karte' ? 'Karte ' : 'Lastschrift ') + x.lieferant, -x.brutto);
    });
    bw.sort(function (a, b) { return a.datum.localeCompare(b.datum); });
    var summe = L.r2(bw.reduce(function (n, x) { return n + x.betrag; }, 0));
    return { betrag: L.r2(s.betrag + summe), basis: s, bewegungen: bw, summe: summe, geschaetzt: bw.length > 0, auszug: k };
  };

  /* ---------- Jahresvorschau Einkommensteuer ---------- */
  L.TARIF = {
    2026: [[13539, 0], [21992, 0.2], [36458, 0.3], [70365, 0.4], [104859, 0.48], [1000000, 0.5], [Infinity, 0.55]]
  };
  L.tarif = function (jahr) { return L.TARIF[jahr] || L.TARIF[Math.max.apply(null, Object.keys(L.TARIF).map(Number))]; };
  L.est = function (einkommen, jahr) {
    var t = L.tarif(jahr), unten = 0, st = 0;
    for (var i = 0; i < t.length; i++) { var oben = t[i][0]; if (einkommen > unten) st += (Math.min(einkommen, oben) - unten) * t[i][1]; unten = oben; }
    return L.r2(Math.max(0, st));
  };
  /* PKW-Kosten für den Privatanteil, wie CNC ihn rechnet (2024: 20 % von PKW-Aufwand und Leasing):
     Betriebskosten, Parken, Fahrzeugmiete 7250–7259, PKW-Leasing 7260, Kfz-Steuer 7290, Treibstoff 5703 und die PKW-Versicherung */
  L.pkwKosten = function (b) {
    var k = Number(b.konto);
    return (k >= 7250 && k <= 7260) || k === 7290 || k === 5703 || (k === 7700 && /\b(pkw|kfz|auto)/i.test(String(b.text || '') + ' ' + String(b.lieferant || '')));
  };
  /* Abschreibung des gekauften Autos: höchstens 40.000 € (Angemessenheitsgrenze), mindestens 8 Jahre,
     im Kaufjahr halbe Jahres-AfA, wenn ab Juli gekauft */
  L.pkwAfa = function (st, jahr) {
    /* Betrag laut CNC (Anlagenverzeichnis) geht vor der eigenen Rechnung */
    if (st && L.n(st.pkw_afa_jahr) > 0) return L.r2(L.n(st.pkw_afa_jahr));
    var preis = L.n(st && st.pkw_kaufpreis), datum = st && st.pkw_kaufdatum;
    if (!(preis > 0) || !/^\d{4}-\d{2}/.test(datum || '')) return 0;
    var basis = Math.min(preis, 40000), nd = Math.max(1, L.n(st.pkw_nd) || 8), jahresAfa = basis / nd;
    var kj = Number(datum.slice(0, 4)), km = Number(datum.slice(5, 7)), summe = 0;
    for (var y = kj; y <= jahr; y++) {
      var a = Math.min(jahresAfa * (y === kj && km > 6 ? 0.5 : 1), basis - summe);
      if (a <= 0) return 0;
      if (y === jahr) return L.r2(a);
      summe += a;
    }
    return 0;
  };
  L.vorschau = function (D, jahr) {
    var erl = 0, aus = 0, svs = 0, anl = 0, letzt = 0, pkw = 0, bew = 0;
    /* Hochrechnung bis zum letzten Monat mit Kontoauszug: Erlöse und die meisten Ausgaben kommen erst mit dem Auszug.
       Fotos aus dem laufenden Monat würden sonst die Hochrechnung verkürzen. */
    D.bank.forEach(function (b) { if (b.jahr === jahr) letzt = Math.max(letzt, b.monat); });
    if (!letzt) D.belege.forEach(function (b) { if (b.jahr === jahr) letzt = Math.max(letzt, b.monat); });
    if (jahr < Number(L.heute().slice(0, 4))) letzt = 12;
    letzt = Math.max(1, Math.min(12, letzt));
    D.ausgang.forEach(function (a) { if (L.ausgestellt(a) && a.bezahlt_am && a.bezahlt_am.slice(0, 4) === String(jahr) && Number(a.bezahlt_am.slice(5, 7)) <= letzt) erl += L.n(a.netto) * L.rgAnteil(a); });
    D.belege.forEach(function (b) {
      if (b.jahr !== jahr || b.monat > letzt || !L.zaehlt(b)) return;
      var k = Number(b.konto), netto = L.n(b.netto);
      if (k === 3600) svs += netto;
      else if (k > 0 && k < 1000) { if (netto <= 1000) aus += netto; else anl += netto / 5 * (b.monat > 6 ? 0.5 : 1); }
      /* Bewirtung ist steuerlich höchstens zur Hälfte absetzbar (§ 20 Abs 1 Z 3 EStG); in der Monatsliste steht sie voll, gekürzt wird hier */
      else if (k === 7652 || k === 7655) { aus += netto / 2; bew += netto / 2; }
      else if (k >= 4000 && k < 9000) aus += netto;
      if (L.pkwKosten(b)) pkw += netto;
    });
    var f = 12 / letzt, st = D.einst.steuer || {}, pp = Math.max(0, Math.min(100, L.n(st.pkw_privat)));
    /* SVS wird vierteljährlich vorgeschrieben: nicht hochrechnen, sondern alles schon Bezahlte des Jahres
       plus die Quartale, die nach dem letzten Kontoauszug noch fällig werden (Betrag laut Vorschreibung, sonst die letzte Zahlung) */
    var svsAlle = 0, svsLetzte = { d: '', b: 0 }, svsBelege = [];
    D.belege.forEach(function (b) {
      if (b.jahr !== jahr || !L.zaehlt(b) || Number(b.konto) !== 3600) return;
      svsAlle += L.n(b.netto); svsBelege.push(b);
      if (L.n(b.netto) > 0 && String(b.datum || '') >= svsLetzte.d) svsLetzte = { d: String(b.datum || ''), b: L.n(b.netto) };
    });
    var svsOffen = 0, grenze = L.monatsEnde(jahr, letzt);
    if (letzt < 12 && D.monate) L.termine(D, jahr).forEach(function (t) {
      if (t.art !== 'svs' || t.erledigt || t.datum <= grenze) return;
      var schon = svsBelege.some(function (b) { return b.datum && Math.abs(L.tageBis(String(b.datum).slice(0, 10), t.datum)) <= 20; });
      if (!schon) svsOffen += L.n(t.betrag) || svsLetzte.b;
    });
    var svsJahr = L.r2(svsAlle + svsOffen);
    var autoAfa = L.pkwAfa(st, jahr);
    /* Reisekosten laut eigener Reisegebühren-Liste (Tages- und Nächtigungsgeld): bis zum letzten Auszugsmonat;
       aufs Jahr hochgerechnet, mindestens aber alles, was schon in der Liste steht */
    var rk = L.reisen(D, jahr), rkBisher = 0;
    rk.liste.forEach(function (r) { if (r.monat <= letzt) rkBisher += L.reiseBetrag(r); });
    var rkJahr = Math.max(rkBisher * f, rk.summe);
    function rechne(e, a, s, an, kfz, afaAuto, reise) {
      var pkwPrivat = L.r2((kfz + afaAuto) * pp / 100);
      var gewinn = L.r2(e - a - s - an - afaAuto - reise + pkwPrivat), gfb = gewinn > 0 ? L.r2(Math.min(gewinn, 33000) * 0.15) : 0;
      var weitere = L.n(st.weitere_einkuenfte), eink = Math.max(0, L.r2(gewinn - gfb + weitere));
      var est = L.est(eink, jahr), vz = L.n(st.est_vz_jahr);
      return { erloese: L.r2(e), ausgaben: L.r2(a), svs: L.r2(s), afa: L.r2(an), afaAuto: L.r2(afaAuto), reisekosten: L.r2(reise), pkw: L.r2(kfz + afaAuto), pkwProzent: pp, pkwPrivat: pkwPrivat, gewinn: gewinn, gfb: gfb, weitere: weitere, einkommen: eink, est: est, vz: vz, differenz: L.r2(est - vz) };
    }
    /* Abschreibung anderer Anlagen aus Vorjahren (laut Anlagenverzeichnis der CNC, z. B. EDV 2025) */
    var av = Math.max(0, L.n(st.afa_vorjahre));
    return { monate: letzt, afaVorjahre: av, reiseListe: rk.anzahl > 0, bewirtungGekuerzt: L.r2(bew * f), svsOffen: L.r2(svsOffen),
      bisher: rechne(erl, aus, svs, anl + av * letzt / 12, pkw, autoAfa * letzt / 12, rkBisher), jahr: rechne(erl * f, aus * f, svsJahr, anl + av, pkw * f, autoAfa, rkJahr) };
  };

  /* ---------- Reisekosten: Jürgens eigene Excel-Liste (Reisegebühren, wie bisher für die CNC) ----------
     Die App rechnet nichts nach, sie übernimmt die Beträge der Liste. Zählen in der Jahresvorschau als Betriebsausgabe
     (keine Vorsteuer, keine Abbuchung). Die Liste selbst kommt unverändert ins Jahrespaket. */
  L.reiseBetrag = function (r) { return L.r2(L.n(r.tagesgeld) + L.n(r.naechtigung) + L.n(r.ausland)); };
  L.reisen = function (D, jahr) {
    var liste = (D.reisen || []).filter(function (r) { return !r.storniert && r.jahr === jahr; })
      .sort(function (a, b) { return String(a.datum).localeCompare(String(b.datum)) || String(a.ort).localeCompare(String(b.ort)); });
    var out = { liste: liste, anzahl: liste.length, tage: 0, tagesgeld: 0, naechtigung: 0, ausland: 0, summe: 0, monate: {} }, tage = {};
    liste.forEach(function (r) {
      tage[r.datum] = 1;
      out.tagesgeld += L.n(r.tagesgeld); out.naechtigung += L.n(r.naechtigung); out.ausland += L.n(r.ausland);
      out.monate[r.monat] = L.r2((out.monate[r.monat] || 0) + L.reiseBetrag(r));
    });
    out.tage = Object.keys(tage).length;
    out.tagesgeld = L.r2(out.tagesgeld); out.naechtigung = L.r2(out.naechtigung); out.ausland = L.r2(out.ausland);
    out.summe = L.r2(out.tagesgeld + out.naechtigung + out.ausland);
    return out;
  };
  /* Datum aus einer Excel-Zelle: Seriennummer (Tage seit 30.12.1899) oder Text wie 02.01.2026 */
  L.excelDatum = function (v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000);
      return d.getUTCFullYear() + '-' + L.p2(d.getUTCMonth() + 1) + '-' + L.p2(d.getUTCDate());
    }
    if (typeof v === 'string') return L.isoAus(v.trim().replace(/\s+/g, '').replace(/\.$/, '').replace(/^(\d{1,2}\.\d{1,2})$/, '$1.'));
    return '';
  };
  /* Liste lesen: blaetter = [{name, rows: [[Zelle A, B, …], …]}] (APP.xlsxLesen). Sucht die Kopfzeile
     (Datum, Örtlichkeit, Zweck, Tagesgeld, Nächtigungsgeld, Ausland), liest alle Zeilen bis „Summe“ und prüft die Summe der Liste. */
  L.reiseListe = function (blaetter, jahr) {
    var SP = { datum: /^datum$/i, ort: /^(ö|oe|o)rtlichkeit|^ort\b|^reiseziel|^ziel\b/i, zweck: /^zweck|^anlass|^grund/i, tagesgeld: /^tag(es)?geld|^taggeld|^di(ä|ae)ten/i,
      naechtigung: /^n(ä|ae)chtigung|^(ü|ue)bernachtung/i, ausland: /^ausland/i, km: /kilometer|km-?geld/i };
    var txt = function (v) { return v === null || v === undefined ? '' : typeof v === 'object' ? '' : String(v).trim(); };
    var betrag = function (v) {
      if (v === null || v === undefined || v === '') return 0;
      if (typeof v === 'number') return L.r2(v);
      if (typeof v === 'object') return NaN;
      var x = L.parse(String(v).replace(/[^\d,.\-−]/g, ''));
      return isFinite(x) ? L.r2(x) : NaN;
    };
    for (var bi = 0; bi < (blaetter || []).length; bi++) {
      var bl = blaetter[bi], rows = bl.rows || [], kopf = -1, sp = {};
      for (var i = 0; i < Math.min(rows.length, 40) && kopf < 0; i++) {
        var r = rows[i] || [], m = {};
        r.forEach(function (c, ci) { var t = txt(c); Object.keys(SP).forEach(function (k) { if (m[k] === undefined && t && SP[k].test(t)) m[k] = ci; }); });
        if (m.datum !== undefined && m.tagesgeld !== undefined) { kopf = i; sp = m; }
      }
      if (kopf < 0) continue;
      var out = { blatt: bl.name, zeilen: [], fehler: [], hinweise: [], andereJahre: 0, summeListe: null, kmGeld: 0 };
      for (var z = kopf + 1; z < rows.length; z++) {
        var row = rows[z] || [], erste = row.filter(function (c) { return txt(c) !== ''; })[0];
        if (erste === undefined && !row.some(function (c) { return c && typeof c === 'object'; })) continue;
        if (/^(summe|gesamt)/i.test(txt(erste))) {
          var sl = { tagesgeld: betrag(row[sp.tagesgeld]), naechtigung: sp.naechtigung !== undefined ? betrag(row[sp.naechtigung]) : 0, ausland: sp.ausland !== undefined ? betrag(row[sp.ausland]) : 0 };
          if ([sl.tagesgeld, sl.naechtigung, sl.ausland].every(isFinite)) out.summeListe = sl;
          break;
        }
        var datum = L.excelDatum(row[sp.datum]), nr = z + 1;
        var x = { zeile: nr, datum: datum, ort: sp.ort !== undefined ? txt(row[sp.ort]) : '', zweck: sp.zweck !== undefined ? txt(row[sp.zweck]) : '',
          tagesgeld: betrag(row[sp.tagesgeld]), naechtigung: sp.naechtigung !== undefined ? betrag(row[sp.naechtigung]) : 0, ausland: sp.ausland !== undefined ? betrag(row[sp.ausland]) : 0 };
        if (sp.km !== undefined) { var kg = betrag(row[sp.km]); if (kg > 0) out.kmGeld = L.r2(out.kmGeld + kg); }
        var leer = !x.tagesgeld && !x.naechtigung && !x.ausland;
        if (!datum) { if (!leer || x.ort) out.fehler.push('Zeile ' + nr + ': Datum fehlt oder ist nicht lesbar' + (txt(row[sp.datum]) ? ' („' + txt(row[sp.datum]) + '“)' : '') + '.'); continue; }
        if (![x.tagesgeld, x.naechtigung, x.ausland].every(isFinite)) { out.fehler.push('Zeile ' + nr + ' (' + L.datum(datum) + '): Betrag nicht lesbar.'); continue; }
        if (x.tagesgeld < 0 || x.naechtigung < 0 || x.ausland < 0) { out.fehler.push('Zeile ' + nr + ' (' + L.datum(datum) + '): negativer Betrag.'); continue; }
        if (leer) continue;
        if (!x.ort) x.ort = x.zweck || 'ohne Ort';
        if (jahr && Number(datum.slice(0, 4)) !== jahr) { out.andereJahre++; continue; }
        out.zeilen.push(x);
      }
      var s = { tagesgeld: 0, naechtigung: 0, ausland: 0 };
      out.zeilen.forEach(function (x) { s.tagesgeld += x.tagesgeld; s.naechtigung += x.naechtigung; s.ausland += x.ausland; });
      out.tagesgeld = L.r2(s.tagesgeld); out.naechtigung = L.r2(s.naechtigung); out.ausland = L.r2(s.ausland);
      out.summe = L.r2(out.tagesgeld + out.naechtigung + out.ausland);
      out.tage = Object.keys(out.zeilen.reduce(function (o, x) { o[x.datum] = 1; return o; }, {})).length;
      /* Gegenprobe: Summenzeile der Liste gegen die einzelnen Zeilen (nur wenn alle Zeilen im gewählten Jahr liegen) */
      if (out.summeListe && !out.andereJahre && !out.fehler.length) {
        out.summeStimmt = ['tagesgeld', 'naechtigung', 'ausland'].every(function (k) { return Math.abs(out.summeListe[k] - out[k]) < 0.005; });
        if (!out.summeStimmt) out.hinweise.push('Die Summenzeile der Liste (' + L.eur(L.r2(out.summeListe.tagesgeld + out.summeListe.naechtigung + out.summeListe.ausland)) + ') passt nicht zu den Zeilen (' + L.eur(out.summe) + '). Bitte die Summenformel in der Liste prüfen.');
      }
      if (out.andereJahre) out.hinweise.push(out.andereJahre + (out.andereJahre === 1 ? ' Zeile ist' : ' Zeilen sind') + ' nicht aus ' + jahr + ' und ' + (out.andereJahre === 1 ? 'wird' : 'werden') + ' nicht übernommen.');
      if (out.kmGeld) out.hinweise.push('Kilometergeld (' + L.eur(out.kmGeld) + ') zählt nicht mit: Das Auto ist im Betrieb, seine Kosten sind schon als PKW-Kosten gebucht.');
      return out;
    }
    return null;
  };

  /* ---------- Unterlagen für die Steuererklärung (privat, nicht in der Buchhaltung) ---------- */
  L.zahlAT = function (x) { return Number(String(x).replace(/\./g, '').replace(',', '.')); };
  /* KESt-Kursgewinn-/-verlustaufstellung einer österreichischen Bank: Saldo, abgeführte KESt, Zeitraum */
  L.kestAufstellung = function (text) {
    var t = String(text || '').replace(/\s+/g, ' ');
    var sal = t.match(/Saldo Ertr(?:ä|ae)ge\s*\/\s*Verluste\s*(-?[\d.]+,\d{2})/i), kest = t.match(/abgef(?:ü|ue)hrte KESt\s*(-?[\d.]+,\d{2})/i);
    if (!sal || !kest) return null;
    var iso = function (d) { return d ? d.slice(6, 10) + '-' + d.slice(3, 5) + '-' + d.slice(0, 2) : null; };
    var zr = t.match(/(\d{2}\.\d{2}\.\d{4})\s*bis\s*(\d{2}\.\d{2}\.\d{4})/);
    var sa = L.zahlAT(sal[1]), k = Math.abs(L.zahlAT(kest[1])), ohne = /kein automatischer KESt-Verlustausgleich/i.test(t);
    /* Depot- und Kontonummern werden bewusst nicht übernommen */
    return { format: 'aufstellung', jahr: zr ? Number(zr[2].slice(6, 10)) : null, saldo: sa, kest: k, von: zr ? iso(zr[1]) : null, bis: zr ? iso(zr[2]) : null,
      ohneAusgleich: ohne, zuViel: ohne ? L.r2(Math.max(0, k - 0.275 * Math.max(0, sa))) : 0 };
  };
  /* Steuerreporting einer österreichischen Bank (Kennzahlen für die Beilage E 1kv), je Abschnitt
     (Einzeldepots, Gemeinschaftsdepots, Konten) die „Weiteren Angaben zu verlustausgleichsfähigen Einkünften“:
     noch nicht ausgeglichene Einkünfte, die KESt darauf, noch nicht ausgeglichene Verluste, abgeführte und erstattete KESt.
     Schätzung: Verluste, die die Bank nicht ausgleichen durfte (Gemeinschaftsdepot), mindern über die Erklärung
     die Einkünfte – bis zu 27,5 % davon kommen zurück, höchstens die KESt auf die Einkünfte. Depot- und Kontonummern bleiben draußen. */
  L.steuerreporting = function (text) {
    var t = String(text || '').replace(/\s+/g, ' ');
    var jm = t.match(/Steuerreporting f(?:ü|ue)r (?:das (?:Kalender)?jahr )?(\d{4})/i);
    if (!jm || !/Kennzahl\s*\d{3}/i.test(t)) return null;
    var N = '(-?\\d{1,3}(?:\\.\\d{3})*,\\d{2})';
    var zahl = function (s, res) { for (var i = 0; i < res.length; i++) { var m = s.match(new RegExp(res[i], 'i')); if (m) return L.zahlAT(m[1]); } return null; };
    var teile = t.split(/Steuerreporting zu Ihren /i).slice(1).map(function (s) {
      var art = /^Gemeinschaft/i.test(s) ? 'gemeinschaft' : /^Einzel\w*depot|^Einzelwertpapier/i.test(s) ? 'einzel' : /^Einzelkont|^Kont/i.test(s) ? 'konto' : 'andere';
      return {
        art: art,
        einkuenfte: zahl(s, [N + '\\s*1988 ber(?:ü|ue)cksichtigte Eink(?:ü|ue)nfte', 'Eink(?:ü|ue)nfte(?:ü|ue)berhang\\)?:?\\s*' + N]),
        kest: zahl(s, ['darauf entfallende Kapitalertrag(?:s)?teuer:?\\s*' + N]),
        verluste: zahl(s, [N + '\\s*1988 ber(?:ü|ue)cksichtigte Verluste', 'Verlust(?:e)?(?:ü|ue)berhang\\)?:?\\s*' + N]),
        kestVor: zahl(s, ['vor Verlustausgleich\\)?:?\\s*' + N]),
        kestErstattet: zahl(s, ['Verlustausgleichs? erstatteten Kapitalertrag(?:s)?teuer:?\\s*' + N])
      };
    }).filter(function (x) { return x.art !== 'konto' && (x.einkuenfte !== null || x.verluste !== null); });
    if (!teile.length) return null;
    var sum = function (k) { return L.r2(teile.reduce(function (n, x) { return n + L.n(x[k]); }, 0)); };
    var e = sum('einkuenfte'), v = sum('verluste'), k = sum('kest');
    var ohne = teile.some(function (x) { return x.art === 'gemeinschaft' && (L.n(x.einkuenfte) > 0 || L.n(x.verluste) > 0); });
    var vor = sum('kestVor');
    /* Plausibilität: die KESt auf die Einkünfte kann nicht höher sein als die insgesamt abgeführte, und ohne Einkünfte gibt es keine */
    var unsicher = (vor > 0 && k > vor + 0.01) || (k > 0 && e <= 0) || teile.some(function (x) { return x.einkuenfte === null && x.kest !== null; });
    return { format: 'steuerreporting', unsicher: unsicher || undefined, jahr: Number(jm[1]), einkuenfte: e, verluste: v, saldo: L.r2(e - v), kest: k, kestVor: vor, kestErstattet: sum('kestErstattet'),
      gemeinschaft: teile.some(function (x) { return x.art === 'gemeinschaft'; }), ohneAusgleich: ohne && v > 0 && e > 0,
      zuViel: !unsicher && v > 0 && e > 0 ? L.r2(Math.min(k, Math.min(e, v) * 0.275)) : 0,
      teile: teile.map(function (x) { return { art: x.art, einkuenfte: x.einkuenfte, verluste: x.verluste, kest: x.kest }; }) };
  };
  L.kestLesen = function (text) { return L.steuerreporting(text) || L.kestAufstellung(text); };
  /* KESt-Angaben eines Jahres (zuletzt hochgeladenes Steuerreporting/Aufstellung) */
  L.kest = function (D, jahr) {
    var l = ((D.einst || {}).unterlagen || []).filter(function (u) { return u.jahr === jahr && u.kest; });
    return l.length ? l[l.length - 1].kest : null;
  };

  /* ---------- Bankabgleich ---------- */
  /* Rundung: bis 5 Cent Unterschied gilt eine Abbuchung als passend – wie bei der Gegenprobe (bankProbe) und der Selbstprüfung.
     Genaue Treffer gehen immer vor; automatisch zugeordnet wird eine Rundung nur mit passendem Namen. */
  L.RUNDUNG = 0.05;
  L.passtBetrag = function (a, b) { return Math.abs(L.r2(L.n(a) - L.n(b))) <= L.RUNDUNG + 1e-9; };
  /* Zahl mit Punkt oder Komma als Dezimalzeichen (Kontoauszug englisch oder deutsch); dezimal: einzelnes Zeichen ist immer Dezimalzeichen (Kurs) */
  L.zahlFrei = function (s, dezimal) {
    s = String(s || '').replace(/[^\d.,]/g, '');
    var k = s.lastIndexOf(','), p = s.lastIndexOf('.');
    if (k >= 0 && p >= 0) s = k > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (k >= 0 || p >= 0) {
      var teile = s.split(k >= 0 ? ',' : '.');
      var tausender = !dezimal && teile.length > 1 && teile[0].length <= 3 && teile.slice(1).every(function (t) { return t.length === 3; });
      s = tausender ? teile.join('') : teile.length === 2 ? teile[0] + '.' + teile[1] : '';
    }
    var v = s === '' ? NaN : Number(s);
    return isFinite(v) ? v : NaN;
  };
  /* Fremdwährung laut Kontoauszug, z. B. „Ursprungsbetrag 200.00 USD | Wechselkurs 0.91275“ (aus dem PDF und dem CSV) */
  L.ursprung = function (bk) {
    var m = String((bk && bk.info) || '').match(/Ursprungsbetrag\s+-?\s*([\d.,]+)\s*([A-Za-z]{3})\b(?:\s*\|\s*Wechselkurs\s+([\d.,]+))?/i);
    if (!m) return null;
    var w = m[2].toUpperCase(), betrag = L.r2(L.zahlFrei(m[1])), kurs = m[3] ? L.zahlFrei(m[3], true) : NaN;
    if (w === 'EUR' || !(betrag > 0)) return null;
    return { betrag: betrag, waehrung: w, kurs: kurs > 0 ? kurs : null };
  };
  /* Beleg in Fremdwährung. offen: Beträge stehen noch in der Fremdwährung (so gelesen);
     sonst schon auf Euro laut Kontoauszug umgerechnet, die Fremdwährung steht in lesung.fremd */
  L.fremdWaehrung = function (g) {
    if (!g) return null;
    var rows = g.rows || [g], f = rows.filter(function (b) { return !b.storniert; })[0] || rows[0] || {};
    if (f.waehrung && f.waehrung !== 'EUR') {
      /* Der Lese-Dienst trägt manchmal einen geschätzten Euro-Betrag ein (z. B. 17,20 statt 20,00 USD);
         der Betrag in der Fremdwährung steht dann in ki.fremdbetrag – der zählt, nicht die Schätzung */
      var kf = L.n(f.lesung && f.lesung.ki && f.lesung.ki.fremdbetrag);
      var summe = L.r2(rows.filter(function (b) { return !b.storniert; }).reduce(function (n, b) { return n + L.n(b.brutto); }, 0));
      return kf > 0 ? { offen: true, waehrung: f.waehrung, betrag: L.r2(kf - L.barAnteil(g)), gesamt: L.r2(kf), schaetzung: Math.abs(kf - summe) >= 0.005 ? summe : null }
        : { offen: true, waehrung: f.waehrung, betrag: L.bankSoll(g), gesamt: summe, schaetzung: null };
    }
    var fw = f.lesung && f.lesung.fremd;
    return fw && fw.waehrung ? { offen: false, waehrung: fw.waehrung, betrag: L.n(fw.betrag), eur: L.n(fw.eur), kurs: fw.kurs || null, bank_datum: fw.bank_datum || null } : null;
  };
  /* Beleg in Fremdwährung auf den Euro-Betrag laut Kontoauszug umrechnen: alle Zeilen anteilig, Rest-Cent auf die größte Zeile.
     eur = Betrag vom Konto; ein bar bezahlter Teil wird mit demselben Kurs umgerechnet. Liefert [{ id, patch }]. */
  L.fremdUmrechnung = function (rows, eur, info) {
    info = info || {};
    var aktiv = rows.filter(function (b) { return !b.storniert; }), g = L.gruppen(rows)[0];
    if (!g || !aktiv.length) return [];
    var w = aktiv[0].waehrung && aktiv[0].waehrung !== 'EUR' ? aktiv[0].waehrung : info.waehrung;
    var summe = L.r2(aktiv.reduce(function (n, b) { return n + L.n(b.brutto); }, 0)), bar = L.barAnteil(g), soll = L.r2(summe - bar);
    eur = L.r2(Math.abs(L.n(eur)));
    if (!w || w === 'EUR' || !(soll > 0) || !(eur > 0)) return [];
    var f = eur / soll, barNeu = bar ? L.r2(bar * f) : 0, ziel = L.r2(eur + barNeu);
    var neu = aktiv.map(function (b) {
      var br = L.r2(L.n(b.brutto) * f), ust = (b.steuerart || 'vst') === 'vst' ? L.r2(L.n(b.ust) * f) : L.n(b.ust);
      return { b: b, brutto: br, ust: ust };
    });
    var rest = L.r2(ziel - neu.reduce(function (n, x) { return n + x.brutto; }, 0));
    if (rest) { var gross = neu.reduce(function (a, x) { return Math.abs(x.brutto) > Math.abs(a.brutto) ? x : a; }); gross.brutto = L.r2(gross.brutto + rest); }
    /* Betrag in der Fremdwährung: wie gelesen (ki.fremdbetrag), nicht eine geschätzte Euro-Zahl im Betragsfeld */
    var fw0 = L.fremdWaehrung(g), fremdGesamt = info.fremdBetrag > 0 ? L.r2(info.fremdBetrag) : fw0 && fw0.offen ? fw0.gesamt : summe;
    var fremd = { betrag: fremdGesamt, waehrung: w, eur: ziel, kurs: info.kurs || Math.round(ziel / fremdGesamt * 100000) / 100000, quelle: info.quelle || 'kontoauszug', bank_datum: info.datum || null, am: info.am || null };
    if (bar) fremd.bar = bar;
    return neu.map(function (x) {
      var patch = { brutto: x.brutto, ust: x.ust, netto: L.r2(x.brutto - x.ust), waehrung: 'EUR', lesung: Object.assign({}, x.b.lesung || {}, { fremd: fremd }) };
      if (L.n(x.b.bar_anteil) > 0) patch.bar_anteil = barNeu;
      return { id: x.b.id, patch: patch };
    });
  };
  /* Rechnung noch nicht bezahlt: Der Kontoauszug des Monats ist eingelesen, aber keine Zahlung dazu da.
     Istbesteuerung (Umsatz unter 2 Mio.): Vorsteuer erst mit der Zahlung (§ 12 Abs. 1 Z 1 UStG), Ausgabe ebenso (§ 19 EStG).
     Die Rechnung zählt deshalb erst im Monat der Zahlung, so wie bisher bei der CNC. */
  L.monatsEnde = function (j, m) { return j + '-' + L.p2(m) + '-' + L.p2(new Date(Date.UTC(j, m, 0)).getUTCDate()); };
  L.wartend = function (D) {
    var bis = L.bankBis(D), v = L.verknuepft(D), out = {};
    if (!bis) return out;
    D.belege.forEach(function (b) {
      if (out[b.gruppe] || b.storniert || b.nr || b.zahlung !== 'bank' || b.status === 'privat' || b.quelle === 'import') return;
      if (v.gruppe[b.gruppe] || bis < L.monatsEnde(b.jahr, b.monat)) return;
      out[b.gruppe] = true;
    });
    return out;
  };
  L.verknuepft = function (D) {
    var g = {}, a = {};
    D.bank.forEach(function (b) { if (b.beleg_gruppe) g[b.beleg_gruppe] = b; if (b.ausgang_id) a[b.ausgang_id] = b; });
    return { gruppe: g, ausgang: a };
  };
  L.kandidaten = function (D, bk, alle) {
    var v = L.verknuepft(D), amt = Math.abs(L.n(bk.betrag)), out = [];
    if (bk.betrag < 0) {
      /* auch Barbelege ohne Nummer: ein Foto ist zuerst „bar“, war aber oft eine Kartenzahlung */
      L.gruppen(D.belege, function (b) { return !b.storniert && (b.zahlung === 'bank' || (b.zahlung === 'bar' && !b.nr)); }).forEach(function (g) {
        if (g.status === 'privat') return;
        if (v.gruppe[g.gruppe] && v.gruppe[g.gruppe].id !== bk.id) return;
        var dm = (g.jahr * 12 + g.monat) - (bk.jahr * 12 + bk.monat);
        var tage = g.datum ? Math.abs(L.tageBis(g.datum, bk.datum)) : 0;
        var soll = L.bankSoll(g), name = L.aehnlich(bk.name + ' ' + bk.info, g.lieferant + ' ' + g.text) || L.ersterName(bk.name, g.lieferant);
        var fw = L.fremdWaehrung(g), offen = !!(fw && fw.offen), gleich, rund = false, fremd = null;
        if (offen) {
          /* Beleg noch in Fremdwährung (z. B. 200,00 USD): mit dem Ursprungsbetrag im Kontoauszug vergleichen, nicht mit dem Euro-Betrag */
          var u = L.ursprung(bk);
          gleich = !!(u && u.waehrung === fw.waehrung && Math.abs(u.betrag - fw.betrag) < 0.005);
          if (gleich) fremd = { betrag: u.betrag, waehrung: u.waehrung, kurs: u.kurs, eur: amt };
        } else {
          gleich = Math.abs(soll - amt) < 0.005;
          rund = !gleich && L.passtBetrag(soll, amt);
        }
        var score = (gleich ? 100 : rund ? 90 : !offen && Math.abs(soll - amt) < Math.max(1, amt * 0.05) ? 30 : 0) + (name ? 40 : 0) - Math.abs(dm) * 10 - Math.min(tage, 30);
        /* weniger abgebucht als der Beleg, gleicher Lieferant: vielleicht der Rest bar (Anzahlung) */
        var rest = !gleich && !rund && !offen && name && !L.barAnteil(g) && amt > 0 && amt < g.brutto - 0.005 ? L.r2(g.brutto - amt) : 0;
        var bar = g.zahlung === 'bar';
        var spaeter = (gleich || rund) && name && g.zahlung === 'bank' && g.datum && bk.datum >= g.datum && L.tageBis(bk.datum, g.datum) <= 75 && dm <= 0 && dm >= -3;
        if (!alle && ((!gleich && !rund) || Math.abs(dm) > 1 || tage > 12) && !spaeter) return;
        if (!alle && bar && (!name || tage > 5)) return;
        if (alle && score < 0 && !name && !gleich) return;
        out.push({ art: 'beleg', g: g, gleich: gleich, rund: rund, diff: rund ? L.r2(amt - soll) : 0, fremd: fremd, name: name, bar: bar, rest: rest, score: score - (bar ? 15 : 0) });
      });
    } else {
      D.ausgang.forEach(function (a) {
        if (!L.ausgestellt(a) || (v.ausgang[a.id] && v.ausgang[a.id].id !== bk.id)) return;
        if (a.bezahlt_am && !v.ausgang[a.id] && Math.abs(L.tageBis(a.bezahlt_am, bk.datum)) > 20) return;
        var gleich = Math.abs(L.n(a.brutto) - amt) < 0.005;
        var nr = a.nr && new RegExp('(^|[^0-9])0?' + a.laufnr + '\\s*/\\s*' + a.jahr).test(bk.info + ' ' + bk.name);
        var name = L.aehnlich(bk.name, a.kunde);
        if (!alle && !gleich && !nr) return;
        out.push({ art: 'ausgang', a: a, gleich: gleich, nr: nr, name: name, score: (gleich ? 100 : 0) + (nr ? 80 : 0) + (name ? 30 : 0) });
      });
    }
    out.sort(function (x, y) { return y.score - x.score; });
    return out;
  };
  /* gleiche Buchung früher: wie damals buchen (Konto, Text, Steuer), Monat im Text mitziehen */
  L.wieLetztesMal = function (D, bk) {
    var key = L.anbieter(bk.name), best = null;
    D.bank.forEach(function (b) {
      if (b.id === bk.id || !b.beleg_gruppe || L.anbieter(b.name) !== key || (b.betrag < 0) !== (bk.betrag < 0)) return;
      if (!best || b.datum > best.datum) best = b;
    });
    if (!best) return null;
    var rows = D.belege.filter(function (x) { return x.gruppe === best.beleg_gruppe && !x.storniert; });
    if (rows.length !== 1) return null;
    var r = rows[0], diff = (bk.jahr * 12 + bk.monat) - (best.jahr * 12 + best.monat), amt = Math.abs(L.n(bk.betrag));
    var text = String(r.text || '').replace(/\b(\d{1,2})\/(\d{4})\b/g, function (all, mm, yy) { var x = L.monatPlus(+yy, +mm, diff); return x.monat + '/' + x.jahr; });
    var ust = r.steuerart === 'vst' && L.n(r.brutto) ? L.r2(amt - amt / (1 + (L.n(r.steuersatz) || 20) / 100)) : 0;
    return { lieferant: r.lieferant, text: text, konto: r.konto, steuerart: r.steuerart, steuersatz: r.steuerart === 'vst' ? (L.n(r.steuersatz) || 20) : null, brutto: amt, ust: ust, netto: L.r2(amt - ust), vorbild: r };
  };
  /* Regeln für Steuerzahlungen: kein eigener Beleg, der Kontoauszug ist der Beleg */
  L.steuerBuchung = function (bk) {
    var amt = Math.abs(L.n(bk.betrag)), s = bk.name + ' ' + bk.info, m;
    if (bk.betrag < 0 && /finanzamt/i.test(bk.name)) {
      if ((m = s.match(/\bU\s*(\d{1,2})\s*\/\s*(\d{2,4})/))) { var y = +m[2] < 100 ? 2000 + +m[2] : +m[2]; return { lieferant: 'Finanzamt', text: 'Umsatzsteuer ' + Number(m[1]) + '/' + y, konto: 3470, steuerart: 'keine', brutto: amt, netto: amt, ust: 0 }; }
      if (/\bE\b/.test(s)) { m = s.match(/\bE\s*([\d\-\/]+)/); return { lieferant: 'Finanzamt', text: 'Einkommensteuer-Vorauszahlung' + (m ? ' ' + m[1] : ''), konto: 9410, steuerart: 'keine', brutto: amt, netto: amt, ust: 0 }; }
    }
    if (bk.betrag < 0 && /sozialversicherung/i.test(bk.name)) return { lieferant: 'SVS', text: 'SVS Beiträge ' + bk.monat + '/' + bk.jahr, konto: 3600, steuerart: 'keine', brutto: amt, netto: amt, ust: 0 };
    return null;
  };
  L.regelArt = function (bk) {
    if (/^n26$/i.test(String(bk.name).trim()) && /cashback|prämie/i.test(bk.info)) return 'cashback';
    if (bk.betrag < 0 && /schandl/i.test(bk.name) && /entnahme/i.test(bk.info)) return 'entnahme';
    if (bk.betrag > 0 && /schandl/i.test(bk.name) && /einlage/i.test(bk.info)) return 'einlage';
    return null;
  };
  /* ---------- Fehlüberweisungen: Abbuchung und Rückzahlung heben sich auf, kein Beleg, keine Steuer ---------- */
  L.FEHL_TAGE = 120;
  /* passende Gegenbuchung: gleicher Betrag mit umgekehrtem Vorzeichen, Rückzahlung höchstens 120 Tage nach der Abbuchung, noch nicht verbunden */
  L.fehlGegen = function (D, b, arten) {
    arten = arten || ['offen', 'unklar', 'fehl'];
    var amt = L.r2(L.n(b.betrag));
    return D.bank.filter(function (x) {
      if (x.id === b.id || x.paar_id || arten.indexOf(x.art) < 0) return false;
      if (Math.abs(L.r2(L.n(x.betrag)) + amt) > 0.005) return false;
      var ab = amt < 0 ? b : x, zu = amt < 0 ? x : b, t = L.tageBis(zu.datum, ab.datum);
      return t >= 0 && t <= L.FEHL_TAGE;
    }).sort(function (p, q) { return Math.abs(L.tageBis(p.datum, b.datum)) - Math.abs(L.tageBis(q.datum, b.datum)); });
  };
  L.fehlPaar = function (D, b) { return (b && b.paar_id && D.bank.find(function (x) { return x.id === b.paar_id; })) || null; };
  L.fehlText = function (D, b) {
    var p = L.fehlPaar(D, b);
    if (L.n(b.betrag) < 0) return (b.notiz || 'Fehlüberweisung ' + b.name) + (p ? ', zurück am ' + L.datum(p.datum) : ', Rückzahlung offen');
    return b.notiz || ('Rückzahlung Fehlüberweisung' + (p ? ' vom ' + L.datum(p.datum) : ''));
  };
  /* stornierte Rechnung an jemand anderen mit genau diesem Betrag: die Zahlung war vermutlich eine Fehlüberweisung */
  L.fehlVerdacht = function (D, b) {
    if (!b || L.n(b.betrag) >= 0) return null;
    var amt = Math.abs(L.r2(L.n(b.betrag)));
    return L.gruppen(D.belege, function (x) { return x.storniert; }).filter(function (g) {
      var k = (g.rows[0].lesung || {}).ki || {};
      var fremd = k.an_s1 === false || /nicht zu S1|jemand anderen|falsch hineingezogen/i.test(g.rows[0].notiz || '');
      /* stornierte Gruppen zählen in g.brutto nicht mit: Betrag aus den Zeilen (ohne beim Neu-Lesen ersetzte) */
      var br = L.r2(g.rows.reduce(function (n, x) { return n + (/beim Neu-Lesen ersetzt/.test(x.notiz || '') ? 0 : L.n(x.brutto)); }, 0));
      return fremd && Math.abs(br - amt) < 0.005 && g.datum && Math.abs(L.tageBis(b.datum, g.datum)) <= 45;
    }).map(function (g) {
      var k = (g.rows[0].lesung || {}).ki || {};
      return { g: g, an: k.empfaenger || null, text: 'Fehlüberweisung: Rechnung ' + (g.lieferant || '') + (g.rechnungsnr ? ' ' + g.rechnungsnr : '') + (k.empfaenger ? ' an ' + k.empfaenger : '') };
    })[0] || null;
  };
  /* Vorschläge für alle offenen Buchungen; nur eindeutige werden automatisch übernommen */
  L.autoAbgleich = function (D, jahr, monat) {
    var out = [], belegt = {}, rg = {}, gepaart = {}, rundSpaeter = [];
    D.bank.forEach(function (bk) {
      if (bk.art !== 'offen' || (jahr && bk.jahr !== jahr) || (monat && bk.monat !== monat)) return;
      var r = L.regelArt(bk);
      if (r) { out.push({ bank: bk, patch: { art: r, notiz: r === 'entnahme' ? 'Entnahme Jürgen Schandl' : r === 'einlage' ? 'Einlage Jürgen Schandl' : null } }); return; }
      /* Rückzahlung einer als Fehlüberweisung markierten Abbuchung: beide verbinden */
      if (L.n(bk.betrag) > 0) {
        var fg = L.fehlGegen(D, bk, ['fehl']).filter(function (x) { return !gepaart[x.id]; })[0];
        if (fg) {
          gepaart[fg.id] = 1;
          out.push({ bank: bk, patch: { art: 'fehl', paar_id: fg.id, notiz: 'Rückzahlung Fehlüberweisung vom ' + L.datum(fg.datum) + ' (' + fg.name + ')' } });
          out.push({ bank: fg, patch: { paar_id: bk.id } });
          return;
        }
      }
      /* passt zu einer stornierten Rechnung an jemand anderen: nicht automatisch zuordnen, Jürgen entscheidet (Fehlüberweisung) */
      if (L.n(bk.betrag) < 0 && L.fehlVerdacht(D, bk)) return;
      var c = L.kandidaten(D, bk, false).filter(function (k) { return k.art === 'beleg' ? !belegt[k.g.gruppe] : !rg[k.a.id]; });
      if (bk.betrag > 0) {
        var gut = c.filter(function (k) { return k.gleich && (k.nr || k.name); });
        if (gut.length !== 1 && c.length === 1 && (c[0].gleich || c[0].nr)) gut = c;
        if (gut.length >= 1 && (gut.length === 1 || gut[0].score > gut[1].score)) {
          var a = gut[0].a; rg[a.id] = 1;
          out.push({ bank: bk, patch: { art: 'ausgang', ausgang_id: a.id, notiz: 'Eingang Rg ' + a.nr + ' ' + a.kunde }, ausgang: { id: a.id, bezahlt_am: bk.datum, bezahlt_betrag: L.n(bk.betrag) } });
        }
        return;
      }
      var top = c.filter(function (k) { return k.gleich; });
      if (top.length > 1) { var mitName = top.filter(function (k) { return k.name; }); if (mitName.length) top = mitName; }
      if (top.length === 1 || (top.length > 1 && top[0].score - top[1].score >= 10)) {
        out.push(zuordnung(bk, top[0]));
        return;
      }
      /* nur Rundung (bis 5 Cent): erst entscheiden, wenn alle genauen Treffer vergeben sind */
      if (!top.length && c.some(function (k) { return k.rund; })) { rundSpaeter.push(bk); return; }
      if (!top.length) { var s = L.steuerBuchung(bk); if (s) out.push({ bank: bk, neuerBeleg: s }); }
    });
    function zuordnung(bk, k) {
      var g = k.g; belegt[g.gruppe] = 1;
      return { bank: bk, patch: { art: 'beleg', beleg_gruppe: g.gruppe }, monatNeu: !g.nr && (g.jahr !== bk.jahr || g.monat !== bk.monat) ? { gruppe: g.gruppe, jahr: bk.jahr, monat: bk.monat } : null, karte: g.zahlung === 'bar' ? g.gruppe : null,
        rund: k.rund ? k.diff : 0, fremd: k.fremd ? Object.assign({ gruppe: g.gruppe, datum: bk.datum }, k.fremd) : null };
    }
    /* zweiter Durchgang: mehrere Abbuchungen zu einem Beleg (z. B. Uber-Fahrten einer Reise) */
    var erledigt = {}; out.forEach(function (x) { erledigt[x.bank.id] = 1; });
    var v = L.verknuepft(D);
    L.gruppen(D.belege, function (b) { return !b.storniert && b.zahlung === 'bank'; }).forEach(function (g) {
      if (g.status === 'privat' || v.gruppe[g.gruppe] || belegt[g.gruppe] || g.brutto <= 0) return;
      var teile = D.bank.filter(function (bk) {
        if (bk.art !== 'offen' || erledigt[bk.id] || bk.betrag >= 0 || (jahr && bk.jahr !== jahr) || (monat && bk.monat !== monat)) return false;
        if (Math.abs((g.jahr * 12 + g.monat) - (bk.jahr * 12 + bk.monat)) > 1) return false;
        if (g.datum && (L.tageBis(bk.datum, g.datum) > 3 || L.tageBis(g.datum, bk.datum) > 14)) return false;
        return L.aehnlich(bk.name, g.lieferant + ' ' + g.text);
      });
      if (teile.length < 2) return;
      var summe = L.r2(teile.reduce(function (n, bk) { return n - L.n(bk.betrag); }, 0));
      if (Math.abs(summe - L.bankSoll(g)) > 0.005) return;
      belegt[g.gruppe] = 1;
      teile.forEach(function (bk) { erledigt[bk.id] = 1; out.push({ bank: bk, patch: { art: 'beleg', beleg_gruppe: g.gruppe }, monatNeu: !g.nr && (g.jahr !== bk.jahr || g.monat !== bk.monat) ? { gruppe: g.gruppe, jahr: bk.jahr, monat: bk.monat } : null }); });
    });
    /* dritter Durchgang: Rundung bis 5 Cent – nur mit passendem Namen und nur, wenn der Treffer eindeutig ist
       (sonst landen z. B. zwei Amazon-Käufe über 24,90 und 24,94 € beim falschen Beleg) */
    rundSpaeter.forEach(function (bk) {
      if (erledigt[bk.id]) return;
      var r = L.kandidaten(D, bk, false).filter(function (k) { return k.art === 'beleg' && k.rund && k.name && !belegt[k.g.gruppe]; });
      if (r.length === 1 || (r.length > 1 && r[0].score - r[1].score >= 10)) { erledigt[bk.id] = 1; out.push(zuordnung(bk, r[0])); return; }
      var s = L.steuerBuchung(bk); if (s) out.push({ bank: bk, neuerBeleg: s });
    });
    return out;
  };

  /* ---------- Abos und Fixkosten ---------- */
  L.abos = function (D) {
    var per = {};
    D.bank.forEach(function (b) {
      if (b.betrag >= 0 || b.art === 'entnahme' || b.art === 'privat' || b.art === 'fehl' || /finanzamt|sozialversicherung/i.test(b.name)) return;
      var k = L.anbieter(b.name); if (!k) return;
      (per[k] = per[k] || { key: k, name: b.name, rows: [] }).rows.push(b);
    });
    var heute = L.heute(), hj = +heute.slice(0, 4), hm = +heute.slice(5, 7), out = [];
    Object.keys(per).forEach(function (k) {
      var x = per[k], monate = {};
      x.rows.sort(function (a, b) { return a.datum.localeCompare(b.datum); });
      x.rows.forEach(function (b) { var key = b.jahr * 12 + b.monat - 1; (monate[key] = monate[key] || []).push(b); });
      var keys = Object.keys(monate).map(Number).sort(function (a, b) { return a - b; });
      if (keys.length < 3) return;
      var spanne = keys[keys.length - 1] - keys[0] + 1;
      if (keys.length / spanne < 0.6) return;
      var betraege = x.rows.map(function (b) { return -L.n(b.betrag); });
      var ueblich = betraege.slice().sort(function (a, b) { return a - b; })[Math.floor(betraege.length / 2)];
      var regelmaessig = betraege.filter(function (v) { return Math.abs(v - ueblich) <= Math.max(1, ueblich * 0.03); }).length / betraege.length;
      if (regelmaessig < 0.5) return;
      var hinweise = [];
      keys.forEach(function (key) {
        var list = monate[key], j = Math.floor(key / 12), m = key % 12 + 1;
        if (list.length > 1 && list.filter(function (b) { return Math.abs(-L.n(b.betrag) - ueblich) <= Math.max(1, ueblich * 0.03); }).length > 1) hinweise.push({ art: 'doppelt', text: L.MONATE[m] + ': zweimal abgebucht', jahr: j, monat: m });
        list.forEach(function (b) { var v = -L.n(b.betrag); if (Math.abs(v - ueblich) > Math.max(1, ueblich * 0.03)) hinweise.push({ art: 'preis', text: L.MONATE[m] + ': ' + L.eur(v) + ' statt ' + L.eur(ueblich), jahr: j, monat: m, bank: b }); });
      });
      for (var key = keys[0]; key <= keys[keys.length - 1]; key++) if (!monate[key]) hinweise.push({ art: 'fehlt', text: L.MONATE[key % 12 + 1] + ': keine Abbuchung', jahr: Math.floor(key / 12), monat: key % 12 + 1 });
      var letzt = keys[keys.length - 1], jetzt = hj * 12 + hm - 1;
      var beendet = jetzt - letzt >= 2;
      out.push({ key: k, name: x.rows[x.rows.length - 1].name, ueblich: L.r2(ueblich), anzahl: x.rows.length, monate: keys.length, letzte: x.rows[x.rows.length - 1], beendet: beendet, hinweise: hinweise, rows: x.rows });
    });
    out.sort(function (a, b) { return (a.beendet - b.beendet) || (b.ueblich - a.ueblich); });
    return out;
  };

  /* ---------- Eingangsrechnungen: noch zu bezahlen, Rechnung erwartet ---------- */
  /* Lieferant über das erste Wort erkennen (EasyPark / EasyPark Austria GmbH) */
  L.lieferantKey = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').trim().split(' ')[0] || ''; };
  /* Wie zahlt S1 einen Lieferanten? Aus dem Kontoauszug: N26 schreibt „Lastschriften“ (Lieferant zieht selbst ein),
     „Business Mastercard …“ (Karte) oder „Belastungen“ (Überweisung). Von Hand festgelegt in einst.zahlwege. */
  L.zahlwege = function (D) {
    var v = {}, z = {}, out = {}, seen = {};
    D.bank.forEach(function (k) { if (k.beleg_gruppe && L.n(k.betrag) < 0) v[k.beleg_gruppe] = k; });
    D.belege.forEach(function (b) {
      var k = v[b.gruppe]; if (!k || seen[b.gruppe] || b.storniert) return; seen[b.gruppe] = 1;
      var typ = String(k.info || '').split(' · ')[0], w = /^lastschrift/i.test(typ) ? 'lastschrift' : /mastercard|maestro|visa|karte/i.test(typ) ? 'karte' : /^belastung/i.test(typ) ? 'ueberweisung' : null;
      if (!w) return;
      var key = L.lieferantKey(b.lieferant), x = z[key] = z[key] || {}; x[w] = (x[w] || 0) + 1;
    });
    Object.keys(z).forEach(function (key) { var x = z[key]; out[key] = Object.keys(x).sort(function (a, b) { return x[b] - x[a]; })[0]; });
    var hand = (D.einst && D.einst.zahlwege) || {};
    Object.keys(hand).forEach(function (key) { if (hand[key]) out[key] = hand[key]; });
    return out;
  };
  /* Alle Eingangsrechnungen, die laut Kontoauszug noch nicht bezahlt sind.
     weg: ueberweisung (Jürgen muss zahlen), lastschrift oder karte (wird abgebucht, keine Erinnerung).
     faellig: von Hand > laut Rechnung (gelesen) > Rechnungsdatum + 14 Tage. */
  L.zuZahlen = function (D) {
    var v = L.verknuepft(D), wege = L.zahlwege(D), hand = (D.einst && D.einst.zahlwege) || {}, bis = L.bankBis(D), out = [];
    L.gruppen(D.belege, function (b) { return L.zaehlt(b) && b.zahlung === 'bank' && !b.nr && b.quelle !== 'import'; }).forEach(function (g) {
      if (v.gruppe[g.gruppe] || g.status === 'privat') return;
      var f = g.rows[0], ki = (f.lesung && f.lesung.ki) || {}, za = ki.zahlungsart, key = L.lieferantKey(g.lieferant);
      var weg = hand[key] || (za === 'karte' || (!za && f.quelle === 'scan') ? 'karte' : (ki.lastschrift === true || ki.lastschrift === 'true') ? 'lastschrift' : wege[key] || 'ueberweisung');
      var vonHand = g.rows.map(function (r) { return r.faellig_am; }).filter(Boolean)[0];
      var gelesen = /^\d{4}-\d{2}-\d{2}$/.test(ki.faellig_am || '') && (!g.datum || (ki.faellig_am >= g.datum && ki.faellig_am <= L.plusTage(g.datum, 120))) ? ki.faellig_am : null;
      var faellig = vonHand || gelesen || (g.datum ? L.plusTage(g.datum, 14) : null);
      var ueb = g.rows.map(function (r) { return r.ueberwiesen_am; }).filter(Boolean)[0] || null;
      out.push({ g: g, gruppe: g.gruppe, lieferant: g.lieferant, brutto: L.r2(g.brutto - L.n(g.bar_anteil)), datum: g.datum, weg: weg, key: key,
        faellig: faellig, faelligQuelle: vonHand ? 'hand' : gelesen ? 'rechnung' : 'standard', tage: faellig ? L.tageBis(faellig) : null,
        ueberwiesen: ueb, zahlen: weg === 'ueberweisung' && !ueb,
        /* überfällig erst, wenn der Kontoauszug den Fälligkeitstag abdeckt; vorher kann schon bezahlt sein */
        ueberfaellig: weg === 'ueberweisung' && !ueb && !!faellig && !!bis && faellig <= bis && L.tageBis(faellig) < 0,
        nichtGefunden: !!ueb && !!bis && L.plusTage(ueb, 5) <= bis });
    });
    out.sort(function (a, b) { return String(a.faellig || '9').localeCompare(String(b.faellig || '9')); });
    return out;
  };
  /* Regelmäßige Lieferanten, deren Rechnung für einen Monat (oder ein Jahr) noch fehlt.
     Monatlich: in den 3 Monaten davor je genau eine Rechnung (Buchungsmonat), bezahlt per Überweisung oder Lastschrift
     (Kartenzahlungen tauchen ohnehin als Abbuchung ohne Beleg auf). Gemeldet ab dem 10. des Folgemonats.
     Jährlich: Jahresrechnung (Miete, Versicherung, Jahresabo …) vor einem Jahr, seither keine; gemeldet ab dem 10. des Folgemonats. */
  L.JAEHRLICH = /jahres|jährlich|jaehrlich|miete|versicherung|mitglied|lizenz|wartungsvertrag/i;
  L.erwartet = function (D) {
    var heute = L.heute(), hj = +heute.slice(0, 4), hm = +heute.slice(5, 7), hd = +heute.slice(8, 10), wege = L.zahlwege(D), per = {}, out = [];
    var quittiert = function (k) { return !!(D.hinweise && D.hinweise[k]); };
    L.gruppen(D.belege, function (b) { return !b.storniert && b.status !== 'privat' && !L.doppelVerdacht(b) && !L.fremdVerdacht(b) && b.lieferant; }).forEach(function (g) {
      var key = L.lieferantKey(g.lieferant); if (!key) return;
      var x = per[key] = per[key] || { key: key, name: g.lieferant, monate: {}, gruppen: [] };
      var mk = g.jahr * 12 + g.monat - 1; (x.monate[mk] = x.monate[mk] || []).push(g); x.gruppen.push(g); x.name = g.lieferant;
    });
    var jetzt = hj * 12 + hm - 1;
    Object.keys(per).forEach(function (key) {
      var x = per[key], weg = wege[key];
      var rechnung = x.gruppen.filter(function (g) { return g.zahlung === 'bank' && g.quelle !== 'scan'; }).length;
      if (weg !== 'karte' && rechnung) [1, 2].forEach(function (zurueck) {
        if (zurueck === 1 && hd < 10) return;
        var m = jetzt - zurueck;
        if (x.monate[m]) return;
        for (var i = 1; i <= 3; i++) { var l = x.monate[m - i]; if (!l || l.length !== 1 || l[0].zahlung !== 'bank' || l[0].quelle === 'scan') return; }
        var j = Math.floor(m / 12), mo = m % 12 + 1, k = 'erwartet:' + key + ':' + j + '-' + mo;
        if (quittiert(k)) return;
        var letzt = x.monate[m - 1][0];
        out.push({ art: 'monat', key: key, ok: k, lieferant: x.name, jahr: j, monat: mo, betrag: letzt.brutto, weg: weg || null, titel: 'Rechnung ' + x.name + ' ' + L.MONATE[mo] + ' fehlt', text: 'Kommt sonst jeden Monat (zuletzt ' + L.eur(letzt.brutto) + '). Schon da? Hochladen. Diesmal keine? OK tippen.' });
      });
      x.gruppen.forEach(function (g) {
        if (!g.datum || !L.JAEHRLICH.test((g.text || '') + ' ' + (g.lieferant || '')) || g.zahlung !== 'bank') return;
        var gm = +g.datum.slice(0, 4) * 12 + +g.datum.slice(5, 7) - 1, m = gm + 12;
        if (jetzt < m + 1 || (jetzt === m + 1 && hd < 10) || jetzt > m + 4) return;
        if (x.gruppen.some(function (o) { return o.datum && o.datum > L.plusTage(g.datum, 180); })) return;
        var j = Math.floor(m / 12), mo = m % 12 + 1, k = 'erwartet:' + key + ':' + j;
        if (quittiert(k) || out.some(function (o) { return o.ok === k; })) return;
        out.push({ art: 'jahr', key: key, ok: k, lieferant: x.name, jahr: j, monat: mo, betrag: g.brutto, weg: weg || null, titel: 'Jahresrechnung ' + x.name + ' ' + j + ' fehlt', text: 'Letztes Jahr kam sie am ' + L.datum(g.datum) + ' (' + L.eur(g.brutto) + ', ' + (g.text || '') + '). Schon da? Hochladen. Kommt keine mehr? OK tippen.' });
      });
    });
    return out;
  };

  /* ---------- Excel für CNC ---------- */
  /* Bewirtung: " · mit X (Anlass)" für Liste und Excel */
  L.bewirtungText = function (g) {
    var bw = (g.rows || []).map(function (b) { return b.bewirtung; }).filter(Boolean)[0];
    if (!bw || !(bw.mit || bw.anlass)) return '';
    return (bw.mit ? ' · mit ' + bw.mit : '') + (bw.anlass ? ' (' + bw.anlass + ')' : '');
  };
  L.monatsExcel = function (D, j, m) {
    var auszug = 'Kontoauszug N26/' + L.p2(m) + '-' + j;
    var warte = L.wartend(D);
    var gr = L.gruppen(D.belege, function (b) { return b.jahr === j && b.monat === m && L.zaehlt(b) && !warte[b.gruppe]; }).sort(L.sortBelege);
    var rows = [['Datum', 'Name', '', 'Bezeichnung', 'Konto', 'Brutto-Betrag', 'Netto-Betrag', 'Steuer', 'Art', 'Nr', 'Hinweis']];
    rows[0] = rows[0].map(function (h, i) { return i === 0 ? { v: h, s: 'datum' } : h; });
    gr.forEach(function (g) {
      /* Zeilen mit gleichem Konto zusammenfassen, Netto wie bisher als Summe */
      var proKonto = [];
      g.rows.filter(L.zaehlt).forEach(function (b) {
        var k = proKonto.find(function (x) { return x.konto === b.konto; });
        if (!k) { k = { konto: b.konto, rows: [] }; proKonto.push(k); }
        k.rows.push(b);
      });
      var barG = L.barAnteil(g);
      proKonto.forEach(function (k, ki) {
        var b0 = k.rows[0], ri = rows.length + 1;
        var brutto = L.r2(k.rows.reduce(function (n, b) { return n + L.n(b.brutto); }, 0));
        var netto = k.rows.length > 1 ? { f: '=' + k.rows.map(function (b) { return L.r2(b.netto); }).join('+'), s: 'buch' } : { v: L.r2(b0.netto), s: 'buch' };
        var hinw = [];
        if (b0.steuerart === 'rc') hinw.push('Reverse Charge ' + (b0.steuersatz || 20) + ' %');
        if (b0.steuerart === 'ig') hinw.push('ig Erwerb ' + (b0.steuersatz || 20) + ' %');
        if (b0.steuerart === 'ausland') hinw.push('ausländische Steuer, keine Vorsteuer');
        if (b0.anlage) hinw.push('Anlagegut');
        if (barG && ki === 0) hinw.push('davon ' + L.eur(barG) + ' bar angezahlt, ' + L.eur(L.bankSoll(g)) + ' vom Konto');
        if (b0.status === 'unklar') hinw.push('unklar');
        if (b0.waehrung && b0.waehrung !== 'EUR') hinw.push('Währung ' + b0.waehrung);
        var fwx = ki === 0 ? L.fremdWaehrung(g) : null;
        if (fwx && !fwx.offen) hinw.push('Rechnung ' + L.fmt(fwx.betrag) + ' ' + fwx.waehrung + ', Euro laut Kontoauszug');
        rows.push([{ v: g.datum || null, t: 'd', s: 'datum' }, g.lieferant, '', b0.text + L.bewirtungText(g), Number(b0.konto) || null, { v: brutto, s: 'buch' }, netto, { f: '=F' + ri + '-G' + ri, s: 'buch' }, g.zahlung === 'bar' ? 'Barbeleg' : auszug, { v: L.belegNr(g) || 'neu', t: 's', s: 'text' }, hinw.join(', ') || null]);
      });
    });
    var last = rows.length;
    rows.push([null, null, null, null, null, { f: '=SUM(F2:F' + last + ')', s: 'buchFett' }, { f: '=SUM(G2:G' + last + ')', s: 'buchFett' }, { f: '=SUM(H2:H' + last + ')', s: 'buchFett' }]);
    rows.push([]);
    var unten = D.bank.filter(function (b) { return b.jahr === j && b.monat === m && ['ausgang', 'entnahme', 'einlage', 'privat', 'differenz', 'offen', 'cashback', 'fehl'].indexOf(b.art) >= 0; })
      .map(function (b) {
        var t = b.art === 'fehl' ? L.fehlText(D, b) : b.notiz || (b.art === 'cashback' ? 'N26 Cashback' : b.art === 'offen' ? 'offen: ' + b.name : b.name);
        if (b.art === 'differenz' && !b.notiz) t = 'Differenz ' + b.name;
        return { datum: b.datum, betrag: Math.abs(L.n(b.betrag)), t: t };
      });
    /* privater Anteil eines vom Konto bezahlten Belegs: steht wie eine Entnahme bei den Kontobewegungen */
    L.gruppen(D.belege, function (b) { return b.jahr === j && b.monat === m && !b.storniert; }).forEach(function (g) {
      if (!g.privat || g.status === 'privat' || g.zahlung !== 'bank') return;
      var was = g.rows.filter(function (b) { return !b.storniert && b.status === 'privat'; }).map(function (b) { return b.text; }).filter(Boolean).join(', ');
      unten.push({ datum: g.datum || (j + '-' + L.p2(m) + '-01'), betrag: g.privat, t: 'Privatanteil ' + (g.lieferant || '') + (L.belegNr(g) ? ' (Beleg ' + L.belegNr(g) + ')' : '') + (was ? ': ' + was : '') });
    });
    unten.sort(function (a, b) { return String(a.datum).localeCompare(String(b.datum)); }).forEach(function (x) {
      rows.push([{ v: x.datum, t: 'd', s: 'datum' }, { v: x.betrag, s: 'buch' }, x.t, auszug]);
    });
    rows.push([]);
    var ueb = rows.length + 1;
    rows.push([null, null, null, 'Übersicht:', 'Kontonummer', null, 'Netto-Betrag']);
    var konten = [];
    gr.forEach(function (g) { g.rows.filter(L.zaehlt).forEach(function (b) { if (b.konto && konten.indexOf(Number(b.konto)) < 0) konten.push(Number(b.konto)); }); });
    konten.sort(function (a, b) { return a - b; }).forEach(function (k) {
      var r = rows.length + 1;
      rows.push([null, null, null, null, k, { f: '=SUMIF($E$2:$E$' + last + ',E' + r + ',$F$2:$F$' + last + ')', s: 'buch' }, { f: '=SUMIF($E$2:$E$' + last + ',E' + r + ',$G$2:$G$' + last + ')', s: 'buch' }]);
    });
    var end = rows.length;
    rows.push([null, null, null, null, null, { f: '=SUM(F' + (ueb + 1) + ':F' + end + ')', s: 'buchFett' }, { f: '=SUM(G' + (ueb + 1) + ':G' + end + ')', s: 'buchFett' }]);

    var ar = [[{ v: 'Datum', s: 'datum' }, 'Empfänger', 'Nummer', 'Kto', 'Netto', 'UST', 'Brutto', 'Zahlungseingang']];
    D.ausgang.filter(function (a) { return L.ausgestellt(a) && L.imMonat(a.datum, j, m); })
      .sort(function (a, b) { return (a.laufnr || 0) - (b.laufnr || 0); })
      .forEach(function (a) {
        var r = ar.length + 1;
        ar.push([{ v: a.datum, t: 'd', s: 'datum' }, a.kunde, { v: a.nr, t: 's', s: 'text' }, 4100, { v: L.r2(a.netto), s: 'buch' }, { v: L.r2(a.ust), s: 'buch' }, { f: '=E' + r + '+F' + r, s: 'buch' }, a.bezahlt_am ? { v: a.bezahlt_am, t: 'd', s: 'datum' } : null]);
      });
    var al = ar.length;
    ar.push([null, null, null, null, { f: '=SUM(E2:E' + al + ')', s: 'buchFett' }, { f: '=SUM(F2:F' + al + ')', s: 'buchFett' }, { f: '=SUM(G2:G' + al + ')', s: 'buchFett' }]);
    ar.push([]);
    ar.push([null, null, 'Übersicht:', 4100, { f: '=E' + (al + 1), s: 'buch' }]);
    var tag = L.p2(m) + '-' + j;
    return [
      { name: 'Eingangsrechnungen ' + tag, cols: [15.4, 27.3, 4, 39.4, 10, 15, 15, 13, 26, 9, 30], freeze: 'A2', rows: rows },
      { name: 'Ausgangsrechnung ' + tag, cols: [14.1, 31.1, 13.1, 8, 14, 12, 14, 17], rows: ar }
    ];
  };
  L.monatsDatei = function (j, m) { return m + '-' + String(j).slice(2) + '.xlsx'; };

  /* ---------- Vergleich mit einer Monatsliste (eigene oder von der CNC) ----------
     Beide Seiten laufen durch denselben Leser: die App über ihr eigenes „Excel für CNC“, die Liste aus der hochgeladenen Datei. */
  function zellWert(c) {
    if (c === null || c === undefined) return null;
    if (typeof c === 'object') return c.v !== undefined && c.v !== null ? c.v : (c.f !== undefined ? { f: c.f } : null);
    return c;
  }
  function formelSumme(f) {
    var x = String(f || '').replace(/^=/, '').replace(/\s/g, '');
    return /^-?[\d.]+([+-][\d.]+)*$/.test(x) ? L.r2(x.split(/(?=[+-])/).reduce(function (n, t) { return n + Number(t); }, 0)) : null;
  }
  function zahlAus(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'object') return v.f ? formelSumme(v.f) : null;
    if (typeof v === 'number') return L.r2(v);
    var x = String(v).replace(/[^\d,.\-]/g, '');
    x = /,\d{1,2}$/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x.replace(/,/g, '');
    return x && isFinite(Number(x)) ? L.r2(Number(x)) : null;
  }
  function isoAus(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    if (typeof v === 'number' && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
    var m = String(v).match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + L.p2(+m[2]) + '-' + L.p2(+m[1]) : null;
  }
  function kopfFinden(rows, muss) {
    var hi = rows.findIndex(function (r) { var t = (r || []).map(function (c) { return String(zellWert(c) || '').trim().toLowerCase(); }); return t.indexOf('datum') >= 0 && muss.every(function (re) { return t.some(function (k) { return re.test(k); }); }); });
    if (hi < 0) return null;
    var kopf = rows[hi].map(function (c) { return String(zellWert(c) || '').trim().toLowerCase(); });
    return { i: hi, col: function (re, def) { var k = kopf.findIndex(function (x) { return re.test(x); }); return k >= 0 ? k : (def === undefined ? -1 : def); } };
  }
  L.listeAusBlatt = function (rows) {
    rows = rows || [];
    var k = kopfFinden(rows, [/brutto/]);
    if (!k) return null;
    var cD = k.col(/^datum$/), cN = k.col(/^name$/), cB = k.col(/bezeichnung/), cK = k.col(/^konto$/), cBr = k.col(/brutto/), cNe = k.col(/netto/), cNr = k.col(/^nr\.?$|^beleg/, 9), out = [];
    for (var i = k.i + 1; i < rows.length; i++) {
      var r = rows[i] || [], d = isoAus(zellWert(r[cD])), br = zahlAus(zellWert(r[cBr]));
      if (!d || br === null) continue;
      var nr = zellWert(r[cNr]); nr = nr === null || typeof nr === 'object' ? '' : String(nr).trim();
      out.push({ zeile: i + 1, datum: d, name: String(zellWert(r[cN]) || '').trim(), text: cB >= 0 ? String(zellWert(r[cB]) || '').trim() : '', konto: zahlAus(zellWert(r[cK])), brutto: br, netto: zahlAus(zellWert(r[cNe])), nr: /^neu$/i.test(nr) ? '' : nr });
    }
    return out;
  };
  L.ausgangAusBlatt = function (rows) {
    rows = rows || [];
    var k = kopfFinden(rows, [/^nummer$/]);
    if (!k) return [];
    var cD = k.col(/^datum$/), cE = k.col(/empf/), cNr = k.col(/^nummer$/), cNe = k.col(/^netto$/), cU = k.col(/^ust$|^mwst$/), cBr = k.col(/^brutto$/), out = [];
    for (var i = k.i + 1; i < rows.length; i++) {
      var r = rows[i] || [], d = isoAus(zellWert(r[cD])), nr = zellWert(r[cNr]);
      if (!d || nr === null || nr === '') continue;
      var ne = zahlAus(zellWert(r[cNe])), u = zahlAus(zellWert(r[cU])), br = zahlAus(zellWert(r[cBr]));
      if (br === null && ne !== null) br = L.r2(ne + (u || 0));
      out.push({ zeile: i + 1, datum: d, name: String(zellWert(r[cE]) || '').trim(), nr: String(nr).trim(), netto: ne, ust: u, brutto: br });
    }
    return out;
  };
  L.listenVergleich = function (app, liste) {
    var A = app.map(function (x) { return Object.assign({}, x); }), B = liste.map(function (x) { return Object.assign({}, x); }), paare = [];
    var gb = function (x, y) { return x !== null && y !== null && Math.abs(L.n(x) - L.n(y)) <= 0.011; };
    var tage = function (x, y) { return Math.abs((Date.parse(x) - Date.parse(y)) / 86400000); };
    [function (x, y) { return x.nr && y.nr && x.nr === y.nr && Number(x.konto) === Number(y.konto) && gb(x.brutto, y.brutto); },
      function (x, y) { return x.datum === y.datum && gb(x.brutto, y.brutto) && (Number(x.konto) === Number(y.konto) || L.aehnlich(x.name, y.name)); },
      function (x, y) { return gb(x.brutto, y.brutto) && tage(x.datum, y.datum) <= 5 && L.aehnlich(x.name, y.name); },
      function (x, y) { return x.nr && y.nr && x.nr === y.nr && (Number(x.konto) === Number(y.konto) || L.aehnlich(x.name, y.name)); },
      function (x, y) { return x.datum === y.datum && L.aehnlich(x.name, y.name) && (x.konto === undefined || Number(x.konto) === Number(y.konto)); }
    ].forEach(function (f) {
      A.forEach(function (x) { if (x.p) return; var y = B.find(function (z) { return !z.p && f(x, z); }); if (y) { x.p = y.p = true; paare.push([x, y]); } });
    });
    var out = { gleich: [], abweichend: [], nurApp: A.filter(function (x) { return !x.p; }), nurListe: B.filter(function (x) { return !x.p; }) };
    paare.forEach(function (p) {
      var x = p[0], y = p[1], f = [];
      if (!gb(x.brutto, y.brutto)) f.push('Brutto ' + L.eur(x.brutto) + ' statt ' + L.eur(y.brutto));
      if (x.netto !== null && x.netto !== undefined && y.netto !== null && y.netto !== undefined && !gb(x.netto, y.netto)) f.push('Netto ' + L.eur(x.netto) + ' statt ' + L.eur(y.netto));
      if (x.ust !== undefined && y.ust !== undefined && x.ust !== null && y.ust !== null && !gb(x.ust, y.ust)) f.push('USt ' + L.eur(x.ust) + ' statt ' + L.eur(y.ust));
      if (x.konto !== undefined && Number(x.konto) !== Number(y.konto)) f.push('Konto ' + (x.konto || '–') + ' statt ' + (y.konto || '–'));
      if (x.datum !== y.datum) f.push('Datum ' + L.datum(x.datum) + ' statt ' + L.datum(y.datum));
      if (x.nr && y.nr && x.nr !== y.nr) f.push('Nr. ' + x.nr + ' statt ' + y.nr);
      (f.length ? out.abweichend : out.gleich).push({ app: x, liste: y, felder: f });
    });
    var sum = function (l) { return L.r2(l.reduce(function (n, x) { return n + L.n(x.brutto); }, 0)); };
    out.summe = { app: sum(A), liste: sum(B) };
    return out;
  };
  /* ganzer Monat: App-Liste (wie „Excel für CNC“) gegen die Blätter der hochgeladenen Datei */
  L.monatVergleich = function (D, j, m, blaetter) {
    var eigen = L.monatsExcel(D, j, m);
    var ein = null, aus = [];
    (blaetter || []).forEach(function (b) {
      var e = L.listeAusBlatt(b.rows); if (e && (!ein || /eingang/i.test(b.name))) ein = ein && !/eingang/i.test(b.name) ? ein : e;
      var a = L.ausgangAusBlatt(b.rows); if (a.length && /ausgang/i.test(b.name || '')) aus = a;
    });
    if (!ein) return null;
    var appEin = L.listeAusBlatt(eigen[0].rows), appAus = L.ausgangAusBlatt(eigen[1].rows);
    appAus.forEach(function (x) { delete x.konto; }); aus.forEach(function (x) { delete x.konto; });
    var e = L.listenVergleich(appEin, ein), a = L.listenVergleich(appAus, aus);
    return { ein: e, aus: aus.length || appAus.length ? a : null, zeilen: { app: appEin.length, liste: ein.length } };
  };

  L.rechnungsnummernExcel = function (D) {
    var jahre = {};
    D.ausgang.forEach(function (a) { if (!a.entwurf) (jahre[a.jahr] = jahre[a.jahr] || []).push(a); });
    return Object.keys(jahre).sort().map(function (j) {
      var list = jahre[j].sort(function (a, b) { return a.laufnr - b.laufnr; });
      var rows = [[], [null, { v: 'S1-Secure Rechnungsnummer', s: 'fett' }, null, null, null, null, { v: Number(j), s: 'fett' }], [],
        [null, { v: 'Re Nr', s: 'fett' }, { v: 'Datum', s: 'fett' }, { v: 'Kunde', s: 'fett' }, { v: 'Netto', s: 'fett' }, { v: 'Mwst ', s: 'fett' }, { v: 'Brutto', s: 'fett' }, { v: 'eingelangt', s: 'fett' }, { v: 'Notiz', s: 'fett' }]];
      list.forEach(function (a) {
        rows.push([null, { v: a.nr, t: 's', s: 'text' }, { v: a.datum, t: 'd', s: 'datum' }, a.kunde, { v: L.r2(a.netto), s: 'euro' }, { v: L.r2(a.ust), s: 'euro' }, { v: L.r2(a.brutto), s: 'euro' },
          a.storniert ? 'storniert' : a.bezahlt_am ? { v: a.bezahlt_am, t: 'd', s: 'datum' } : null, a.notiz || null]);
      });
      var e = rows.length;
      rows.push([null, { v: 'SUMMEN', s: 'fett' }, null, null, { f: '=SUM(E5:E' + e + ')', s: 'euroFett' }, { f: '=SUM(F5:F' + e + ')', s: 'euroFett' }, { f: '=SUM(G5:G' + e + ')', s: 'euroFett' }]);
      return { name: String(j), cols: [3, 10, 11, 28, 13.6, 12, 13, 11, 40], rows: rows };
    });
  };

  L.fragenExcel = function (D, jahr) {
    var rows = [[{ v: 'Monat', s: 'fett' }, { v: 'Nr', s: 'fett' }, { v: 'Datum', s: 'fett' }, { v: 'Lieferant', s: 'fett' }, { v: 'Text', s: 'fett' }, { v: 'Brutto', s: 'fett' }, { v: 'Frage', s: 'fett' }, { v: 'Antwort', s: 'fett' }]];
    L.gruppen(D.belege, function (b) { return b.jahr === jahr && !b.storniert && b.status === 'unklar'; }).sort(function (a, b) { return (a.monat - b.monat) || L.sortBelege(a, b); }).forEach(function (g) {
      var fr = (D.fragen || []).filter(function (f) { return f.tabelle === 'belege' && g.rows.some(function (r) { return r.id === f.datensatz; }); });
      rows.push([L.MONATE[g.monat], { v: L.belegNr(g), t: 's' }, { v: g.datum, t: 'd', s: 'datum' }, g.lieferant, g.text, { v: g.brutto, s: 'buch' }, fr.map(function (f) { return f.text; }).join(' | ') || g.notiz || null, fr.map(function (f) { return f.antwort; }).filter(Boolean).join(' | ') || null]);
    });
    return [{ name: 'Fragen ' + jahr, cols: [11, 8, 11, 28, 36, 12, 50, 50], freeze: 'A2', rows: rows }];
  };

  /* ---------- Hinweise für die Übersicht ---------- */
  /* ---------- Selbstprüfung: Widersprüche in den Daten finden, bevor sie jemand anders findet ---------- */
  L.pruefung = function (D) {
    var out = [], heute = L.heute(), j0 = +heute.slice(0, 4) - 1;
    var add = function (art, bereich, text, ziel) { out.push({ art: art, bereich: bereich, text: text, ziel: ziel || null }); };
    /* 1. UVA: Berechnung der App gegen gemeldet bzw. bezahlt */
    (D.monate || []).filter(function (mo) { return mo.jahr >= j0; }).sort(function (a, b) { return (a.jahr * 12 + a.monat) - (b.jahr * 12 + b.monat); }).forEach(function (mo) {
      var u = L.uva(D, mo.jahr, mo.monat);
      var ref = mo.uva_zahllast !== null && mo.uva_zahllast !== undefined ? L.n(mo.uva_zahllast) : u.zahlung ? -L.n(u.zahlung.betrag) : mo.uva_bezahlt !== null && mo.uva_bezahlt !== undefined ? L.n(mo.uva_bezahlt) : null;
      if (ref === null) return;
      var diff = L.r2(u.zahllast - ref);
      if (Math.abs(diff) > 0.05) add(mo.notiz ? 'info' : 'warn', 'UVA', 'UVA ' + L.MONATE[mo.monat] + ' ' + mo.jahr + ': App ' + L.eur(u.zahllast) + ', gemeldet bzw. bezahlt ' + L.eur(ref) + ' (Differenz ' + L.eur(diff) + ')' + (mo.notiz ? '. Bekannt: ' + mo.notiz : ''), 'uva:' + mo.jahr + '-' + mo.monat);
    });
    /* 2. Belege: Rechnung, Steuer, Konto */
    var aktiv = D.belege.filter(function (b) { return !b.storniert && b.jahr >= j0; });
    aktiv.forEach(function (b) {
      var br = L.n(b.brutto), ne = L.n(b.netto), us = L.n(b.ust), wo = (b.lieferant || 'Beleg') + ' ' + L.MONATE[b.monat] + ' ' + b.jahr + (b.nr ? ' (Nr. ' + b.nr + ')' : ''), z = 'monat:' + b.jahr + '-' + b.monat;
      if (Math.abs(ne + us - br) > 0.011) add('warn', 'Beleg', wo + ': netto + USt ergibt nicht brutto', z);
      if (b.steuerart !== 'vst' && us) add('warn', 'Beleg', wo + ': USt ' + L.eur(us) + ', obwohl ohne Vorsteuer gebucht', z);
      if (b.steuerart === 'vst' && us && L.kfz(b.konto)) add('warn', 'Beleg', wo + ': Auto-Konto ' + b.konto + ' mit Vorsteuer', z);
      if (b.steuerart === 'vst' && b.quelle !== 'import' && [20, 13, 10].indexOf(L.n(b.steuersatz)) >= 0 && Math.abs(us - L.r2(ne * L.n(b.steuersatz) / 100)) > 0.03) add('warn', 'Beleg', wo + ': Vorsteuer passt nicht zu ' + L.n(b.steuersatz) + ' %', z);
      if (!b.konto && b.status !== 'privat' && b.bestaetigt) add('warn', 'Beleg', wo + ': kein Konto', z);
      if (Number(b.konto) === 7652 && b.quelle !== 'import' && b.status !== 'privat' && b.bestaetigt && !(b.bewirtung && b.bewirtung.mit)) add('warn', 'Bewirtung', wo + ': nicht eingetragen, mit wem', z);
    });
    /* Rechnungen, die schon lange auf die Zahlung warten */
    var wt = L.wartend(D);
    L.gruppen(D.belege, function (b) { return wt[b.gruppe]; }).forEach(function (g) {
      if (g.datum && L.tageBis(heute, g.datum) > 45) add('info', 'Zahlung', (g.lieferant || 'Rechnung') + ' vom ' + L.datum(g.datum) + ' über ' + L.eur(L.bankSoll(g)) + ': laut Kontoauszug noch nicht bezahlt', 'monat:' + g.jahr + '-' + g.monat);
    });
    /* 3. Belegnummern lückenlos */
    [j0, j0 + 1].forEach(function (jj) {
      var n = {}; D.belege.forEach(function (b) { if (b.jahr === jj && b.nr) n[b.nr] = 1; });
      var l = Object.keys(n).map(Number).sort(function (a, b) { return a - b; });
      for (var i = 1; i < l.length; i++) if (l[i] !== l[i - 1] + 1) add('warn', 'Nummern', 'Belegnummern ' + jj + ': Lücke zwischen ' + l[i - 1] + ' und ' + l[i]);
    });
    /* 4. Bank gegen Beleg: Summe der Abbuchungen = Rechnungsbetrag */
    var proG = {};
    D.bank.forEach(function (bk) { if (bk.beleg_gruppe) (proG[bk.beleg_gruppe] = proG[bk.beleg_gruppe] || []).push(bk); });
    Object.keys(proG).forEach(function (g) {
      var rows = D.belege.filter(function (b) { return b.gruppe === g; });
      var bk = proG[g], summe = L.r2(bk.reduce(function (n, x) { return n + Math.abs(L.n(x.betrag)); }, 0)), erst = bk[0];
      if (!rows.length) { add('warn', 'Bank', L.datum(erst.datum) + ' ' + erst.name + ': der zugeordnete Beleg fehlt', 'bank:' + erst.jahr + '-' + erst.monat); return; }
      var gg = L.gruppen(rows)[0];
      if (gg.storniert) { add('warn', 'Bank', L.datum(erst.datum) + ' ' + erst.name + ': der zugeordnete Beleg ist storniert', 'bank:' + erst.jahr + '-' + erst.monat); return; }
      var soll = L.bankSoll(gg), bar = L.barAnteil(gg);
      if (Math.abs(summe - soll) > 0.05) add('warn', 'Bank', L.datum(erst.datum) + ' ' + erst.name + ': abgebucht ' + L.eur(summe) + ', Beleg ' + L.eur(gg.brutto) + (bar ? ' minus ' + L.eur(bar) + ' bar' : '') + ' (Differenz ' + L.eur(L.r2(summe - soll)) + ')', 'bank:' + erst.jahr + '-' + erst.monat);
    });
    /* 4b. Fehlüberweisungen: die Rückzahlung muss kommen */
    var bisB = D.bank.reduce(function (m, b) { return b.datum > m ? b.datum : m; }, '');
    D.bank.forEach(function (b) {
      if (b.art !== 'fehl' || L.fehlPaar(D, b)) return;
      if (L.n(b.betrag) < 0) { if (bisB && L.tageBis(bisB, b.datum) >= 30) add('warn', 'Bank', 'Fehlüberweisung ' + L.datum(b.datum) + ' ' + b.name + ' über ' + L.eur(-L.n(b.betrag)) + ': Rückzahlung ist bis ' + L.datum(bisB) + ' nicht auf dem Konto', 'bank:' + b.jahr + '-' + b.monat); }
      else add('warn', 'Bank', 'Rückzahlung ' + L.datum(b.datum) + ' ' + b.name + ' über ' + L.eur(b.betrag) + ': keine zugehörige Fehlüberweisung verbunden', 'bank:' + b.jahr + '-' + b.monat);
    });
    /* 5. dieselbe Datei zweimal */
    var hs = {};
    D.belege.forEach(function (b) { var h = !b.storniert && b.lesung && b.lesung.hash; if (!h) return; (hs[h] = hs[h] || {})[b.gruppe] = b; });
    Object.keys(hs).forEach(function (h) { var g = Object.keys(hs[h]); if (g.length > 1) add('warn', 'Doppelt', 'Dieselbe Datei ist ' + g.length + '× als Beleg erfasst: ' + hs[h][g[0]].lieferant, 'monat:' + hs[h][g[0]].jahr + '-' + hs[h][g[0]].monat); });
    /* 6. Ausgangsrechnungen: Zahlung ≠ Rechnungsbetrag */
    D.ausgang.forEach(function (a) {
      if (!L.ausgestellt(a) || !a.bezahlt_am || a.bezahlt_betrag === null || a.bezahlt_betrag === undefined) return;
      if (Math.abs(L.n(a.bezahlt_betrag) - L.n(a.brutto)) > 0.05) add('warn', 'Rechnung', 'Rechnung ' + a.nr + ' ' + a.kunde + ': bezahlt ' + L.eur(a.bezahlt_betrag) + ' statt ' + L.eur(a.brutto), 'ausgang:' + a.id);
    });
    /* 7. Steuerwerte aktuell? */
    var st = D.einst.steuer || {};
    if (st.abgabenkonto_stand && L.tageBis(heute, st.abgabenkonto_stand) > 60) add('info', 'Steuerwerte', 'Guthaben am Abgabenkonto zuletzt am ' + L.datum(st.abgabenkonto_stand) + ' eingetragen');
    var bis = L.bankBis(D);
    if (bis && L.tageBis(heute, bis) > 40) add('info', 'Bank', 'Kontoauszüge sind erst bis ' + L.datum(bis) + ' eingelesen', 'bank');
    /* Mitteilungen aufs Handy: der Dienst muss mit derselben Rechenlogik rechnen wie die App */
    if (D.dienstStand && !D.dienstStand.gleich) add('warn', 'Mitteilungen', D.dienstStand.logik === 'app' ? 'Der Erinnerungsdienst rechnet noch mit einer älteren Rechenlogik als die App. Beträge in Mitteilungen können abweichen, maßgeblich ist die App.' : 'Der Erinnerungsdienst konnte die Rechenlogik der App nicht laden' + (D.dienstStand.fehler ? ' (' + D.dienstStand.fehler + ')' : '') + '. Erinnerungen mit Beträgen (UVA, ESt, SVS) sind ausgesetzt, maßgeblich ist die App.', 'steuer');
    /* Vergleich mit der Monatsliste: Unterschiede sind Widersprüche, bis sie geklärt sind */
    Object.keys(D.einst && D.einst.vergleiche || {}).forEach(function (k) {
      var e = D.einst.vergleiche[k], jm = k.split('-'), n = e.abweichend.length + e.nurApp.length + e.nurListe.length + (e.aus ? e.aus.abweichend.length + e.aus.nurApp.length + e.aus.nurListe.length : 0);
      if (n) add('warn', 'Vergleich mit Liste', L.MONATE[+jm[1]] + ' ' + jm[0] + ': ' + n + (n === 1 ? ' Unterschied' : ' Unterschiede') + ' zur Liste „' + e.datei + '“', 'monat:' + k);
    });
    return out;
  };
  L.hinweise = function (D, ich) {
    var out = [], heute = L.heute(), j = +heute.slice(0, 4);
    var pw = L.pruefung(D).filter(function (x) { return x.art === 'warn'; });
    if (pw.length) out.push({ prio: 2, ziel: 'pruefung', titel: 'Selbstprüfung: ' + pw.length + (pw.length === 1 ? ' Widerspruch' : ' Widersprüche'), text: pw[0].text });
    var neu = L.gruppen(D.belege, function (b) { return !b.storniert && !b.bestaetigt; });
    if (neu.length) out.push({ prio: 1, ziel: 'belege:neu', titel: neu.length + (neu.length === 1 ? ' neuer Beleg' : ' neue Belege') + ' zum Bestätigen', text: 'Die App hat sie gelesen. Bitte kurz prüfen.' });
    var offen = D.bank.filter(function (b) { return b.art === 'offen'; });
    if (offen.length) out.push({ prio: 2, ziel: 'bank:offen', titel: offen.length + ' Bankbuchung' + (offen.length === 1 ? '' : 'en') + ' ohne Beleg', text: L.eur(offen.reduce(function (n, b) { return n + L.n(b.betrag); }, 0)) });
    var fr = (D.fragen || []).filter(function (f) { return !f.erledigt && (!f.antwort ? f.von !== ich : f.von === ich); });
    if (fr.length) out.push({ prio: 1, ziel: 'fragen', titel: fr.length + ' Rückfrage' + (fr.length === 1 ? '' : 'n'), text: fr[0].text.slice(0, 80) });
    var unklar = L.gruppen(D.belege, function (b) { return !b.storniert && b.status === 'unklar'; });
    if (unklar.length) out.push({ prio: 3, ziel: 'belege:unklar', titel: unklar.length + ' unklare Buchung' + (unklar.length === 1 ? '' : 'en'), text: 'Kommen am Jahresende auf die Frageliste für CNC.' });
    for (var i = -3; i <= 0; i++) {
      var x = L.monatPlus(j, +heute.slice(5, 7), i), u = L.uva(D, x.jahr, x.monat), t = L.tageBis(u.faellig);
      if (!u.erledigt && x.jahr * 12 + x.monat < j * 12 + +heute.slice(5, 7) && t <= 12)
        out.push({ prio: t < 0 ? 0 : 1, ziel: 'uva:' + x.jahr + '-' + x.monat, titel: 'UVA ' + L.MONATE[x.monat] + ': ' + L.eur(u.zahllast), text: (t < 0 ? 'seit ' + (-t) + ' Tagen fällig' : t === 0 ? 'heute fällig' : 'fällig am ' + L.datum(u.faellig)) + (u.gemeldet ? ' · gemeldet' : ' · noch melden') });
    }
    var bis = L.bankBis(D);
    D.ausgang.filter(L.offen).forEach(function (a) {
      var t = L.tageBis(L.faelligAm(a));
      if (t < 0 && bis && L.faelligAm(a) > bis) return; /* Zahlung wäre erst im nächsten Kontoauszug zu sehen */
      if (t < 0) out.push({ prio: 2, ziel: 'ausgang:' + a.id, titel: 'Rechnung ' + a.nr + ' ' + a.kunde + ' überfällig', text: L.eur(a.brutto) + ' · seit ' + (-t) + ' Tagen' + (a.erinnert_am ? ' · erinnert am ' + L.datum(a.erinnert_am) : '') });
    });
    D.ausgang.filter(function (a) { return a.entwurf; }).forEach(function (a) {
      out.push({ prio: 2, ziel: 'ausgang:' + a.id, titel: 'Entwurf ' + a.kunde + ' bereit', text: L.eur(a.brutto) + ' · ' + (a.zeitraum || L.datum(a.datum)) });
    });
    L.termine(D, j).concat(L.termine(D, j + 1)).forEach(function (t) {
      if (t.art === 'uva' || t.erledigt) return;
      var d = L.tageBis(t.datum);
      var gh = t.art === 'est' ? L.guthabenFrei(D).frei : 0, betr = gh > 0 ? Math.max(0, t.betrag - gh) : t.betrag;
      if (d >= -5 && d <= 10) out.push({ prio: d < 0 ? 0 : 2, ziel: 'steuer', titel: t.titel + ': ' + L.eur(betr) + (gh > 0 ? ' (nach Guthaben)' : ''), text: d < 0 ? 'seit ' + (-d) + ' Tagen fällig, keine Zahlung gefunden' : d === 0 ? 'heute fällig' : 'fällig am ' + L.datum(t.datum) });
    });
    D.belege.forEach(function (b) {
      if (!b.garantie_bis || b.storniert) return;
      var d = L.tageBis(b.garantie_bis);
      if (d >= 0 && d <= 30) out.push({ prio: 3, ziel: 'anlagen', titel: 'Garantie endet: ' + b.lieferant, text: (b.text || '') + ' · am ' + L.datum(b.garantie_bis) });
    });
    for (var k = 1; k <= 3; k++) {
      var y = L.monatPlus(j, +heute.slice(5, 7), -k), mo = L.monat(D, y.jahr, y.monat);
      if (y.jahr < 2027 && (!mo || !mo.abgeschlossen_am) && D.belege.some(function (b) { return b.jahr === y.jahr && b.monat === y.monat && !b.nr; }))
        out.push({ prio: 3, ziel: 'monat:' + y.jahr + '-' + y.monat, titel: L.MONATE[y.monat] + ' noch nicht abgeschlossen', text: 'Belegnummern werden beim Abschluss vergeben.' });
      if (y.jahr >= 2027 && (!mo || !mo.abgeschlossen_am)) out.push({ prio: 3, ziel: 'monat:' + y.jahr + '-' + y.monat, titel: L.MONATE[y.monat] + ' abschließen', text: 'Belegnummern vergeben, Excel für CNC erstellen.' });
      if (mo && mo.abgeschlossen_am && (!mo.geprueft_am || L.danachGeaendert(mo))) out.push({ prio: 3, ziel: 'monat:' + y.jahr + '-' + y.monat, titel: L.MONATE[y.monat] + (L.danachGeaendert(mo) ? ' nach Dagmars Prüfung geändert' : ' noch nicht geprüft'), text: L.danachGeaendert(mo) ? 'Noch einmal ansehen und abhaken.' : 'Kontrolle' });
    }
    /* Gegenprobe: Abgabenkonto und Kontostand mit der zweiten Quelle bestätigen, statt fortgeschriebenen Werten blind zu trauen */
    var gfr = L.guthabenFrei(D);
    if (gfr.verrechnet.length) out.push({ prio: 2, ziel: 'steuer', titel: 'Abgabenkonto nachsehen: Stand ' + L.datum(gfr.stand) + ' ist überholt', text: 'Seither fällig: ' + gfr.verrechnet.map(function (v) { return v.titel; }).join(', ') + '. Saldo aus FinanzOnline unter „Werte ändern“ eintragen; die App rechnet bis dahin mit ' + L.eur(gfr.frei) + ' Guthaben.' });
    var kh = L.kontostandHeute(D), khAlt = L.tageBis(heute, kh.basis.datum);
    if (khAlt > 14) out.push({ prio: 3, ziel: 'steuer', titel: 'Kontostand vom ' + L.datum(kh.basis.datum), text: 'Aktuellen Kontostand aus der N26-App eintragen (Steuern und Termine) oder den Kontoauszug einlesen' + (kh.geschaetzt ? '; bis dahin geschätzt ' + L.eur(kh.betrag) : '') + '.' });
    if (!(D.einst.firma || {}).iban) out.push({ prio: 4, ziel: 'einstellungen', titel: 'IBAN für die Rechnungen fehlt', text: 'Einmal in den Einstellungen eintragen.' });
    /* Reisekosten-Liste und Steuerreporting für das Jahrespaket: erinnern, bis sie da sind oder Jürgen mit OK bestätigt, dass es keine gibt.
       Reisekosten im Dezember und bis März für das Vorjahr; Steuerreporting (kommt von der Bank im Folgejahr) das ganze Jahr für das Vorjahr. */
    var mon = +heute.slice(5, 7), quittiert = function (k) { return !!(D.hinweise && D.hinweise[k]); };
    [[j, mon === 12], [j - 1, mon <= 3]].forEach(function (x) {
      var y = x[0];
      if (!x[1] || y < 2026 || L.reisen(D, y).anzahl || quittiert('reise:' + y)) return;
      out.push({ prio: 3, ziel: 'paket:' + y, ok: 'reise:' + y, titel: 'Reisekosten-Liste ' + y + ' fehlt', text: 'Für die Jahresvorschau und das Jahrespaket. Keine Reisen? Dann auf OK tippen.' });
    });
    var yk = j - 1;
    if (yk >= 2025 && !quittiert('kest:' + yk) && !((D.einst.unterlagen || []).some(function (u) { return u.jahr === yk && (u.kest || u.art === 'kest'); })))
      out.push({ prio: 3, ziel: 'paket:' + yk, ok: 'kest:' + yk, titel: 'Steuerreporting ' + yk + ' der Bank fehlt', text: 'Für den Verlustausgleich beim Depot. Kein Depot oder keine Aufstellung? Dann auf OK tippen.' });
    /* Eingangsrechnungen: bald fällig, überfällig, Jahresende, Überweisung nicht gefunden, Rechnung erwartet */
    var zz = L.zuZahlen(D);
    zz.forEach(function (x) {
      if (x.nichtGefunden) out.push({ prio: 2, ziel: 'zahlen', titel: 'Überweisung an ' + x.lieferant + ' nicht gefunden', text: 'Am ' + L.datum(x.ueberwiesen) + ' als überwiesen vermerkt, im Kontoauszug aber keine passende Abbuchung. Im Bankabgleich zuordnen.' });
      if (!x.zahlen || x.tage === null) return;
      if (x.ueberfaellig) out.push({ prio: 0, ziel: 'zahlen', titel: 'Bezahlen: ' + x.lieferant + ' ' + L.eur(x.brutto), text: 'seit ' + (-x.tage) + ' Tagen fällig, im Kontoauszug keine Zahlung' });
      else if (x.tage >= 0 && x.tage <= 7) out.push({ prio: x.tage <= 3 ? 1 : 2, ziel: 'zahlen', titel: 'Bezahlen: ' + x.lieferant + ' ' + L.eur(x.brutto), text: (x.tage === 0 ? 'heute fällig' : 'fällig am ' + L.datum(x.faellig)) + (x.faelligQuelle === 'standard' ? ' (kein Zahlungsziel auf der Rechnung, 14 Tage angenommen)' : '') });
    });
    var je = L.jahresendeZahlen(D);
    if (je.liste.length) out.push({ prio: 1, ziel: 'zahlen', titel: 'Vor Jahresende bezahlen: ' + je.liste.length + (je.liste.length === 1 ? ' Rechnung, ' : ' Rechnungen, ') + L.eur(je.summe), text: 'Bis 31.12. bezahlt, zählen sie noch für ' + je.jahr + '. ' + (je.bis ? 'Kontoauszug bis ' + L.datum(je.bis) + ', ' : '') + 'schon Bezahltes unter „Zu bezahlen“ vermerken.' });
    L.erwartet(D).forEach(function (x) { out.push({ prio: 2, ziel: 'monat:' + x.jahr + '-' + x.monat, ok: x.ok, titel: x.titel, text: x.text }); });
    out.sort(function (a, b) { return a.prio - b.prio; });
    return out;
  };
  /* Ab 15. Dezember: Rechnungen des Jahres, die noch per Überweisung zu bezahlen sind (Ausgabe zählt im Jahr der Zahlung) */
  L.jahresendeZahlen = function (D) {
    var heute = L.heute(), j = +heute.slice(0, 4), liste = [];
    if (+heute.slice(5, 7) === 12 && +heute.slice(8, 10) >= 15) liste = L.zuZahlen(D).filter(function (x) { return x.zahlen && x.datum && +x.datum.slice(0, 4) === j; });
    return { jahr: j, liste: liste, summe: L.r2(liste.reduce(function (n, x) { return n + x.brutto; }, 0)), bis: L.bankBis(D) };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.L = L;
})(typeof window !== 'undefined' ? window : globalThis);
