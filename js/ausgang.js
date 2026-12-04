/* S1 Tax · Ausgangsrechnungen
   Rechnungen aus Jürgens Vorlagen schreiben (Entwurf → Ausstellen mit fortlaufender Nummer),
   als PDF speichern und verschicken, Zahlungseingang und Erinnerung, Rechnungsnummern-Liste, Kunden. */
(function () {
  'use strict';
  var APP = window.APP, L = window.L, D = APP.D, S = APP.S, h = APP.h, R = window.Rechnung;
  var MON3 = ['', 'Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
  var KD_FELDER = [['name1', 'Name', 'z. B. Muster GmbH'], ['name2', 'Name, 2. Zeile', 'falls nötig'], ['strasse', 'Straße und Hausnummer', ''], ['ort', 'PLZ und Ort', 'z. B. 1010 Wien'], ['mail', 'Rechnung per E-Mail an', 'rechnung@firma.at'], ['bestellnr', 'Bestellnummer des Kunden', 'falls vorhanden'], ['ansprech', 'Ansprechpartner', 'falls vorhanden'], ['uid', 'UID des Kunden', 'ATU12345678'], ['ziel', 'Zahlungsziel in Tagen', '14']];

  function kunde(id) { return D.kunden.find(function (k) { return k.id === id; }); }
  function vorlagen() { return D.einst.vorlagen || []; }
  function vorlage(id) { return vorlagen().find(function (v) { return v.id === id; }); }
  /* Preisliste ÖGK (Schulungen, Nebenkosten, Personentag CSO) – gilt für Rechnungen ab dem Datum „ab“ */
  function preise() { var p = D.einst.preise; return p && Array.isArray(p.schulungen) ? p : null; }
  function preiseGelten(st) { var p = preise(), d = L.isoAus(st.datum); return p && d && p.ab && d >= p.ab ? p : null; }
  function artVon(p, id) { return p && id ? p.schulungen.find(function (x) { return x.id === id; }) : null; }
  function euro0(x) { var t = L.fmt(x); return /,00$/.test(t) ? t.replace(/,00$/, ',–') : t; }
  function vormonat(d) {
    var j = +d.slice(0, 4), m = +d.slice(5, 7), x = L.monatPlus(j, m, d.slice(8, 10) <= '10' ? -1 : 0);
    return { von: '01.' + L.p2(x.monat) + '.' + x.jahr, bis: L.datum(L.monatsEnde(x.jahr, x.monat)), zeitraum: '01. ' + MON3[x.monat] + ' – ' + L.monatsEnde(x.jahr, x.monat).slice(8) + '. ' + MON3[x.monat] + '. ' + x.jahr, monat: x };
  }
  function kdAusKunde(k) { k = k || {}; return { name1: k.name1 || '', name2: k.name2 || '', strasse: k.strasse || '', ort: k.ort || '', mail: k.mail || '', bestellnr: k.bestellnr || '', ansprech: k.ansprech || '', uid: k.uid || '', ziel: k.ziel || 14 }; }
  function zustand(a) { if (a.storniert) return ['storniert', '']; if (a.entwurf) return ['Entwurf', 'yel']; if (L.bezahlt(a)) return ['bezahlt' + (a.bezahlt_am ? ' ' + L.datumKurz(a.bezahlt_am) : ''), 'ok']; var t = L.tageBis(L.faelligAm(a)), bis = L.bankBis(D); if (t < 0 && bis && L.faelligAm(a) > bis) return ['offen · Kontoauszug erst bis ' + L.datumKurz(bis), 'yel']; return t < 0 ? ['überfällig ' + (-t) + ' T.', 'bad'] : ['offen · fällig ' + L.datumKurz(L.faelligAm(a)), '']; }

  /* ---------- Übersicht ---------- */
  APP.V.ausgang = {
    titel: 'Ausgangsrechnungen',
    render: function (arg) {
      var teil = String(arg || '').split('/');
      if (teil[0] === 'kunden') return kundenSeite();
      if (teil[0] === 'preise') return preisSeite();
      if (teil[0] === 'liste') return listeSeite(+(teil[1] || L.heute().slice(0, 4)));
      var j = +L.heute().slice(0, 4);
      var dieses = D.ausgang.filter(function (a) { return a.jahr === j && L.ausgestellt(a); });
      var offen = D.ausgang.filter(L.offen).sort(function (a, b) { return a.datum.localeCompare(b.datum); });
      var entw = D.ausgang.filter(function (a) { return a.entwurf; });
      var offenSum = offen.reduce(function (n, a) { return n + L.n(a.brutto); }, 0);
      var bisB = L.bankBis(D), ueber = offen.filter(function (a) { return L.tageBis(L.faelligAm(a)) < 0 && !(bisB && L.faelligAm(a) > bisB); }).length;
      var naechste = Math.max.apply(null, [0].concat(D.ausgang.filter(function (a) { return a.jahr === j && a.laufnr; }).map(function (a) { return a.laufnr; }))) + 1;
      var vl = vorlagen().map(function (v) {
        var vm = vormonat(L.heute()), sub = v.id === 'ifms' ? vm.von + ' – ' + vm.bis : v.id === 'oegk' ? vm.zeitraum : v.id === 'schulung' ? (preise() ? 'Preis je Schulungsart (ab ' + L.datum(preise().ab) + '), Pauschale, km, Nächtigung' : 'je Schulung + Pauschale, km à 0,50 €') : v.id === 'cso' ? 'Tätigkeiten laut Rahmenvertrag, je Personentag' : 'andere Kunden und Leistungen';
        return '<button type="button" class="tile" style="background:var(--blueBg);border:1px solid var(--blueLine)" data-go="rechnung/neu/' + v.id + '"><span class="v" style="font-size:17px">' + h(v.label) + '</span><span class="u">' + h(sub) + '</span></button>';
      }).join('');
      var zeile = function (a) {
        var z = zustand(a);
        return '<button type="button" class="item" data-go="rechnung/' + a.id + '"><div class="grow"><span class="t">' + (a.entwurf ? 'Entwurf' : h(a.nr)) + ' · ' + h(a.kunde) + '</span><span class="s">vom ' + L.datum(a.datum) + (a.zeitraum ? ' · ' + h(a.zeitraum) : '') + (a.gesendet_am ? ' · gesendet ' + L.datumKurz(a.gesendet_am) : '') + (a.erinnert_am ? ' · erinnert ' + L.datumKurz(a.erinnert_am) : '') + '</span></div><span class="amt">' + L.eur(a.brutto) + '</span><span class="chip ' + z[1] + '">' + z[0] + '</span></button>';
      };
      return '<div class="top"><div><h1>Ausgangsrechnungen ' + j + '</h1><div class="s">Nächste Nummer: ' + L.p2(naechste) + '/' + j + '</div></div><div class="acts"><button type="button" class="btn" data-go="ausgang/liste/' + j + '">Rechnungsnummern</button><button type="button" class="btn" data-go="ausgang/kunden">Kunden</button><button type="button" class="btn" data-go="ausgang/preise">Preisliste</button></div></div>' +
        '<div class="tiles"><div class="tile"><span class="k">Rechnungen ' + j + '</span><span class="v">' + dieses.length + '</span><span class="u">' + L.eur(dieses.reduce(function (n, a) { return n + L.n(a.netto); }, 0)) + ' netto</span></div>' +
        '<div class="tile"><span class="k">Offen</span><span class="v">' + L.eur(offenSum) + '</span><span class="u">' + offen.length + ' Rechnung(en)' + (ueber ? ' · ' + ueber + ' überfällig' : '') + '</span></div></div>' +
        '<div class="card"><div class="head"><h2>Neue Rechnung</h2></div><div class="tiles">' + vl + '</div></div>' +
        (entw.length ? '<div class="card flat"><div class="head"><h2>Entwürfe</h2><span class="s">noch ohne Nummer</span></div><div class="list">' + entw.map(zeile).join('') + '</div></div>' : '') +
        '<div class="card flat"><div class="head"><h2>Offen</h2></div><div class="list">' + (offen.length ? offen.map(zeile).join('') : '<div class="empty">Alle Rechnungen sind bezahlt.</div>') + '</div></div>';
    }
  };
  function listeSeite(j) {
    var list = D.ausgang.filter(function (a) { return a.jahr === j && !a.entwurf; }).sort(function (a, b) { return a.laufnr - b.laufnr; });
    var jahre = {}; D.ausgang.forEach(function (a) { jahre[a.jahr] = 1; }); jahre[+L.heute().slice(0, 4)] = 1;
    var sn = 0, su = 0, sb = 0;
    var rows = list.map(function (a) {
      if (!a.storniert) { sn += L.n(a.netto); su += L.n(a.ust); sb += L.n(a.brutto); }
      return '<tr class="click' + (a.storniert ? ' storno' : '') + '" data-go="rechnung/' + a.id + '"><td class="num"><b>' + h(a.nr) + '</b></td><td class="num">' + L.datum(a.datum) + '</td><td>' + h(a.kunde) + '</td><td class="r num">' + L.fmt(a.netto) + '</td><td class="r num hm">' + L.fmt(a.ust) + '</td><td class="r num">' + L.fmt(a.brutto) + '</td><td class="num">' + (a.bezahlt_am ? L.datum(a.bezahlt_am) : L.bezahlt(a) ? 'x' : '') + '</td><td class="s hm">' + h(a.notiz || '') + '</td></tr>';
    }).join('');
    return '<div class="top"><div><h1>Rechnungsnummern ' + j + '</h1><div class="s">Wie deine Excel-Liste. „eingelangt“ setzt die App aus dem Kontoauszug.</div></div><div class="acts"><div class="seg">' +
      Object.keys(jahre).sort().map(function (y) { return '<button type="button" data-go="ausgang/liste/' + y + '" aria-pressed="' + (+y === j) + '">' + y + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="btn" data-act="rn-excel">' + APP.icon('excel', 16) + ' Rechnungsnummern.xlsx</button><button type="button" class="btn ghost" data-go="ausgang">Zurück</button></div></div>' +
      '<div class="card flat"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Re Nr</th><th>Datum</th><th>Kunde</th><th class="r">Netto</th><th class="r hm">MwSt</th><th class="r">Brutto</th><th>eingelangt</th><th class="hm">Notiz</th></tr></thead><tbody>' + rows +
      '<tr class="sum"><td>Summen</td><td></td><td></td><td class="r num">' + L.fmt(sn) + '</td><td class="r num hm">' + L.fmt(su) + '</td><td class="r num">' + L.fmt(sb) + '</td><td></td><td class="hm"></td></tr></tbody></table></div></div>';
  }
  APP.A['rn-excel'] = function (el) { APP.lauf(el, function () { return window.XLSXW.build(L.rechnungsnummernExcel(D)).then(function (b) { APP.speichernUnter(b, 'Rechnungsnummern.xlsx'); }); }); };

  /* ---------- Preisliste ÖGK ---------- */
  function preisSeite() {
    var p = preise() || { ab: '2027-01-01', schulungen: [], km: 0.5, naechtigung: 150, admin: 190, pt: 1690 }, ich = APP.ich() === 'j', dis = ich ? '' : ' disabled';
    var zahl = function (k, l, hint) { return '<label class="f">' + l + '<input class="in" inputmode="decimal" name="' + k + '" value="' + h(L.fmt(p[k])) + '"' + dis + '>' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>'; };
    var gruppe = '';
    var zeilen = p.schulungen.map(function (x, i) {
      var kopf = x.gruppe !== gruppe ? '<div class="f-titel" style="margin-top:8px">' + h(x.gruppe) + '</div>' : ''; gruppe = x.gruppe;
      return kopf + '<div class="re-zeile k"><input class="in" name="s' + i + '_text" value="' + h(x.text) + '" aria-label="Schulungsart ' + (i + 1) + '"' + dis + '><input class="in" inputmode="decimal" name="s' + i + '_preis" value="' + h(L.fmt(x.preis)) + '" aria-label="Preis ' + (i + 1) + '"' + dis + '><span></span></div>';
    }).join('');
    return '<div class="top"><div><h1>Preisliste ÖGK</h1><div class="s">Gilt für Rechnungen mit Rechnungsdatum ab ' + L.datum(p.ab) + '. Ältere Rechnungen bleiben, wie sie sind.</div></div><div class="acts"><button type="button" class="btn ghost" data-go="ausgang">Zurück</button></div></div>' +
      '<div class="card" id="preise"><div class="grid g2"><label class="f">Gültig ab<input class="in" name="ab" value="' + h(L.datum(p.ab)) + '" placeholder="TT.MM.JJJJ"' + dis + '></label></div>' +
      '<div><div class="f-titel">Schulungen <span class="hint">Preis netto je Schulung</span></div>' + zeilen + '</div>' +
      '<div class="f-titel" style="margin-top:8px">Nebenkosten und Rahmenvertrag CSO</div><div class="grid g2">' + zahl('km', 'Reisekosten € je km', 'innerhalb Wien keine Kosten') + zahl('naechtigung', 'Nächtigung € je Nacht und Trainer', 'wenn erforderlich') + zahl('admin', 'Administrationspauschale € je Schulung') + zahl('pt', 'Personentag CSO € (8 Std.)', 'alle anderen Tätigkeiten laut Rahmenvertrag Los 2') + '</div>' +
      (ich ? '<div><button type="button" class="btn pri" data-act="preise-speichern">Speichern</button></div>' : '') + '</div>';
  }
  APP.A['preise-speichern'] = function (el) {
    var v = APP.formDaten(document.getElementById('preise')), alt = preise() || { schulungen: [] }, ab = L.isoAus(v.ab);
    if (!ab) { APP.toast('Bitte „Gültig ab“ als TT.MM.JJJJ eingeben.', { bad: true }); return; }
    var neu = Object.assign({}, alt, { ab: ab, km: L.parse(v.km), naechtigung: L.parse(v.naechtigung), admin: L.parse(v.admin), pt: L.parse(v.pt) });
    neu.schulungen = alt.schulungen.map(function (x, i) { return Object.assign({}, x, { text: String(v['s' + i + '_text'] || x.text).trim(), preis: L.parse(v['s' + i + '_preis']) }); });
    var falsch = ['km', 'naechtigung', 'admin', 'pt'].filter(function (k) { return !(neu[k] >= 0); }).length + neu.schulungen.filter(function (x) { return !(x.preis > 0); }).length;
    if (falsch) { APP.toast('Bitte alle Preise als Zahl eintragen.', { bad: true }); return; }
    APP.lauf(el, function () { return APP.einstellung('preise', neu).then(function () { APP.ok('Preisliste gespeichert.'); APP.render(); }); });
  };

  /* ---------- Kunden ---------- */
  function kundenSeite() {
    return '<div class="top"><h1>Kunden</h1><div class="acts"><button type="button" class="btn pri" data-act="kunde-bearbeiten">Neuer Kunde</button><button type="button" class="btn ghost" data-go="ausgang">Zurück</button></div></div>' +
      '<div class="card flat"><div class="list">' + D.kunden.slice().sort(function (a, b) { return a.kurz.localeCompare(b.kurz); }).map(function (k) {
        var fehlt = ['name1', 'strasse', 'ort', 'mail', 'uid'].filter(function (f) { return !k[f]; });
        return '<button type="button" class="item" data-act="kunde-bearbeiten" data-id="' + k.id + '"><div class="grow"><span class="t">' + h(k.kurz) + (k.aktiv ? '' : ' <span class="chip">inaktiv</span>') + '</span><span class="s">' + h([k.name1, k.strasse, k.ort].filter(Boolean).join(', ')) + (k.mail ? ' · ' + h(k.mail) : '') + ' · Ziel ' + k.ziel + ' Tage</span></div>' + (fehlt.length ? '<span class="chip warn">fehlt: ' + fehlt.map(function (f) { return { name1: 'Name', strasse: 'Straße', ort: 'Ort', mail: 'E-Mail', uid: 'UID' }[f]; }).join(', ') + '</span>' : '') + '</button>';
      }).join('') + '</div></div>';
  }
  APP.A['kunde-bearbeiten'] = function (el) {
    var k = el.dataset.id ? kunde(el.dataset.id) : { kurz: '', ziel: 14, aktiv: true };
    APP.modal({
      title: k.id ? 'Kunde ' + k.kurz : 'Neuer Kunde',
      body: '<div class="grid g2" id="kf"><label class="f">Kurzname (für Listen)<input class="in" name="kurz" value="' + h(k.kurz) + '" autofocus></label>' +
        KD_FELDER.map(function (f) { return '<label class="f">' + f[1] + '<input class="in" name="' + f[0] + '" placeholder="' + h(f[2]) + '" value="' + h(k[f[0]] === undefined || k[f[0]] === null ? '' : k[f[0]]) + '"></label>'; }).join('') +
        '<label class="f" style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="aktiv"' + (k.aktiv !== false ? ' checked' : '') + '> aktiv</label></div>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" data-act="kunde-speichern" data-id="' + (k.id || '') + '">Speichern</button>'
    });
  };
  APP.A['kunde-speichern'] = function (el) {
    var v = APP.formDaten(document.getElementById('kf'));
    if (!v.kurz.trim()) { APP.toast('Bitte einen Kurznamen eintragen.', { bad: true }); return; }
    var row = { kurz: v.kurz.trim(), name1: v.name1, name2: v.name2, strasse: v.strasse, ort: v.ort, mail: v.mail.trim(), bestellnr: v.bestellnr, ansprech: v.ansprech, uid: v.uid.replace(/\s/g, '').toUpperCase(), ziel: Number(v.ziel) || 14, aktiv: !!v.aktiv };
    APP.lauf(el, function () { return (el.dataset.id ? APP.upd('kunden', { id: el.dataset.id }, row) : APP.ins('kunden', [row])).then(function () { APP.schliessen(); APP.ok('Kunde gespeichert.'); APP.render(); }); });
  };

  /* ---------- Rechnung schreiben ---------- */
  /* Schulung: mehrere Termine (Datum + Ort) und mehrere Reisestrecken (Strecke + km).
     Alte Entwürfe hatten je ein Textfeld „termine“, „strecke“, „km“ – die werden übernommen. */
  function leer(x) { return !String(x || '').trim(); }
  function alteTermine(s) {
    return String(s || '').split(/\s*[;\n]\s*/).filter(function (x) { return x.trim(); }).map(function (x) {
      var m = x.match(/^(\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{2,4})?)\s*[,:–-]?\s*(.*)$/);
      if (m) return { datum: m[1].trim(), ort: m[2].trim() };
      var k = x.indexOf(',');
      return k > 0 ? { datum: x.slice(0, k).trim(), ort: x.slice(k + 1).trim() } : { datum: '', ort: x.trim() };
    });
  }
  function schulungFelder(f) {
    if (!Array.isArray(f.terminListe)) f.terminListe = alteTermine(f.termine);
    if (!f.terminListe.length) f.terminListe.push({ datum: '', ort: '' });
    if (!Array.isArray(f.strecken)) { f.strecken = !leer(f.strecke) || kmZahl(f.km) > 0 ? [{ strecke: f.strecke || '', km: f.km || '' }] : []; f.strecke = ''; f.km = ''; }
    if (!f.strecken.length) f.strecken.push({ strecke: '', km: '' });
    if (f.naechte === undefined) f.naechte = '';
    if (f.trainer === undefined) f.trainer = '';
    return f;
  }
  /* CSO: Leistungen als Zeilen (Datum, Tätigkeit, Personentage) */
  function csoFelder(f) {
    if (!Array.isArray(f.leistungListe)) f.leistungListe = [];
    if (!f.leistungListe.length) f.leistungListe.push({ datum: '', text: '', pt: '' });
    return f;
  }
  function leistungenDa(f) { return (f.leistungListe || []).filter(function (x) { return !leer(x.datum) || !leer(x.text) || !leer(x.pt); }); }
  function ptText(x) { var n = L.parse(x); return isFinite(n) && n > 0 ? String(n).replace('.', ',') : ''; }
  function leistungenText(f) {
    var l = leistungenDa(f);
    return l.length ? '\n' + l.map(function (x) { var pt = ptText(x.pt); return [String(x.datum || '').trim(), String(x.text || '').trim()].filter(Boolean).join(' – ') + (pt ? ' (' + pt + ' PT)' : ''); }).join('\n') : '';
  }
  function ptSumme(f) { return L.r2(leistungenDa(f).reduce(function (n, x) { var v = L.parse(x.pt); return n + (isFinite(v) && v > 0 ? v : 0); }, 0)); }
  function kmZahl(x) { return L.parse(String(x || '').replace(/km/i, '')); }
  function termineDa(f) { return (f.terminListe || []).filter(function (t) { return !leer(t.datum) || !leer(t.ort); }); }
  function termineText(f) {
    var t = termineDa(f);
    return t.length ? '\n' + t.map(function (x) { return [String(x.datum || '').trim(), String(x.ort || '').trim()].filter(Boolean).join(', '); }).join('\n') : '';
  }
  /* Positionstext aus der Vorlage: Termine stehen untereinander, jeder in einer eigenen Zeile */
  function ausVorlage(text, felder) { return R.fuellen(text, felder).replace(/: \n/g, ':\n'); }
  function neuerEntwurf(vid) {
    var v = vorlage(vid) || { id: 'frei', positionen: [{ text: '', menge: 1, preis: 0 }] };
    var k = v.kunde ? D.kunden.find(function (x) { return x.kurz === v.kunde; }) : null;
    var vm = vormonat(L.heute());
    var st = {
      id: null, vorlage: v.id, kunde_id: k ? k.id : null, datum: L.datum(L.heute()), kd: kdAusKunde(k), mengeLabel: v.mengeLabel || 'Menge',
      felder: { von: vm.von, bis: vm.bis, zeitraum: vm.zeitraum, termine: '', km: '', strecke: '', leistungszeitraum: v.id === 'frei' ? L.MONATE[vm.monat.monat] + ' ' + vm.monat.jahr : '' },
      positionen: v.positionen.map(function (p) { return { vorlage: p.text, text: '', menge: p.menge, preis: p.preis, manuell: false }; }), notiz: ''
    };
    if (v.id === 'schulung') schulungFelder(st.felder);
    if (v.id === 'cso') csoFelder(st.felder);
    return st;
  }
  function ausAusgang(a) {
    var e = a.empfaenger || kdAusKunde(kunde(a.kunde_id));
    var st = {
      id: a.id, vorlage: a.vorlage || 'frei', kunde_id: a.kunde_id, datum: L.datum(a.datum), kd: Object.assign(kdAusKunde(kunde(a.kunde_id)), e, { ziel: a.ziel }), mengeLabel: (vorlage(a.vorlage) || {}).mengeLabel || 'Menge',
      felder: Object.assign({ von: '', bis: '', zeitraum: '', termine: '', km: '', strecke: '', leistungszeitraum: '' }, (a.empfaenger && a.empfaenger.felder) || {}),
      positionen: (Array.isArray(a.positionen) ? a.positionen : []).map(function (p) {
        var felder = (a.empfaenger && a.empfaenger.felder) || {};
        return { vorlage: p.vorlage || '', text: p.text, menge: p.menge, preis: p.preis !== undefined ? p.preis : p.ep, reise: !!p.reise, art: !!p.art, nacht: !!p.nacht, manuell: !p.vorlage || ausVorlage(p.vorlage, felder) !== p.text };
      }),
      notiz: a.notiz || ''
    };
    if (st.vorlage === 'schulung') {
      schulungFelder(st.felder);
      /* Anzahl Schulungen weicht von der Zahl der Termine ab → wurde von Hand eingetragen, so lassen */
      var nT = termineDa(st.felder).length;
      st.anzahlHand = nT > 0 && st.positionen[0] && !st.positionen[0].art && Number(L.parse(st.positionen[0].menge)) !== nT;
    }
    if (st.vorlage === 'cso') { csoFelder(st.felder); var p0 = st.positionen[0]; st.anzahlHand = !!p0 && ptSumme(st.felder) > 0 && Number(L.parse(p0.menge)) !== ptSumme(st.felder); }
    return st;
  }
  /* Hauptposition der Schulung (Text mit {termine}): bleibt gemerkt, auch wenn sie durch Positionen je Schulungsart ersetzt ist */
  function hauptPosition(st) {
    if (!st._haupt) st._haupt = st.positionen.find(function (p) { return !p.reise && !p.art && !p.nacht && /\{termine\}/.test(p.vorlage || ''); }) || null;
    if (!st._haupt) { var v = vorlage('schulung'), p = v && v.positionen.find(function (x) { return /\{termine\}/.test(x.text); }); if (p) st._haupt = { vorlage: p.text, text: '', menge: 1, preis: p.preis, manuell: false }; }
    return st._haupt;
  }
  function fuellen(st) {
    if (st.vorlage === 'schulung') { schulungFelder(st.felder); st.felder.termine = termineText(st.felder); }
    if (st.vorlage === 'cso') { csoFelder(st.felder); st.felder.leistungen = leistungenText(st.felder); }
    st.positionen.forEach(function (p) { if (!p.manuell) p.text = ausVorlage(p.vorlage, st.felder); });
    var pg = preiseGelten(st);
    if (st.vorlage === 'schulung') {
      var tDa = termineDa(st.felder), nT = tDa.length, haupt = hauptPosition(st);
      var mitArt = !!pg && tDa.some(function (t) { return artVon(pg, t.art); });
      if (haupt && !haupt.manuell) haupt.text = ausVorlage(haupt.vorlage, st.felder);
      if (haupt && nT > 0 && !st.anzahlHand) haupt.menge = nT;
      st.positionen = st.positionen.filter(function (p) { return !p.reise && !p.art && !p.nacht && p !== haupt; });
      /* ab der Preisliste: je Schulungsart eine Position (Anzahl × Preis laut Liste), die Termine darunter */
      var vorn = [];
      if (mitArt) {
        var gruppen = [], idx = {};
        tDa.forEach(function (t) { var a = artVon(pg, t.art); if (!a) return; if (!(a.id in idx)) { idx[a.id] = gruppen.length; gruppen.push({ a: a, t: [] }); } gruppen[idx[a.id]].t.push(t); });
        var intro = haupt ? R.fuellen(String(haupt.vorlage || '').replace(/\s*\{termine\}/, ''), st.felder).trim() : '';
        gruppen.forEach(function (g, i) {
          vorn.push({ art: true, manuell: true, text: (i === 0 && intro ? intro + '\n' : '') + g.a.text + ':\n' + g.t.map(function (x) { return [String(x.datum || '').trim(), String(x.ort || '').trim()].filter(Boolean).join(', '); }).join('\n'), menge: g.t.length, preis: g.a.preis });
        });
      } else if (haupt) vorn.push(haupt);
      var n = mitArt ? nT : Number(L.parse(haupt && haupt.menge)) || 0;
      st.positionen.forEach(function (p) { if (/Administrationspauschale/.test(p.vorlage || p.text)) { p.menge = n; if (pg) p.preis = pg.admin; } });
      /* jede Reisestrecke wird eine eigene Position, direkt nach der Schulung; danach die Nächtigung */
      var kmPreis = pg ? L.n(pg.km) : 0.5;
      st.felder.strecken.forEach(function (r) {
        var km = kmZahl(r.km);
        if (km > 0) vorn.push({ reise: true, manuell: true, text: 'Reisekosten ' + (leer(r.strecke) ? '' : String(r.strecke).trim() + ', ') + String(km).replace('.', ',') + ' km (€ ' + L.fmt(kmPreis) + '/km)', menge: 1, preis: L.r2(km * kmPreis) });
      });
      var nae = L.parse(st.felder.naechte), tr = L.parse(st.felder.trainer);
      if (pg && nae > 0) { tr = tr > 0 ? tr : 1; vorn.push({ nacht: true, manuell: true, text: 'Nächtigungspauschale, ' + String(nae).replace('.', ',') + (nae === 1 ? ' Nacht' : ' Nächte') + ' × ' + String(tr).replace('.', ',') + ' Trainer (€ ' + euro0(pg.naechtigung) + ' je Nacht und Trainer)', menge: L.r2(nae * tr), preis: L.n(pg.naechtigung) }); }
      st.positionen = vorn.concat(st.positionen);
    }
    if (st.vorlage === 'cso' && st.positionen[0]) {
      var pts = ptSumme(st.felder);
      if (pts > 0 && !st.anzahlHand) st.positionen[0].menge = pts;
      if (pg && !st.preisHand) st.positionen[0].preis = pg.pt;
    }
    var lz = st.vorlage === 'frei' && st.felder.leistungszeitraum ? st.felder.leistungszeitraum.trim() : '';
    var pos = st.positionen.map(function (p, i) {
      var t = p.text || '';
      if (lz && i === 0 && t && !/Leistungszeitraum/i.test(t)) t += '\nLeistungszeitraum: **' + lz + '**';
      return { text: t, menge: Number(L.parse(p.menge)) || 0, preis: Number(L.parse(p.preis)) || 0 };
    });
    var s = R.summen(pos);
    st.pos = pos; st.netto = s.netto; st.ust = s.ust; st.brutto = s.brutto;
    return st;
  }
  function fehlendeKd(kd) { return [['name1', 'Name'], ['strasse', 'Straße'], ['ort', 'PLZ und Ort'], ['mail', 'E-Mail'], ['uid', 'UID']].filter(function (x) { return !String(kd[x[0]] || '').trim(); }).map(function (x) { return x[1]; }); }

  function posSig(st) { return st.positionen.map(function (p) { return p.reise ? 'r' : p.art ? 'a' : p.nacht ? 'n' : 'p'; }).join(''); }
  function autoPos(p) { return p.reise || p.art || p.nacht; }
  function posHtml(st) {
    return st.positionen.map(function (p, i) {
      var vorl = /\{/.test(p.vorlage || ''), schulung = st.vorlage === 'schulung';
      var hinweis = autoPos(p) ? '' : !p.manuell && vorl ? '<span class="s">' + (schulung ? 'Die Termine von oben stehen hier automatisch, jeder in einer eigenen Zeile.' : 'Fett gedruckt werden die Angaben oben (Zeitraum).') + '</span>'
        : p.manuell && vorl ? '<div class="s">Von Hand geändert – die Angaben von oben werden hier nicht mehr eingesetzt. <button type="button" class="btn small ghost" data-act="re-pos-vorlage" data-i="' + i + '">Wieder aus der Vorlage</button></div>' : '';
      var cso = st.vorlage === 'cso';
      var mengeL = p.art ? 'Anzahl Schulungen <span class="hint">aus den Terminen</span>' : i === 0 && schulung ? 'Anzahl Schulungen' + (!st.anzahlHand && termineDa(st.felder).length ? ' <span class="hint">= Zahl der Termine</span>' : '') : i === 0 && cso ? 'Personentage' + (!st.anzahlHand && ptSumme(st.felder) > 0 ? ' <span class="hint">= Summe der Leistungen</span>' : '') : p.nacht ? 'Nächte × Trainer' : h(st.mengeLabel || 'Menge');
      var herkunft = p.reise ? ' (aus der Reisestrecke)' : p.art ? ' (Preis laut Preisliste)' : p.nacht ? ' (Nächtigung)' : '';
      return '<div class="card" style="background:#F8F9F6;padding:12px"><label class="f">Position ' + (i + 1) + herkunft + '<textarea class="in" data-re="pos.' + i + '.text" rows="4"' + (autoPos(p) ? ' disabled' : '') + '>' + h(String(p.text || '').replace(/\*\*/g, '')) + '</textarea></label>' + hinweis +
        '<div class="grid"><label class="f">' + mengeL + '<input class="in" inputmode="decimal" data-re="pos.' + i + '.menge" value="' + h(String(p.menge).replace('.', ',')) + '"' + (autoPos(p) || (schulung && i > 0) ? ' disabled' : '') + '></label>' +
        '<label class="f">Einzelpreis netto €<input class="in" inputmode="decimal" data-re="pos.' + i + '.preis" value="' + h(L.fmt(p.preis)) + '"' + (autoPos(p) ? ' disabled' : '') + '></label>' +
        (!autoPos(p) && st.positionen.length > 1 ? '<div style="align-self:end"><button type="button" class="btn small ghost" data-act="re-pos-weg" data-i="' + i + '">Entfernen</button></div>' : '') + '</div></div>';
    }).join('');
  }
  function groesse(t) { if (!t) return; t.style.height = 'auto'; t.style.height = Math.max(84, t.scrollHeight + 2) + 'px'; }

  APP.V.rechnung = {
    titel: 'Rechnung',
    after: function () { APP.$$('#re-pos textarea').forEach(groesse); },
    render: function (arg) {
      var t = String(arg || '').split('/');
      if (t[0] === 'neu') { if (!S.re || S.re._key !== arg) { S.re = neuerEntwurf(t[1]); S.re._key = arg; } }
      else {
        var a = D.ausgang.find(function (x) { return x.id === t[0]; });
        if (!a) return '<div class="card">Rechnung nicht gefunden. <button class="btn" data-go="ausgang">Zurück</button></div>';
        if (!a.entwurf) return ansicht(a);
        if (!S.re || S.re.id !== a.id) { S.re = ausAusgang(a); S.re._key = arg; }
      }
      var st = fuellen(S.re), fe = fehlendeKd(st.kd);
      var kOpts = D.kunden.filter(function (k) { return k.aktiv || k.id === st.kunde_id; }).map(function (k) { return '<option value="' + k.id + '"' + (k.id === st.kunde_id ? ' selected' : '') + '>' + h(k.kurz) + '</option>'; }).join('') + '<option value=""' + (!st.kunde_id ? ' selected' : '') + '>Neuer Kunde …</option>';
      var feld = function (k, l, ph, mode) { return '<label class="f">' + l + '<input class="in" data-re="felder.' + k + '" value="' + h(st.felder[k] || '') + '" placeholder="' + h(ph || '') + '"' + (mode ? ' inputmode="' + mode + '"' : '') + '></label>'; };
      var felder = '';
      if (st.vorlage === 'ifms') felder = feld('von', 'Zeitraum von', 'TT.MM.JJJJ') + feld('bis', 'Zeitraum bis', 'TT.MM.JJJJ');
      else if (st.vorlage === 'oegk') felder = feld('zeitraum', 'Zeitraum', '01. Nov – 30. Nov. 2026');
      else if (st.vorlage === 'schulung') {
        var tl = st.felder.terminListe, sk = st.felder.strecken, pgS = preiseGelten(st);
        var artWahl = function (x, i) {
          if (!pgS) return '';
          var grp = '', opts = '<option value="">Schulungsart wählen …</option>' + pgS.schulungen.map(function (a) {
            var o = (a.gruppe !== grp ? (grp ? '</optgroup>' : '') + '<optgroup label="' + h(a.gruppe) + '">' : '') + '<option value="' + h(a.id) + '"' + (x.art === a.id ? ' selected' : '') + '>' + h(a.text) + ' – € ' + euro0(a.preis) + '</option>'; grp = a.gruppe; return o;
          }).join('') + (grp ? '</optgroup>' : '');
          return '<select class="in" data-re="tl.' + i + '.art" aria-label="Schulungsart Termin ' + (i + 1) + '" style="grid-column:1/-1">' + opts + '</select>';
        };
        felder = '<div class="voll"><div class="f-titel">Termine und Ort <span class="hint">jeder Termin eine Zeile' + (pgS ? ', mit Schulungsart (Preis laut Preisliste)' : '') + '</span></div>' + tl.map(function (x, i) {
          return '<div class="re-zeile t"' + (pgS ? ' style="row-gap:6px"' : '') + '><input class="in" data-re="tl.' + i + '.datum" value="' + h(x.datum || '') + '" placeholder="TT.MM.JJJJ" aria-label="Datum Termin ' + (i + 1) + '"><input class="in" data-re="tl.' + i + '.ort" value="' + h(x.ort || '') + '" placeholder="Ort, z. B. LS Linz oder Online" aria-label="Ort Termin ' + (i + 1) + '">' +
            (tl.length > 1 ? '<button type="button" class="btn small ghost" data-act="re-termin-weg" data-i="' + i + '" aria-label="Termin ' + (i + 1) + ' entfernen">✕</button>' : '<span></span>') + artWahl(x, i) + '</div>';
        }).join('') + '<button type="button" class="btn small" data-act="re-termin-neu">+ Termin</button></div>' +
          (pgS ? '<div class="voll"><div class="f-titel">Nächtigung, wenn erforderlich <span class="hint">€ ' + euro0(pgS.naechtigung) + ' je Nacht und Trainer</span></div><div class="re-zeile k"><input class="in" data-re="felder.naechte" value="' + h(st.felder.naechte || '') + '" placeholder="Nächte" inputmode="decimal" aria-label="Nächte"><input class="in" data-re="felder.trainer" value="' + h(st.felder.trainer || '') + '" placeholder="Trainer (1)" inputmode="decimal" aria-label="Trainer"><span></span></div></div>' : '') +
          '<div class="voll"><div class="f-titel">Reisestrecken, wenn vor Ort <span class="hint">jede Strecke eine Zeile, € 0,50/km</span></div>' + sk.map(function (x, i) {
          return '<div class="re-zeile k"><input class="in" data-re="sk.' + i + '.strecke" value="' + h(x.strecke || '') + '" placeholder="z. B. 03.12. Wien – Linz – Wien" aria-label="Strecke ' + (i + 1) + '"><input class="in" data-re="sk.' + i + '.km" value="' + h(x.km || '') + '" placeholder="km" inputmode="decimal" aria-label="Kilometer Strecke ' + (i + 1) + '">' +
            (sk.length > 1 ? '<button type="button" class="btn small ghost" data-act="re-strecke-weg" data-i="' + i + '" aria-label="Strecke ' + (i + 1) + ' entfernen">✕</button>' : '<span></span>') + '</div>';
        }).join('') + '<button type="button" class="btn small" data-act="re-strecke-neu">+ Strecke</button></div>';
      }
      else if (st.vorlage === 'cso') {
        var ll = st.felder.leistungListe;
        felder = '<div class="span2">' + feld('zeitraum', 'Zeitraum', 'z. B. 01. Jän – 31. Jän. 2027') + '</div>' +
          '<div class="voll"><div class="f-titel">Leistungen <span class="hint">jede Tätigkeit eine Zeile, Personentage (8 Std.) – € ' + euro0((preiseGelten(st) || {}).pt || (st.positionen[0] || {}).preis || 1690) + ' je PT</span></div>' + ll.map(function (x, i) {
            return '<div class="re-zeile t" style="grid-template-columns:110px 1fr 70px auto"><input class="in" data-re="ll.' + i + '.datum" value="' + h(x.datum || '') + '" placeholder="TT.MM.JJJJ" aria-label="Datum Leistung ' + (i + 1) + '"><input class="in" data-re="ll.' + i + '.text" value="' + h(x.text || '') + '" placeholder="Tätigkeit, z. B. Begehung Standort Linz" aria-label="Tätigkeit ' + (i + 1) + '"><input class="in" data-re="ll.' + i + '.pt" value="' + h(x.pt || '') + '" placeholder="PT" inputmode="decimal" aria-label="Personentage ' + (i + 1) + '">' +
              (ll.length > 1 ? '<button type="button" class="btn small ghost" data-act="re-leistung-weg" data-i="' + i + '" aria-label="Leistung ' + (i + 1) + ' entfernen">✕</button>' : '<span></span>') + '</div>';
          }).join('') + '<button type="button" class="btn small" data-act="re-leistung-neu">+ Leistung</button></div>';
      }
      else felder = '<div class="span2">' + feld('leistungszeitraum', 'Leistungszeitraum', 'z. B. November 2026') + '</div>';
      var kdFelder = KD_FELDER.map(function (f) { return '<label class="f">' + f[1] + '<input class="in' + (fe.indexOf({ name1: 'Name', strasse: 'Straße', ort: 'PLZ und Ort', mail: 'E-Mail', uid: 'UID' }[f[0]]) >= 0 ? ' bad' : '') + '" data-re="kd.' + f[0] + '" placeholder="' + h(f[2]) + '" value="' + h(st.kd[f[0]] === undefined ? '' : st.kd[f[0]]) + '"></label>'; }).join('');
      return '<div class="top"><div><h1>' + (st.id ? 'Entwurf' : 'Neue Rechnung') + ' · ' + h((vorlage(st.vorlage) || {}).label || 'Rechnung') + '</h1><div class="s">Die Nummer bekommt die Rechnung erst beim Ausstellen.</div></div><div class="acts"><button type="button" class="btn ghost" data-act="re-abbrechen">Zurück</button></div></div>' +
        '<div class="cols"><div class="wide" style="flex-basis:420px;display:flex;flex-direction:column;gap:14px">' +
        '<div class="card"><div class="grid"><label class="f">Kunde<select class="in" data-re="kunde_id">' + kOpts + '</select></label><label class="f">Rechnungsdatum<input class="in" data-re="datum" value="' + h(st.datum) + '" placeholder="TT.MM.JJJJ"></label>' + felder + '</div></div>' +
        '<div class="card"><div class="head"><h2>Positionen</h2><button type="button" class="btn small" data-act="re-pos-neu">+ Position</button></div><div id="re-pos" data-sig="' + posSig(st) + '">' + posHtml(st) + '</div></div>' +
        '<details class="card"' + (fe.length ? ' open' : '') + '><summary style="cursor:pointer;font-weight:600">Kundendaten' + (fe.length ? ' <span class="chip warn">fehlt: ' + fe.join(', ') + '</span>' : ' <span class="s">(werden beim Kunden gespeichert)</span>') + '</summary><div class="grid g2" style="margin-top:10px">' + kdFelder + '</div></details>' +
        '<label class="f">Interne Notiz (nicht auf der Rechnung)<input class="in" data-re="notiz" value="' + h(st.notiz) + '"></label>' +
        '<div id="re-fehler"></div>' +
        '<div class="chips"><button type="button" class="btn pri" data-act="re-ausstellen">Rechnung ausstellen</button><button type="button" class="btn" data-act="re-entwurf">Als Entwurf speichern</button><button type="button" class="btn" data-act="re-pdf-vorschau">PDF-Vorschau</button>' + (st.id ? '<button type="button" class="btn danger" data-act="re-entwurf-weg">Entwurf löschen</button>' : '') + '</div>' +
        '</div><div class="narrow" style="flex-basis:520px"><div id="inv-vorschau">' + vorschauHtml(st) + '</div></div></div>';
    }
  };
  function vorschauHtml(st) {
    var f = D.einst.firma || {}, kd = st.kd;
    var nr = st.id && D.ausgang.find(function (a) { return a.id === st.id; }) || {};
    var posT = st.pos.map(function (p, i) { return '<tr><td>' + L.p2(i + 1) + '</td><td>' + h(p.text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>') + '</td><td class="rr">' + String(p.menge).replace('.', ',') + '</td><td class="rr">€ ' + L.fmt(p.preis) + '</td><td class="rr">€ ' + L.fmt(p.menge * p.preis) + '</td></tr>'; }).join('');
    return '<div class="inv"><div class="ih"><img src="logo.png" alt="S1 Secure"><div class="adr">' + h(f.ort) + '<br>' + h(f.strasse) + '<br>T: ' + h(f.tel) + '<br>M: ' + h(f.mail) + '</div></div>' +
      '<div style="margin:16px 0 10px"><b>' + h(kd.name1 || '…') + '</b>' + (kd.name2 ? '<br><b>' + h(kd.name2) + '</b>' : '') + '<br>' + h(kd.strasse || '…') + '<br>' + h(kd.ort || '…') + (kd.mail ? '<br>Per E-Mail an: &nbsp; ' + h(kd.mail) : '') + '</div>' +
      '<div style="text-align:right">Seite 1/1</div><p>Wie vereinbart, dürfen wir Ihnen wie folgt in Rechnung stellen:</p>' +
      '<table><tr><td><b>Rechnungsnummer</b></td><td colspan="2"><b>' + h(nr.nr || 'wird beim Ausstellen vergeben') + '</b></td></tr><tr><td><b>Rechnungsdatum</b></td><td colspan="2">' + h(st.datum) + '</td></tr><tr><td><b>Bestellnummer</b></td><td colspan="2"><b>' + h(kd.bestellnr || '') + '</b></td></tr><tr><td><b>Ansprechpartner</b></td><td>' + h(kd.ansprech || '') + '</td><td>' + (kd.uid ? 'Ihre UID Nr.: ' + h(kd.uid) : '') + '</td></tr></table>' +
      '<table><tr><th>Pos:</th><th>Beschreibung</th><th>' + h(st.mengeLabel || 'Menge') + '</th><th>Einzelpreis netto (Euro)</th><th>Gesamtpreis netto (Euro)</th></tr>' + posT +
      '<tr><td colspan="4">Summe (netto)</td><td class="rr">€ ' + L.fmt(st.netto) + '</td></tr><tr><td colspan="4">zzgl. 20% USt</td><td class="rr">€ ' + L.fmt(st.ust) + '</td></tr><tr><td colspan="4"><b>Gesamtbetrag (brutto)</b></td><td class="rr"><b>€ ' + L.fmt(st.brutto) + '</b></td></tr></table>' +
      '<p>Zahlbar (brutto) ohne Abzüge binnen ' + h(kd.ziel || 14) + ' Tagen ab Rechnungserhalt</p><p>Bankverbindung<br>Inhaber: ' + h(f.inhaber) + ' | Bank ' + h(f.bank) + ' | IBAN: ' + (f.iban ? h(f.iban) : '<b style="color:#A0221A">fehlt in den Einstellungen</b>') + ' | BIC: ' + h(f.bic) + '</p></div>';
  }
  /* Eingaben ins Formular übernehmen, ohne die Seite neu aufzubauen */
  function setze(pfad, wert) {
    var st = S.re, p = pfad.split('.');
    if (p[0] === 'pos') { var pos = st.positionen[+p[1]]; if (!pos) return; pos[p[2]] = wert; if (p[2] === 'text') pos.manuell = true; if (pfad === 'pos.0.menge' && (st.vorlage === 'schulung' || st.vorlage === 'cso')) st.anzahlHand = true; if (pfad === 'pos.0.preis' && st.vorlage === 'cso') st.preisHand = true; if (pos === st._haupt && p[2] === 'menge') st.anzahlHand = true; }
    else if (p[0] === 'tl' || p[0] === 'sk' || p[0] === 'll') { var z = (p[0] === 'tl' ? st.felder.terminListe : p[0] === 'sk' ? st.felder.strecken : st.felder.leistungListe)[+p[1]]; if (z) z[p[2]] = wert; if (p[0] === 'll' && p[2] === 'pt') st.anzahlHand = false; }
    else if (p[0] === 'felder') st.felder[p[1]] = wert;
    else if (p[0] === 'kd') st.kd[p[1]] = wert;
    else st[p[0]] = wert;
  }
  var tick = null;
  document.addEventListener('input', function (e) {
    var el = e.target.closest('[data-re]'); if (!el || !S.re) return;
    setze(el.dataset.re, el.value);
    if (el.tagName === 'TEXTAREA') groesse(el);
    clearTimeout(tick);
    tick = setTimeout(function () {
      if (!S.re) return;
      var pgAn = !!preiseGelten(S.re);
      if (S.re._pg !== undefined && S.re._pg !== pgAn) { S.re._pg = pgAn; APP.render(); fokus('datum'); return; }
      S.re._pg = pgAn;
      fuellen(S.re);
      var box = document.getElementById('re-pos');
      if (box && box.dataset.sig !== posSig(S.re)) {
        /* eine Reisestrecke ist dazugekommen oder weggefallen: nur die Positionen neu zeichnen, das Eingabefeld bleibt aktiv */
        box.innerHTML = posHtml(S.re); box.dataset.sig = posSig(S.re);
        APP.$$('#re-pos textarea').forEach(groesse);
      } else {
        APP.$$('#re-pos [data-re]').forEach(function (t) {
          var k = t.dataset.re.split('.'), p = S.re.positionen[+k[1]]; if (!p || document.activeElement === t) return;
          if (k[2] === 'text' && (!p.manuell || autoPos(p))) { t.value = String(p.text || '').replace(/\*\*/g, ''); groesse(t); }
          else if (k[2] === 'menge') t.value = String(p.menge).replace('.', ',');
          else if (k[2] === 'preis') t.value = L.fmt(p.preis);
        });
      }
      var v = document.getElementById('inv-vorschau'); if (v) v.innerHTML = vorschauHtml(S.re);
    }, 150);
  });
  document.addEventListener('change', function (e) {
    var el = e.target.closest('[data-re="kunde_id"]'); if (!el || !S.re) return;
    S.re.kunde_id = el.value || null; S.re.kd = kdAusKunde(kunde(el.value)); APP.render();
  });
  APP.A['re-pos-neu'] = function () { S.re.positionen.push({ vorlage: '', text: '', menge: 1, preis: 0, manuell: true }); APP.render(); };
  APP.A['re-pos-weg'] = function (el) { S.re.positionen.splice(+el.dataset.i, 1); APP.render(); };
  APP.A['re-pos-vorlage'] = function (el) { var p = S.re.positionen[+el.dataset.i]; if (p) p.manuell = false; APP.render(); };
  function fokus(k) { var n = document.querySelector('[data-re="' + k + '"]'); if (n) n.focus(); }
  APP.A['re-termin-neu'] = function () { var l = S.re.felder.terminListe; l.push({ datum: '', ort: '' }); S.re.anzahlHand = false; APP.render(); fokus('tl.' + (l.length - 1) + '.datum'); };
  APP.A['re-termin-weg'] = function (el) { S.re.felder.terminListe.splice(+el.dataset.i, 1); S.re.anzahlHand = false; APP.render(); };
  APP.A['re-strecke-neu'] = function () { var l = S.re.felder.strecken; l.push({ strecke: '', km: '' }); APP.render(); fokus('sk.' + (l.length - 1) + '.strecke'); };
  APP.A['re-strecke-weg'] = function (el) { S.re.felder.strecken.splice(+el.dataset.i, 1); APP.render(); };
  APP.A['re-leistung-neu'] = function () { var l = S.re.felder.leistungListe; l.push({ datum: '', text: '', pt: '' }); S.re.anzahlHand = false; APP.render(); fokus('ll.' + (l.length - 1) + '.datum'); };
  APP.A['re-leistung-weg'] = function (el) { S.re.felder.leistungListe.splice(+el.dataset.i, 1); S.re.anzahlHand = false; APP.render(); };
  APP.A['re-abbrechen'] = function () { S.re = null; APP.go('ausgang'); };

  function pruefen(st, ausstellen) {
    var e = [];
    var d = L.isoAus(st.datum);
    if (!d) e.push('Bitte das Rechnungsdatum als TT.MM.JJJJ eingeben.');
    if (st.netto <= 0) e.push('Bitte Menge und Preis eintragen.');
    var ohneTermine = st.vorlage === 'schulung' && !termineDa(st.felder).length;
    if (ohneTermine) e.push('Bitte mindestens einen Termin mit Datum und Ort eintragen.');
    var pgP = preiseGelten(st);
    if (st.vorlage === 'schulung' && pgP && !ohneTermine && termineDa(st.felder).some(function (t) { return !artVon(pgP, t.art); })) e.push('Bitte bei jedem Termin die Schulungsart wählen (Preis laut Preisliste ab ' + L.datum(pgP.ab) + ').');
    if (st.vorlage === 'schulung' && pgP && !leer(st.felder.naechte) && !(L.parse(st.felder.naechte) > 0)) e.push('„' + String(st.felder.naechte).trim() + '“ ist keine Zahl der Nächte.');
    if (st.vorlage === 'cso') {
      if (!leistungenDa(st.felder).length) e.push('Bitte mindestens eine Leistung eintragen.');
      leistungenDa(st.felder).forEach(function (x) { if (leer(x.text)) e.push('Bei einer Leistung fehlt die Tätigkeit.'); else if (!ptText(x.pt)) e.push('Bei „' + String(x.text).trim() + '“ fehlen die Personentage.'); });
    }
    if (st.vorlage === 'schulung') st.felder.strecken.forEach(function (r) {
      if (!leer(r.km) && !(kmZahl(r.km) > 0)) e.push('„' + String(r.km).trim() + '“ ist keine Kilometerzahl.');
      else if (!leer(r.strecke) && !(kmZahl(r.km) > 0)) e.push('Bei der Strecke „' + String(r.strecke).trim() + '“ fehlen die Kilometer.');
    });
    if (!ohneTermine && st.pos.some(function (p) { return !String(p.text).trim() || /…/.test(p.text); })) e.push('Bitte alle Positionen und Felder (Zeitraum, Termine) ausfüllen.');
    if (!st.kd.name1.trim() || !st.kd.strasse.trim() || !st.kd.ort.trim()) e.push('Bitte Name und Adresse des Kunden ausfüllen.');
    if (st.brutto > 10000 && !/^[A-Z]{2}[0-9A-Z]{8,12}$/.test(String(st.kd.uid).replace(/\s/g, '').toUpperCase())) e.push('Über 10.000 € brutto braucht die Rechnung die UID des Kunden.');
    if (ausstellen && !(D.einst.firma || {}).iban) e.push('In den Einstellungen fehlt noch deine IBAN für die Bankverbindung.');
    if (ausstellen && d && L.tageBis(d) > 31) e.push('Das Rechnungsdatum liegt mehr als einen Monat in der Zukunft.');
    var box = document.getElementById('re-fehler');
    if (box) box.innerHTML = e.length ? '<div class="note bad">' + e.map(h).join('<br>') + '</div>' : '';
    return e.length === 0 ? d : null;
  }
  function speichernEntwurf(st, d) {
    var k = kunde(st.kunde_id);
    var kd = Object.assign({}, st.kd); kd.uid = String(kd.uid || '').replace(/\s/g, '').toUpperCase(); kd.mail = String(kd.mail || '').trim();
    var row = {
      jahr: +d.slice(0, 4), datum: d, kunde_id: st.kunde_id, kunde: k ? k.kurz : (kd.name1 || 'Kunde'), vorlage: st.vorlage,
      empfaenger: { name1: kd.name1, name2: kd.name2, name2Bold: true, strasse: kd.strasse, ort: kd.ort, mail: kd.mail, bestellnr: kd.bestellnr, ansprech: kd.ansprech, uid: kd.uid, felder: st.felder },
      positionen: st.positionen.map(function (p, i) { return { text: st.pos[i].text, menge: st.pos[i].menge, preis: st.pos[i].preis, vorlage: p.vorlage || null, reise: !!p.reise, art: !!p.art, nacht: !!p.nacht }; }),
      zeitraum: st.vorlage === 'schulung' ? termineDa(st.felder).map(function (x) { return String(x.datum || '').trim(); }).filter(Boolean).join(', ') || null
        : st.felder.zeitraum || (st.felder.von ? st.felder.von + ' – ' + st.felder.bis : st.felder.leistungszeitraum || null),
      netto: st.netto, ust: st.ust, brutto: st.brutto, ziel: Number(st.kd.ziel) || 14, notiz: st.notiz || null, entwurf: true, quelle: 'app'
    };
    /* Kundendaten beim Kunden speichern (neu oder geändert) */
    var kRow = { name1: kd.name1, name2: kd.name2, strasse: kd.strasse, ort: kd.ort, mail: kd.mail, bestellnr: kd.bestellnr, ansprech: kd.ansprech, uid: kd.uid, ziel: Number(kd.ziel) || 14 };
    var kJob;
    if (k) { var anders = Object.keys(kRow).some(function (f) { return String(k[f] || '') !== String(kRow[f] || ''); }); kJob = anders ? APP.upd('kunden', { id: k.id }, kRow) : Promise.resolve(); }
    else kJob = APP.ins('kunden', [Object.assign({ kurz: (kd.name1 || 'Kunde').slice(0, 30), aktiv: true }, kRow)]).then(function (r) { st.kunde_id = r[0].id; row.kunde_id = r[0].id; row.kunde = r[0].kurz; });
    return kJob.then(function () { return st.id ? APP.upd('ausgang', { id: st.id }, row) : APP.ins('ausgang', [row]); }).then(function (r) { st.id = r[0].id; return r[0]; });
  }
  APP.A['re-entwurf'] = function (el) {
    var st = fuellen(S.re), d = pruefen(st, false); if (!d) return;
    APP.lauf(el, function () { return speichernEntwurf(st, d).then(function (a) { APP.ok('Entwurf gespeichert.'); S.re = null; APP.go('rechnung/' + a.id); }); });
  };
  APP.A['re-entwurf-weg'] = function () {
    APP.bestaetigen('Den Entwurf löschen? Er hat noch keine Nummer, es entsteht keine Lücke.', 'Löschen', { danger: true }).then(function (ok) {
      if (!ok) return; return APP.del('ausgang', { id: S.re.id }).then(function () { S.re = null; APP.toast('Entwurf gelöscht.'); APP.go('ausgang'); });
    }).catch(APP.fehler);
  };
  function logo() { return fetch('logo.png').then(function (r) { return r.arrayBuffer(); }).catch(function () { return null; }); }
  function pdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = 'js/lib/pdf-lib.min.js'; s.onload = res; s.onerror = function () { rej(new Error('PDF-Baustein konnte nicht geladen werden.')); }; document.head.appendChild(s); });
  }
  /* Speicherpfad: nur Buchstaben ohne Umlaut, Ziffern, Punkt und Strich (der Speicher lehnt „ÖGK“ ab) */
  function ablagePfad(a) {
    var k = String(a.kunde || 'Kunde').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'Kunde';
    return a.jahr + '/Re_' + String(a.nr).replace(/[^0-9A-Za-z]+/g, '-') + '_' + k + '_' + Date.now().toString(36) + '.pdf';
  }
  function pdfAblegen(a) {
    return pdfBauen(a).then(function (blob) {
      var path = ablagePfad(a);
      return APP.hochladen('rechnungen', path, blob, 'application/pdf').then(function () { return APP.upd('ausgang', { id: a.id }, { datei: path }); }).then(function () { return blob; });
    });
  }
  function pdfBauen(a) {
    var f = D.einst.firma || {};
    return Promise.all([pdfLib(), logo()]).then(function (r) {
      var e = a.empfaenger || {};
      return R.pdf(Object.assign({}, a, { mengeLabel: (vorlage(a.vorlage) || {}).mengeLabel, empfaenger: e }), f, r[1]);
    }).then(function (bytes) { return new Blob([bytes], { type: 'application/pdf' }); });
  }
  APP.rechnungPdf = pdfBauen;
  APP.A['re-pdf-vorschau'] = function (el) {
    var st = fuellen(S.re), d = L.isoAus(st.datum) || L.heute();
    var w = window.open('about:blank', '_blank');
    APP.lauf(el, function () {
      return pdfBauen({ nr: 'Entwurf', datum: d, ziel: st.kd.ziel, positionen: st.pos, netto: st.netto, ust: st.ust, brutto: st.brutto, vorlage: st.vorlage, empfaenger: st.kd }).then(function (b) { var u = URL.createObjectURL(b); if (w) w.location = u; else APP.speichernUnter(b, 'Entwurf.pdf'); });
    });
  };
  APP.A['re-ausstellen'] = function (el) {
    var st = fuellen(S.re), d = pruefen(st, true); if (!d) return;
    APP.bestaetigen('Rechnung an <b>' + h(st.kd.name1) + '</b> über <b>' + L.eur(st.brutto) + '</b> mit Datum ' + L.datum(d) + ' ausstellen? Sie bekommt dann die nächste fortlaufende Nummer und lässt sich nicht mehr löschen, nur stornieren.', 'Ausstellen').then(function (ok) {
      if (!ok) return;
      return APP.lauf(el, function () {
        return speichernEntwurf(st, d).then(function (a) {
          return APP.rpc('rechnung_ausstellen', { p_id: a.id }).then(function () { return APP.sb.from('ausgang').select('*').eq('id', a.id).single(); }).then(function (r) { if (r.error) throw r.error; APP.merge('ausgang', [r.data]); return r.data; });
        }).then(function (a) {
          /* Die Nummer ist jetzt vergeben. Klappt das Ablegen des PDFs nicht, bleibt die Rechnung gültig: Knopf „PDF erstellen“ in der Rechnung */
          return pdfAblegen(a).then(function (blob) { return { a: a, blob: blob }; }, function (err) {
            S.re = null; APP.go('rechnung/' + a.id);
            throw new Error('Rechnung ' + a.nr + ' ist ausgestellt, nur das PDF wurde nicht abgelegt (' + ((err && err.message) || err) + '). Bitte in der Rechnung „PDF erstellen“ tippen.');
          });
        }).then(function (x) {
          S.re = null; APP.ok('Rechnung ' + x.a.nr + ' ausgestellt.');
          APP.go('rechnung/' + x.a.id);
          setTimeout(function () { sendenDialog(D.ausgang.find(function (y) { return y.id === x.a.id; }), x.blob); }, 200);
        });
      });
    });
  };

  /* ---------- Ansicht einer ausgestellten Rechnung ---------- */
  function ansicht(a) {
    var z = zustand(a), bk = D.bank.find(function (b) { return b.ausgang_id === a.id; });
    var pos = (Array.isArray(a.positionen) ? a.positionen : []).map(function (p) { return '<div class="item" style="padding:8px 0"><div class="grow"><span style="white-space:pre-line">' + h(String(p.text || '').replace(/\*\*/g, '')) + '</span></div><span class="amt">' + String(p.menge).replace('.', ',') + ' × ' + L.fmt(p.preis !== undefined ? p.preis : p.ep) + '</span></div>'; }).join('');
    var e = a.empfaenger || {};
    return '<div class="top"><div><h1>Rechnung ' + h(a.nr) + '</h1><div class="chips" style="margin-top:6px"><span class="chip ' + z[1] + '">' + z[0] + '</span>' + (a.gesendet_am ? '<span class="chip">gesendet ' + L.datum(a.gesendet_am) + '</span>' : '') + (a.erinnert_am ? '<span class="chip">erinnert ' + L.datum(a.erinnert_am) + '</span>' : '') + '</div></div><div class="acts"><button type="button" class="btn ghost" data-go="ausgang">Zurück</button></div></div>' +
      '<div class="cols"><div class="wide"><div class="card"><div class="tiles"><div class="tile" style="background:#F8F9F6"><span class="k">' + h(a.kunde) + '</span><span class="v">' + L.eur(a.brutto) + '</span><span class="u">netto ' + L.eur(a.netto) + ' · USt ' + L.eur(a.ust) + '</span></div><div class="tile" style="background:#F8F9F6"><span class="k">Rechnungsdatum</span><span class="v">' + L.datum(a.datum) + '</span><span class="u">Ziel ' + a.ziel + ' Tage · fällig ' + L.datum(L.faelligAm(a)) + '</span></div></div>' +
      (e.name1 ? '<div class="s">' + h([e.name1, e.name2, e.strasse, e.ort].filter(Boolean).join(', ')) + (e.mail ? ' · ' + h(e.mail) : '') + '</div>' : '') +
      (pos ? '<div class="list">' + pos + '</div>' : '') + (a.zeitraum ? '<div class="s">Zeitraum: ' + h(a.zeitraum) + '</div>' : '') +
      (bk ? '<div class="note ok">Zahlung eingelangt am ' + L.datum(bk.datum) + ': ' + L.eur(bk.betrag) + '</div>' : a.bezahlt_betrag !== null && a.bezahlt_betrag !== undefined && !a.bezahlt_am ? '<div class="note">Laut deiner Liste bezahlt; der Kontoauszug bestätigt es, sobald er eingelesen ist.</div>' : '') +
      (a.notiz ? '<div class="note">' + h(a.notiz) + '</div>' : '') +
      '<div class="chips">' + (a.datei ? '<button type="button" class="btn" data-act="re-pdf" data-id="' + a.id + '">PDF öffnen</button><button type="button" class="btn pri" data-act="re-senden" data-id="' + a.id + '">Senden</button>' : (ausApp(a) ? '<button type="button" class="btn pri" data-act="re-pdf-neu" data-id="' + a.id + '">PDF erstellen</button>' : '') + '<button type="button" class="btn" data-act="re-pdf-hoch" data-id="' + a.id + '">PDF hinzufügen</button>') +
      (L.offen(a) ? '<button type="button" class="btn" data-act="re-bezahlt" data-id="' + a.id + '">Bezahlt eintragen</button><button type="button" class="btn' + (L.tageBis(L.faelligAm(a)) < 0 ? ' blue' : '') + '" data-act="re-erinnern" data-id="' + a.id + '">Zahlungserinnerung</button>' : '') +
      (!a.storniert ? '<button type="button" class="btn danger" data-act="re-storno" data-id="' + a.id + '">Stornieren</button>' : '') + '<button type="button" class="btn ghost" data-act="re-notiz" data-id="' + a.id + '">Notiz</button></div>' +
      '</div></div><div class="narrow"><div id="re-pdf-box" class="card" style="padding:8px">' + (a.datei ? '<span class="spin"></span>' : ausApp(a) ? '<div class="empty">Das PDF ist noch nicht abgelegt. „PDF erstellen“ macht es aus den gespeicherten Angaben der Rechnung.</div>' : '<div class="empty">Kein PDF in der App. Bei älteren Rechnungen liegt es in deinem Ordner; du kannst es mit „PDF hinzufügen“ ablegen.</div>') + '</div></div></div>';
  }
  APP.V.rechnung.after = function (arg) {
    var a = D.ausgang.find(function (x) { return x.id === String(arg).split('/')[0]; });
    if (!a || a.entwurf || !a.datei) return;
    APP.dateiUrl('rechnungen', a.datei).then(function (u) { var b = document.getElementById('re-pdf-box'); if (b) b.innerHTML = '<iframe class="vorschau-datei" style="height:640px" src="' + h(u) + '#view=FitH" title="Rechnung ' + h(a.nr) + '"></iframe>'; });
  };
  function ausId(el) { return D.ausgang.find(function (x) { return x.id === el.dataset.id; }); }
  /* in der App geschrieben (nicht aus der alten Liste übernommen) → PDF lässt sich aus den Angaben erstellen */
  function ausApp(a) { return a.quelle === 'app' && !a.storniert && Array.isArray(a.positionen) && a.positionen.length > 0 && !!(a.empfaenger && a.empfaenger.name1); }
  APP.A['re-pdf-neu'] = function (el) {
    var a = ausId(el); if (!a || a.datei) return;
    APP.lauf(el, function () { return pdfAblegen(a).then(function (blob) { APP.ok('PDF für ' + a.nr + ' abgelegt.'); APP.render(); setTimeout(function () { sendenDialog(D.ausgang.find(function (y) { return y.id === a.id; }), blob); }, 200); }); });
  };
  APP.A['re-pdf'] = function (el) { APP.oeffnen('rechnungen', ausId(el).datei); };
  APP.A['re-pdf-hoch'] = function (el) {
    var a = ausId(el), i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf';
    i.onchange = function () {
      if (!i.files.length) return;
      var path = ablagePfad(a);
      APP.hochladen('rechnungen', path, i.files[0], 'application/pdf').then(function () { return APP.upd('ausgang', { id: a.id }, { datei: path }); }).then(function () { APP.ok('PDF abgelegt.'); APP.render(); }).catch(APP.fehler);
    };
    i.click();
  };
  function mailText(a, art) {
    var e = a.empfaenger || {}, f = D.einst.firma || {};
    if (art === 'erinnerung') return 'Sehr geehrte Damen und Herren,\n\nzu meiner Rechnung ' + a.nr + ' vom ' + L.datum(a.datum) + ' über ' + L.eur(a.brutto) + (e.bestellnr ? ' (Bestellnummer ' + e.bestellnr + ')' : '') + ' konnte ich bisher keinen Zahlungseingang feststellen. Ich ersuche um Überweisung bis ' + L.datum(L.plusTage(L.heute(), 10)) + '.\n\nSollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.\n\nMit freundlichen Grüßen\n' + (f.inhaber || '') + '\n' + (f.name || '');
    return 'Sehr geehrte Damen und Herren,\n\nanbei übermittle ich Ihnen meine Rechnung ' + a.nr + ' vom ' + L.datum(a.datum) + ' über ' + L.eur(a.brutto) + (e.bestellnr ? ' (Bestellnummer ' + e.bestellnr + ')' : '') + '.\n\nMit freundlichen Grüßen\n' + (f.inhaber || '') + '\n' + (f.name || '');
  }
  function sendenDialog(a, blob) {
    var e = a.empfaenger || {}, betreff = 'Rechnung ' + a.nr + ' – ' + ((D.einst.firma || {}).name || 'S1 Secure e.U.'), text = mailText(a, 'rechnung');
    var name = 'Rechnung_' + String(a.nr).replace('/', '-') + '_S1-Secure.pdf';
    APP.modal({
      title: 'Rechnung ' + a.nr + ' senden',
      body: '<div class="grid g2"><label class="f">An<input class="in" id="m-an" value="' + h(e.mail || '') + '"></label><label class="f">Betreff<input class="in" id="m-betreff" value="' + h(betreff) + '"></label></div><label class="f">Text<textarea class="in" id="m-text" rows="8">' + h(text) + '</textarea></label>' +
        '<p class="s" style="margin:0">„Teilen“ öffnet am Handy oder unter Windows das Mailprogramm mit dem PDF im Anhang. „Mail vorbereiten“ lädt das PDF herunter und öffnet eine neue Mail; das PDF dort anhängen.</p>',
      foot: '<div class="left"><button type="button" class="btn" id="m-pdf">PDF herunterladen</button></div><button type="button" class="btn" id="m-mail">Mail vorbereiten</button><button type="button" class="btn pri" id="m-teilen">Teilen</button>'
    });
    var holen = function () { return blob ? Promise.resolve(blob) : APP.herunterladen('rechnungen', a.datei).then(function (b) { blob = b; return b; }); };
    var gesendet = function () { return APP.upd('ausgang', { id: a.id }, { gesendet_am: L.heute() }).then(function () { APP.render(); }); };
    document.getElementById('m-pdf').onclick = function () { holen().then(function (b) { APP.speichernUnter(b, name); }).catch(APP.fehler); };
    document.getElementById('m-mail').onclick = function () {
      holen().then(function (b) {
        APP.speichernUnter(b, name);
        location.href = 'mailto:' + encodeURIComponent(document.getElementById('m-an').value) + '?subject=' + encodeURIComponent(document.getElementById('m-betreff').value) + '&body=' + encodeURIComponent(document.getElementById('m-text').value);
        return gesendet();
      }).catch(APP.fehler);
    };
    var t = document.getElementById('m-teilen');
    t.onclick = function () {
      holen().then(function (b) {
        var file = new File([b], name, { type: 'application/pdf' });
        if (!(navigator.canShare && navigator.canShare({ files: [file] }))) { APP.toast('Teilen geht in diesem Browser nicht. Bitte „Mail vorbereiten“ verwenden.', { bad: true }); return; }
        return navigator.share({ files: [file], title: document.getElementById('m-betreff').value, text: document.getElementById('m-text').value }).then(function () { APP.schliessen(); return gesendet(); }, function () {});
      }).catch(APP.fehler);
    };
  }
  APP.A['re-senden'] = function (el) { sendenDialog(ausId(el)); };
  APP.A['re-erinnern'] = function (el) {
    var a = ausId(el), e = a.empfaenger || {}, text = mailText(a, 'erinnerung');
    APP.modal({
      title: 'Zahlungserinnerung ' + a.nr, body: '<label class="f">Text<textarea class="in" id="er-text" rows="10">' + h(text) + '</textarea></label>',
      foot: '<button type="button" class="btn" id="er-kopie">Kopieren</button><button type="button" class="btn pri" id="er-mail">Mail öffnen</button>'
    });
    var fertig = function () { return APP.upd('ausgang', { id: a.id }, { erinnert_am: L.heute() }).then(function () { APP.render(); }); };
    document.getElementById('er-kopie').onclick = function () { navigator.clipboard.writeText(document.getElementById('er-text').value).then(function () { APP.toast('Kopiert.'); return fertig(); }).catch(APP.fehler); };
    document.getElementById('er-mail').onclick = function () { location.href = 'mailto:' + encodeURIComponent(e.mail || '') + '?subject=' + encodeURIComponent('Zahlungserinnerung Rechnung ' + a.nr) + '&body=' + encodeURIComponent(document.getElementById('er-text').value); fertig(); };
  };
  APP.A['re-bezahlt'] = function (el) {
    var a = ausId(el);
    APP.modal({
      title: 'Zahlung ' + a.nr, body: '<p class="s" style="margin:0">Normalerweise trägt die App das aus dem Kontoauszug ein.</p><div class="grid"><label class="f">Eingelangt am<input class="in" id="bz-d" value="' + L.datum(L.heute()) + '"></label><label class="f">Betrag €<input class="in" id="bz-b" inputmode="decimal" value="' + L.fmt(a.brutto) + '"></label></div>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" id="bz-ok">Speichern</button>'
    });
    document.getElementById('bz-ok').onclick = function () {
      var d = L.isoAus(document.getElementById('bz-d').value), b = L.parse(document.getElementById('bz-b').value);
      if (!d || !isFinite(b)) { APP.toast('Bitte Datum und Betrag prüfen.', { bad: true }); return; }
      APP.upd('ausgang', { id: a.id }, { bezahlt_am: d, bezahlt_betrag: L.r2(b) }).then(function () { APP.schliessen(); APP.ok('Zahlung eingetragen.'); APP.render(); }).catch(APP.fehler);
    };
  };
  APP.A['re-storno'] = function (el) {
    var a = ausId(el);
    APP.modal({
      title: 'Rechnung ' + a.nr + ' stornieren', body: '<p style="margin:0">Die Nummer bleibt vergeben und erscheint in der Liste als storniert. Wurde die Rechnung schon verschickt, braucht der Kunde zusätzlich eine Gutschrift bzw. Stornorechnung; das bitte mit CNC abstimmen.</p><label class="f">Grund<input class="in" id="st-grund" autofocus></label>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn danger" id="st-ok">Stornieren</button>'
    });
    document.getElementById('st-ok').onclick = function () {
      var g = document.getElementById('st-grund').value.trim();
      if (!g) { APP.toast('Bitte einen Grund eintragen.', { bad: true }); return; }
      APP.upd('ausgang', { id: a.id }, { storniert: true, notiz: 'Storniert: ' + g + (a.notiz ? ' · ' + a.notiz : '') }).then(function () { APP.schliessen(); APP.toast('Storniert.'); APP.render(); }).catch(APP.fehler);
    };
  };
  APP.A['re-notiz'] = function (el) {
    var a = ausId(el);
    APP.modal({ title: 'Notiz ' + a.nr, body: '<label class="f">Notiz<textarea class="in" id="nz" autofocus>' + h(a.notiz || '') + '</textarea></label>', foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" id="nz-ok">Speichern</button>' });
    document.getElementById('nz-ok').onclick = function () { APP.upd('ausgang', { id: a.id }, { notiz: document.getElementById('nz').value || null }).then(function () { APP.schliessen(); APP.render(); }).catch(APP.fehler); };
  };
})();
