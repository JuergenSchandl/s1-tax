/* S1 Tax · Umsatzsteuer, Steuertermine, Rücklage und Jahresvorschau */
(function () {
  'use strict';
  var APP = window.APP, L = window.L, D = APP.D, S = APP.S, h = APP.h;

  var KZ = [
    ['000', 'Gesamtbetrag der Lieferungen und sonstigen Leistungen (netto)'],
    ['022', 'davon zu versteuern mit 20 % (Bemessungsgrundlage)'],
    ['057', 'Steuerschuld nach § 19 Abs. 1 (Reverse Charge), Steuerbetrag'],
    ['070', 'Innergemeinschaftliche Erwerbe, Gesamtbetrag der Bemessungsgrundlagen'],
    ['ig', ''],
    ['060', 'Gesamtbetrag der Vorsteuern'],
    ['065', 'Vorsteuern aus dem innergemeinschaftlichen Erwerb'],
    ['066', 'Vorsteuern aus Reverse Charge (§ 19 Abs. 1)']
  ];
  /* FinanzOnline nimmt nur Ziffern und Komma: keine Tausenderpunkte */
  function fo(x) { var v = L.r2(x); return (v < 0 ? '-' : '') + Math.abs(v).toFixed(2).replace('.', ','); }
  /* Innergemeinschaftlicher Erwerb: je Steuersatz eine Kennzahl mit der Bemessungsgrundlage (070 = Summe davon) */
  /* Laut U30 und BMF-Prüfregel: KZ 008 + 072 + 073 + 088 + 125 = KZ 070 − 071. Österreichische Sätze; 4,9 % (KZ 125) erst ab 07/2026.
     088 (19 %) gilt nur für Jungholz und Mittelberg und wird hier bewusst nicht vergeben. */
  function igKz(satz, j, m) { return satz === 20 ? '072' : satz === 10 ? '073' : satz === 13 ? '008' : satz === 4.9 && j * 12 + m >= 2026 * 12 + 7 ? '125' : null; }
  function igZeilen(u) {
    var g = {};
    (u.ig || []).forEach(function (b) { var satz = b.steuersatz ? L.n(b.steuersatz) : 20; g[satz] = (g[satz] || 0) + L.n(b.netto); });
    return Object.keys(g).map(Number).sort(function (a, b) { return b - a; }).map(function (satz) {
      var bmg = L.r2(g[satz]), code = igKz(satz, u.jahr, u.monat);
      return [code || '–', 'davon zu versteuern mit ' + String(satz).replace('.', ',') + ' % (Bemessungsgrundlage) <span class="s">· Steuer ' + L.fmt(L.r2(bmg * satz / 100)) + (code ? ' rechnet FinanzOnline' : '') + '</span>', bmg, !code, satz];
    });
  }
  /* Was FinanzOnline ablehnen würde, bevor man es abtippt */
  function formularWarnungen(u) {
    var w = [];
    var nicht20 = (u.umsaetze || []).filter(function (a) { return Math.abs(L.n(a.ust) - L.r2(L.n(a.netto) * 0.2)) > 0.02; });
    if (nicht20.length) w.push('Rechnung ' + nicht20.map(function (a) { return h(a.nr); }).join(', ') + ' hat nicht 20 % Umsatzsteuer. Die App trägt alle Umsätze unter 022 (20 %) ein; FinanzOnline verlangt aber je Steuersatz die eigene Kennzahl bzw. steuerfreie Umsätze gesondert. So nicht abschicken, bitte mit CNC klären.');
    igZeilen(u).filter(function (z) { return z[3]; }).forEach(function (z) {
      w.push('Innergemeinschaftlicher Erwerb mit ' + String(z[4]).replace('.', ',') + ' %: Das ist kein österreichischer Steuersatz für diesen Monat. Beim Erwerb gilt der österreichische Satz (meist 20 %). Bitte den Steuersatz im Beleg korrigieren.');
    });
    var neg = ['000', '022', '057', '060', '065', '066', '070'].filter(function (k) { return u.kz[k] < 0; });
    if (neg.length) w.push('Kennzahl ' + neg.join(', ') + ' ist negativ (z. B. Gutschrift). Laut Ausfüllhilfe U 30a kommt dann 0 in die Kennzahl und der Betrag als Berichtigung in 090 bzw. 067. Bitte mit CNC klären.');
    return w;
  }
  function uvaStatus(u) {
    if (u.bezahlt) return '<span class="chip ok">bezahlt' + (u.zahlung ? ' ' + L.datumKurz(u.zahlung.datum) : '') + '</span>';
    if (u.zahllast <= 0 && u.gemeldet) return '<span class="chip ok">gemeldet</span>';
    if (u.gemeldet) return '<span class="chip blue">gemeldet</span>';
    var t = L.tageBis(u.faellig);
    if (t < 0) return '<span class="chip bad">fällig seit ' + (-t) + ' T.</span>';
    return '<span class="chip">offen</span>';
  }
  APP.V.uva = {
    titel: 'Umsatzsteuer',
    render: function (arg) {
      var x = APP.jm(arg), j = x.jahr, m = x.monat; S.jahr = j; S.monat = m;
      var heute = L.heute(), bisMonat = j < +heute.slice(0, 4) ? 12 : j > +heute.slice(0, 4) ? 0 : +heute.slice(5, 7);
      var rows = '', sum = { k000: 0, ust: 0, k060: 0, k057: 0, zl: 0 };
      for (var i = 1; i <= Math.max(bisMonat, 1); i++) {
        var u = L.uva(D, j, i);
        sum.k000 += u.kz['000']; sum.ust += u.ust; sum.k060 += u.kz['060']; sum.k057 += u.kz['057']; sum.zl += u.zahllast;
        rows += '<tr class="click' + (i === m ? ' neu' : '') + '" data-go="uva/' + j + '-' + i + '"><td>' + L.MONATE[i] + (i === bisMonat ? ' <span class="s">läuft</span>' : '') + '</td><td class="r num">' + L.fmt(u.kz['000']) + '</td><td class="r num hm">' + L.fmt(u.ust) + '</td><td class="r num">' + L.fmt(u.kz['060']) + '</td><td class="r num hm">' + (u.kz['057'] ? L.fmt(u.kz['057']) : '–') + '</td><td class="r num"><b>' + L.fmt(u.zahllast) + '</b></td><td class="num hm">' + L.datum(u.faellig) + '</td><td>' + (i === bisMonat ? '' : uvaStatus(u)) + '</td></tr>';
      }
      var tab = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Monat</th><th class="r">Umsätze netto</th><th class="r hm">USt</th><th class="r">Vorsteuer</th><th class="r hm">RC</th><th class="r">Zahllast</th><th class="hm">fällig</th><th>Status</th></tr></thead><tbody>' + rows +
        '<tr class="sum"><td>Summe</td><td class="r num">' + L.fmt(sum.k000) + '</td><td class="r num hm">' + L.fmt(sum.ust) + '</td><td class="r num">' + L.fmt(sum.k060) + '</td><td class="r num hm">' + L.fmt(sum.k057) + '</td><td class="r num">' + L.fmt(sum.zl) + '</td><td class="hm"></td><td></td></tr></tbody></table></div>';
      return '<div class="top"><div><h1>Umsatzsteuer ' + j + '</h1><div class="s">Istbesteuerung: Umsätze zählen im Monat des Zahlungseingangs, Vorsteuer im Monat der Bezahlung.</div></div><div class="acts">' + APP.jahrWahl('uva', j, '-' + Math.min(m, 12)) + '</div></div>' +
        detail(j, m) + '<div class="card flat"><div class="head"><h2>Alle Monate ' + j + '</h2></div>' + tab + '</div>';
    }
  };
  function detail(j, m) {
    var u = L.uva(D, j, m), mo = L.monat(D, j, m) || {};
    var warn = [];
    var neu = L.gruppen(D.belege, function (b) { return b.jahr === j && b.monat === m && !b.storniert && !b.bestaetigt; }).length;
    var bank = D.bank.filter(function (b) { return b.jahr === j && b.monat === m && b.art === 'offen'; }).length;
    var hatBank = D.bank.some(function (b) { return b.jahr === j && b.monat === m; });
    if (!hatBank) warn.push('Der Kontoauszug für ' + L.MONATE[m] + ' fehlt noch. Ohne ihn fehlen Zahlungseingänge.');
    if (neu) warn.push(neu + ' Beleg(e) noch nicht bestätigt.');
    if (bank) warn.push(bank + ' Bankbuchung(en) ohne Beleg.');
    if (u.unklar.length) warn.push(u.unklar.length + ' Belegzeile(n) unklar, sind vorläufig mitgerechnet.');
    if (u.wartet.length) APP.wartetText(L.gruppen(u.wartet)).forEach(function (t) { warn.push(t); });
    var fw = formularWarnungen(u);
    var zeile = function (code, text, v) {
      return '<span class="code">' + code + '</span><span>' + text + '</span><span class="val">' + fo(v) + '</span><button type="button" class="btn small" data-act="kopieren" data-v="' + fo(v) + '" aria-label="Wert ' + code + ' kopieren">Kopieren</button>';
    };
    var kz = KZ.map(function (k) {
      if (k[0] === 'ig') return u.kz['070'] ? igZeilen(u).map(function (z) { return zeile(z[0], z[1], z[2]); }).join('') : '';
      if (k[0] === '000') return zeile(k[0], k[1] + ' <span class="s">· immer eintragen, auch 0,00</span>', u.kz['000']);
      var v = u.kz[k[0]];
      if (!v && ['057', '070', '065', '066'].indexOf(k[0]) >= 0) return '';
      return zeile(k[0], k[1], v);
    }).join('');
    var gemeldet = u.gemeldet ? '<div class="note ok">Gemeldet am ' + L.datum(u.gemeldet) + (u.gemeldetBetrag !== null ? ' mit ' + L.eur(u.gemeldetBetrag) : '') + (u.gemeldetBetrag !== null && Math.abs(u.gemeldetBetrag - u.zahllast) > 0.005 ? ' · <b>heute berechnet ' + L.eur(u.zahllast) + '</b> (Nachträge seit der Meldung)' : '') + '</div>' : '';
    var bezahlt = u.bezahlt ? '<div class="note ok">Bezahlt' + (u.zahlung ? ' am ' + L.datum(u.zahlung.datum) + ': ' + L.eur(-u.zahlung.betrag) : u.bezahltBetrag !== null ? ': ' + L.eur(u.bezahltBetrag) : '') + (u.bezahltBetrag !== null && Math.abs(u.bezahltBetrag - u.zahllast) > 0.005 && u.zahllast > 0 ? ' · Abweichung zur Berechnung ' + L.eur(u.bezahltBetrag - u.zahllast) : '') + '</div>' : '';
    var liste = function (titel, arr, fn) { return arr.length ? '<h3>' + titel + '</h3><div class="list">' + arr.map(fn).join('') + '</div>' : ''; };
    var bel = function (b) { return '<button type="button" class="item" style="padding:8px 0" data-act="beleg" data-g="' + b.gruppe + '"><div class="grow"><span>' + h(b.lieferant) + ' <span class="s">' + (L.belegNr(b) || 'neu') + ' · ' + h(b.text) + '</span></span></div><span class="amt">' + L.fmt(b.netto) + '</span></button>'; };
    return '<div class="card"><div class="head"><div><h2>UVA ' + L.MONATE[m] + ' ' + j + '</h2><div class="s">fällig am ' + L.datum(u.faellig) + ' · Steuernummer ' + h((D.einst.steuer || {}).stnr || '') + '</div></div>' +
      '<div style="text-align:right"><div class="s">' + (u.zahllast < 0 ? 'Gutschrift' : 'Zahllast') + '</div><div style="font-family:var(--head);font-size:30px;font-weight:600">' + L.eur(Math.abs(u.zahllast)) + '</div></div></div>' +
      (warn.length ? '<div class="note warn">' + warn.join('<br>') + '</div>' : '') + (fw.length ? '<div class="note bad" id="uva-formular"><b>FinanzOnline würde das ablehnen:</b><br>' + fw.join('<br>') + '</div>' : '') + gemeldet + bezahlt + (mo.notiz ? '<div class="note">' + h(mo.notiz) + '</div>' : '') +
      '<p class="s" style="margin:0">So eintragen: FinanzOnline → Eingaben → Anträge → Umsatzsteuervoranmeldung (U30) für ' + L.MONATE[m] + ' ' + j + '.</p>' +
      '<div class="kz">' + kz + '<span class="code">095</span><span><b>' + (u.zahllast < 0 ? 'Überschuss (Gutschrift)' : 'Zahllast') + '</b></span><span class="val"><b>' + fo(u.zahllast) + '</b></span><span></span></div>' +
      '<p class="s" style="margin:4px 0 0">Beträge ohne Tausenderpunkt, so wie FinanzOnline sie annimmt. Leere Kennzahlen in FinanzOnline frei lassen.</p>' +
      (u.kz['057'] ? '<div class="note blue">Reverse Charge: ' + u.rc.length + ' Rechnung(en) ausländischer Firmen ohne österreichische USt. Steuer und Vorsteuer heben sich auf' + (u.kz['057'] !== u.kz['066'] ? ', außer beim Auto (kein Vorsteuerabzug)' : '') + '.</div>' : '') +
      '<div class="chips">' + (u.gemeldet ? '<button type="button" class="btn" data-act="uva-melden" data-j="' + j + '" data-m="' + m + '" data-aus="1">Meldung zurücknehmen</button>' : '<button type="button" class="btn pri" data-act="uva-melden" data-j="' + j + '" data-m="' + m + '">In FinanzOnline gemeldet</button>') +
      (!u.bezahlt && u.zahllast > 0 ? '<button type="button" class="btn" data-act="uva-bezahlt" data-j="' + j + '" data-m="' + m + '">Bezahlt eintragen</button>' : '') + '<button type="button" class="btn ghost" data-go="monat/' + j + '-' + m + '">Belege ansehen</button></div>' +
      liste('Umsätze (bezahlt in ' + L.MONATE[m] + ')', u.umsaetze, function (a) { return '<div class="item" style="padding:8px 0"><div class="grow"><span>Rechnung ' + h(a.nr) + ' · ' + h(a.kunde) + ' <span class="s">bezahlt ' + L.datum(a.bezahlt_am) + '</span></span></div><span class="amt">' + L.fmt(a.netto) + '</span></div>'; }) +
      liste('Reverse Charge', u.rc, bel) + liste('Innergemeinschaftlicher Erwerb', u.ig, bel) + '</div>';
  }
  APP.A.kopieren = function (el) {
    var v = el.dataset.v;
    (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { APP.toast(v + ' kopiert.'); }, function () { APP.toast(v); });
  };
  APP.A['uva-melden'] = function (el) {
    var j = +el.dataset.j, m = +el.dataset.m, u = L.uva(D, j, m), aus = !!el.dataset.aus;
    var patch = aus ? { jahr: j, monat: m, uva_gemeldet_am: null, uva_zahllast: null } : { jahr: j, monat: m, uva_gemeldet_am: L.heute(), uva_zahllast: u.zahllast };
    APP.lauf(el, function () {
      return (L.monat(D, j, m) ? APP.upd('monate', { jahr: j, monat: m }, patch) : APP.ins('monate', [patch])).then(function () { APP.toast(aus ? 'Meldung zurückgenommen.' : 'UVA ' + L.MONATE[m] + ' als gemeldet gespeichert.'); APP.render(); });
    });
  };
  APP.A['uva-bezahlt'] = function (el) {
    var j = +el.dataset.j, m = +el.dataset.m, u = L.uva(D, j, m);
    APP.modal({
      title: 'UVA ' + L.MONATE[m] + ' bezahlt', body: '<p class="s" style="margin:0">Normalerweise erkennt die App die Zahlung im Kontoauszug („U ' + L.p2(m) + '/' + String(j).slice(2) + '“). Hier kannst du sie selbst eintragen.</p><div class="grid"><label class="f">Bezahlt am<input class="in" id="uz-d" value="' + L.datum(L.heute()) + '"></label><label class="f">Betrag €<input class="in" id="uz-b" inputmode="decimal" value="' + L.fmt(u.zahllast) + '"></label></div>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" id="uz-ok">Speichern</button>'
    });
    document.getElementById('uz-ok').onclick = function () {
      var d = L.isoAus(document.getElementById('uz-d').value), b = L.parse(document.getElementById('uz-b').value);
      if (!d || !isFinite(b)) { APP.toast('Bitte Datum und Betrag prüfen.', { bad: true }); return; }
      var patch = { jahr: j, monat: m, uva_bezahlt_am: d, uva_bezahlt: L.r2(b) };
      (L.monat(D, j, m) ? APP.upd('monate', { jahr: j, monat: m }, patch) : APP.ins('monate', [patch])).then(function () { APP.schliessen(); APP.toast('Gespeichert.'); APP.render(); }).catch(APP.fehler);
    };
  };

  /* ---------- Steuern und Termine ---------- */
  APP.V.steuer = {
    titel: 'Steuern und Termine',
    render: function (arg) {
      var j = +(String(arg).match(/^\d{4}/) || [L.heute().slice(0, 4)])[0];
      var r = L.ruecklage(D), st = D.einst.steuer || {}, heute = L.heute();
      var termine = L.termine(D, j);
      var tRows = termine.map(function (t) {
        var d = L.tageBis(t.datum), status;
        if (t.offenNoch) status = '<span class="chip">Monat läuft</span>';
        else if (t.erledigt) status = '<span class="chip ok">' + (t.zahlung ? 'bezahlt ' + L.datumKurz(t.zahlung.datum) : t.manuell ? 'erledigt ' + L.datumKurz(t.manuell.am) + (t.manuell.notiz ? ' · ' + h(t.manuell.notiz) : '') : 'erledigt') + '</span>';
        else if (t.betrag !== null && t.betrag <= 0) status = '<span class="chip blue">Gutschrift</span>';
        else status = d < 0 ? '<span class="chip bad">seit ' + (-d) + ' Tagen fällig</span>' : d <= 14 ? '<span class="chip warn">in ' + d + ' Tagen</span>' : '<span class="chip">offen</span>';
        return '<tr class="click" ' + (t.art === 'uva' ? 'data-go="uva/' + t.jahr + '-' + t.monat + '"' : 'data-act="termin" data-key="' + t.key + '" data-j="' + j + '"') + '><td class="num">' + L.datum(t.datum) + '</td><td>' + h(t.titel) + '</td><td class="r num">' + (t.betrag === null ? '–' : L.fmt(t.betrag)) + '</td><td>' + status + '</td></tr>';
      }).join('');
      var v = L.vorschau(D, j), b = v.bisher, y = v.jahr;
      var zeile = function (k, a, c, fett) { return '<tr' + (fett ? ' class="sum"' : '') + '><td>' + k + '</td><td class="r num">' + L.fmt(a) + '</td><td class="r num">' + L.fmt(c) + '</td></tr>'; };
      var ergebnis = y.differenz < 0 ? 'Voraussichtlich <b>' + L.eurRund(-y.differenz) + ' zurück</b>' : 'Voraussichtlich <b>' + L.eurRund(y.differenz) + ' Nachzahlung</b>';
      var kest = L.kest(D, j), kestSatz = kest && kest.zuViel > 1 ? '<div class="s" style="margin-top:6px">Dazu aus dem Depot: grob geschätzt bis zu <b>' + L.eurRund(kest.zuViel) + '</b> KESt zurück über den Verlustausgleich (laut Steuerreporting, mit CNC klären).</div>' : '';
      return '<div class="top"><div><h1>Steuern und Termine</h1><div class="s">Steuernummer ' + h(st.stnr || '–') + ' · Abgabenkonto-Guthaben ' + L.eur(st.abgabenkonto_guthaben || 0) + (st.abgabenkonto_stand ? ' (Stand ' + L.datum(st.abgabenkonto_stand) + ')' : '') + (function () {
        var gf = L.guthabenFrei(D); if (!gf.verrechnet.length && !gf.zahlungen) return '';
        return ' · seither verrechnet mit ' + gf.verrechnet.map(function (v) { return v.titel + ' ' + L.eur(v.betrag); }).join(', ') + (gf.zahlungen ? ', Zahlungen laut Kontoauszug ' + L.eur(gf.zahlungen) : '') + ' → <b>noch frei ' + L.eur(gf.frei) + '</b>';
      })() + '</div></div><div class="acts">' + APP.jahrWahl('steuer', j) + '<button type="button" class="btn" data-act="steuer-werte">Werte ändern</button></div></div>' +
        '<div class="tiles"><button type="button" class="tile" data-act="kontostand-eintragen" style="text-align:left"><span class="k">Kontostand heute' + (r.heute.geschaetzt ? ' (geschätzt)' : '') + '</span><span class="v">' + L.eur(r.heute.betrag) + '</span><span class="u">' + (r.heute.basis.quelle === 'hand' ? 'eingetragen am ' + L.datum(r.heute.basis.datum) : 'laut Kontoauszug bis ' + L.datum(r.heute.basis.datum)) + (r.heute.geschaetzt ? ' ' + (r.heute.summe >= 0 ? '+ ' : '− ') + L.eur(Math.abs(r.heute.summe)) + ' seither bekannt' : '') + ' · antippen zum Eintragen</span></button>' +
        '<div class="tile"><span class="k">Rücklage für Steuern</span><span class="v">' + L.eur(r.summe) + '</span><span class="u">' + r.posten.length + ' offene Posten in den nächsten Wochen</span></div>' +
        '<div class="tile dark"><span class="k">Frei verfügbar</span><span class="v">' + L.eur(r.frei) + '</span><span class="u">Kontostand heute minus Rücklage</span></div></div>' +
        (r.heute.geschaetzt ? '<div class="note warn">Kontostand geschätzt: ' + (r.heute.basis.quelle === 'hand' ? 'von dir eingetragen am ' : 'Kontoauszug bis ') + L.datum(r.heute.basis.datum) + ' ' + L.eur(r.heute.basis.betrag) + r.heute.bewegungen.map(function (b) { return '<br>' + L.datum(b.datum) + ' ' + h(b.text) + ' ' + (b.betrag >= 0 ? '+' : '−') + ' ' + L.eur(Math.abs(b.betrag)); }).join('') + '<br>Nicht enthalten ist, was die App nicht kennt (z. B. Privatentnahmen, Zahlungen ohne Beleg). Genau wird es mit dem Kontostand aus der N26-App oder dem nächsten Kontoauszug.</div>' : '') +
        '<div class="cols"><div class="wide"><div class="card flat"><div class="head"><h2>Rücklage</h2><span class="s">Stand ' + L.datum(heute) + '</span></div><div class="list">' +
        (r.posten.length ? r.posten.map(function (p) { return '<div class="item"><div class="grow"><span class="t">' + h(p.titel) + '</span><span class="s">fällig ' + L.datum(p.datum) + (p.hinweis ? ' · ' + h(p.hinweis) : '') + '</span></div><span class="amt">' + L.eur(p.betrag) + '</span></div>'; }).join('') : '<div class="empty">Nichts offen.</div>') + '</div></div>' +
        postKarte() +
        '<div class="card flat" style="margin-top:20px"><div class="head"><h2>Termine ' + j + '</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Datum</th><th>Was</th><th class="r">Betrag</th><th>Status</th></tr></thead><tbody>' + tRows + '</tbody></table></div></div></div>' +
        '<div class="narrow">' + ausblickKarte(j) + '<div class="card"><div class="head"><h2>Jahresvorschau ' + j + '</h2></div><div style="font-size:15px">' + ergebnis + ' bei der Einkommensteuer.</div>' + kestSatz +
        '<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th class="r">bisher (' + v.monate + ' Mon.)</th><th class="r">aufs Jahr</th></tr></thead><tbody>' +
        zeile('Erlöse netto', b.erloese, y.erloese) + zeile('Ausgaben netto', -b.ausgaben, -y.ausgaben) + zeile('SVS-Beiträge', -b.svs, -y.svs) + (b.afa || y.afa ? zeile('Abschreibung Anlagen', -b.afa, -y.afa) : '') +
        (y.afaAuto ? zeile('Abschreibung Auto', -b.afaAuto, -y.afaAuto) : '') +
        (y.reisekosten ? zeile('Reisekosten (Tages- und Nächtigungsgeld)', -b.reisekosten, -y.reisekosten) : '') +
        (y.pkwPrivat ? zeile('PKW-Privatanteil ' + L.fmt(y.pkwProzent).replace(/,00$/, '') + ' %', b.pkwPrivat, y.pkwPrivat) : '') +
        zeile('Gewinn', b.gewinn, y.gewinn, true) + zeile('Grundfreibetrag 15 %', -b.gfb, -y.gfb) + (y.weitere ? zeile('Weitere Einkünfte', b.weitere, y.weitere) : '') + zeile('Einkommen', b.einkommen, y.einkommen, true) +
        zeile('Einkommensteuer', b.est, y.est) + zeile('Vorauszahlungen', -b.vz, -y.vz) + zeile('Differenz', b.differenz, y.differenz, true) + '</tbody></table></div>' +
        '<p class="s" style="margin:0">Schätzung mit dem Tarif ' + (L.TARIF[j] ? j : 'des letzten bekannten Jahres') + '. „Aufs Jahr“ rechnet den Monatsschnitt hoch; SVS nicht: da zählen die bezahlten Beiträge' + (v.svsOffen ? ' und die noch offenen Quartale (' + L.eur(v.svsOffen) + ')' : '') + '. Bewirtung zählt zur Hälfte, so viel ist steuerlich absetzbar.' + (y.pkwPrivat ? ' PKW-Privatanteil: ' + L.fmt(y.pkwProzent).replace(/,00$/, '') + ' % von ' + L.eur(y.pkw) + ' PKW-Kosten im Jahr (Treibstoff, Service, Parken, Vignette, Versicherung' + (y.afaAuto ? ', Abschreibung' : '') + ') werden zum Gewinn dazugerechnet, so wie CNC es in der Einnahmen-Ausgaben-Rechnung macht.' : ' PKW-Privatanteil ist noch nicht eingetragen (Werte ändern).') + (y.afaAuto ? '' : ' Abschreibung des Autos: Kaufpreis und Kaufdatum unter „Werte ändern“ eintragen.') + (y.reisekosten ? ' Reisekosten laut deiner Liste' + (v.monate < 12 ? ' (aufs Jahr hochgerechnet, mindestens was schon in der Liste steht)' : '') + '.' : '') +
        ' Ohne ' + (v.reiseListe ? '' : 'Taggelder, ') + (L.n((D.einst.steuer || {}).afa_vorjahre) > 0 ? '' : 'Abschreibung anderer Anlagen aus Vorjahren, ') + 'Abgrenzungen; das macht CNC.</p>' +
        '<div class="chips" style="margin-top:10px"><button type="button" class="btn small" data-go="paket/' + j + '">' + (y.reisekosten ? 'Reisekosten' : 'Reisekosten-Liste hochladen') + ' und Aktien im Jahrespaket</button></div></div></div></div>';
    }
  };
  /* Ausblick auf das nächste Jahr: ESt-Vorauszahlung (gilt bis zum nächsten Bescheid) und SVS-Quartale */
  function ausblickKarte(j) {
    if (j !== APP.ausblickJahr() || j < +L.heute().slice(0, 4)) return '';
    var a = L.ausblick(D, j), vj = a.vorjahr, teile = [];
    var bescheidAlt = a.bescheidJahr !== null && a.bescheidJahr < j;
    teile.push('<p style="margin-top:0"><b>Einkommensteuer-Vorauszahlung ' + j + ': ' + L.eur(a.vzJahr) + '</b> (4 × ' + L.eur(a.vzQuartal) + ')' +
      (a.bescheid ? ' laut Vorauszahlungsbescheid vom ' + L.datum(a.bescheid) + (bescheidAlt ? '. Er gilt „für ' + a.bescheidJahr + ' und Folgejahre“, also auch ' + j + ', bis ein neuer Bescheid kommt.' : '.') : ' laut Steuerwerten.') + '</p>');
    if (bescheidAlt || !a.bescheid) {
      teile.push('<p>Mit dem Einkommensteuerbescheid ' + vj + ' setzt das Finanzamt sie neu fest: Steuer ' + vj + ' laut Jahresvorschau ≈ ' + L.eurRund(a.estVorjahr) + ' plus 4 % → ' +
        (a.vzNeu > 0 ? '<b>voraussichtlich ' + L.eurRund(a.vzNeu) + ' im Jahr</b> (' + L.eurRund(a.vzNeuQuartal) + ' je Quartal)' : '<b>voraussichtlich keine Vorauszahlung mehr</b> (unter 300 € wird keine festgesetzt)') +
        '. Was bis dahin zu viel bezahlt ist, schreibt es gut.' + (a.vzAenderung < -300 ? ' Nicht so lange warten: Antrag auf Herabsetzung für ' + j + ' ist bis 30.09.' + j + ' möglich, am besten über CNC.' : '') + '</p>');
      teile.push('<p>Einkommensteuer ' + vj + ': ' + (a.differenzVorjahr < 0 ? 'voraussichtlich <b>' + L.eurRund(-a.differenzVorjahr) + ' zurück</b>' : 'voraussichtlich <b>' + L.eurRund(a.differenzVorjahr) + ' Nachzahlung</b>') + ' mit dem Bescheid' + (a.vorjahrMonate < 12 ? ' (hochgerechnet aus ' + a.vorjahrMonate + ' Monaten)' : '') + '.</p>');
    }
    var rows = a.svsTermine.map(function (t) {
      var q = t.zahlung ? 'bezahlt' : t.post ? 'laut Vorschreibung' : a.svs && t.geschaetzt === a.svs.text ? 'berechnet' : t.geschaetzt ? 'geschätzt' : 'laut Steuerwerten';
      return '<tr><td class="num">' + L.datum(t.datum) + '</td><td>' + q + '</td><td class="r num">' + L.fmt(t.betrag) + '</td></tr>';
    }).join('');
    teile.push('<p style="margin-bottom:4px"><b>SVS-Beiträge ' + j + ': ' + L.eur(a.svsSumme) + '</b></p><div class="tbl-wrap"><table class="tbl"><tbody>' + rows + '</tbody></table></div>');
    var w = L.SVW[j];
    if (a.svs) teile.push('<p class="s">Nach § 25a GSVG: endgültige Beitragsgrundlage ' + a.svs.basisJahr + ' ' + L.eur(a.svs.bgl) + ' ÷ 12 × ' + String(a.svs.af).replace('.', ',') + ' = vorläufige Beitragsgrundlage ' + L.eur(a.svs.monat) + ' im Monat. Davon Pensionsversicherung 18,5 %, Krankenversicherung 6,8 %, Selbständigenvorsorge 1,53 %, dazu Unfallversicherung ' + L.eur(w.uv) + ' im Monat' + (a.svs.ausgleich ? ' und ' + (a.svs.ausgleich > 0 ? 'Nachzahlung ' : 'Gutschrift ') + L.eur(Math.abs(a.svs.ausgleich)) + ' aus ' + (j - 2) + ', auf vier Quartale verteilt' : '') + '.' + (w.amtlich ? '' : ' Aufwertung, Höchstbeitragsgrundlage und Unfallversicherung ' + j + ' sind noch nicht amtlich kundgemacht.') + '</p>');
    else if (w) teile.push('<div class="note">Geschätzt. Auf den Cent rechnet die App, wenn du unter „Werte ändern“ die endgültige SVS-Beitragsgrundlage ' + (j - 3) + ' einträgst (danach richtet sich ' + j + ').</div>');
    teile.push('<p class="s" style="margin-bottom:0">Die Beitragsvorschreibung ' + j + ' der SVS (meist Ende Jänner) und neue Bescheide des Finanzamts ersetzen diese Werte, sobald du sie hochlädst.</p>');
    return '<div class="card" style="margin-bottom:20px"><div class="head"><h2>Ausblick ' + j + '</h2><span class="s">Einkommensteuer und SVS</span></div>' + teile.join('') + '</div>';
  }
  /* Steuertermin (ESt-Vorauszahlung, SVS) von Hand als erledigt eintragen, z. B. wenn der Kontoauszug noch fehlt */
  APP.A.termin = function (el) {
    var t = L.termine(D, +el.dataset.j).find(function (x) { return x.key === el.dataset.key; });
    if (!t) return;
    var st = D.einst.steuer || {}, gh = L.n(st.abgabenkonto_guthaben), m = t.manuell || {};
    var vorschlag = t.art === 'est' && gh > 0 ? Math.max(0, t.betrag - gh) : t.betrag;
    var body = '<p style="margin:0">' + h(t.titel) + ', fällig am <b>' + L.datum(t.datum) + '</b>, laut Bescheid ' + L.eur(t.betrag) + '.</p>' +
      (t.zahlung ? '<div class="note ok">Im Kontoauszug gefunden: ' + L.datum(t.zahlung.datum) + ' · ' + h(t.zahlung.name) + ' · ' + L.eur(t.zahlung.betrag) + '. Hier ist nichts zu tun.</div>' :
        '<p class="s" style="margin:0">Normalerweise erkennt die App die Zahlung im Kontoauszug. Fehlt der Auszug noch oder wurde mit einem Guthaben verrechnet, trägst du es hier ein.</p>' +
        '<div class="grid"><label class="f">Erledigt am<input class="in" id="te-am" value="' + h(L.datum(m.am || L.heute())) + '" placeholder="TT.MM.JJJJ"></label><label class="f">Bezahlt €<input class="in" id="te-betrag" inputmode="decimal" value="' + L.fmt(m.betrag !== undefined ? m.betrag : vorschlag) + '"></label></div>' +
        '<label class="f">Notiz<input class="in" id="te-notiz" value="' + h(m.notiz || '') + '" placeholder="z. B. überwiesen, mit Guthaben verrechnet"></label>' +
        (t.art === 'est' && gh > 0 && !m.am ? '<label class="f" style="flex-direction:row;gap:8px;align-items:center;font-weight:500"><input type="checkbox" id="te-guthaben" checked> Guthaben am Abgabenkonto (' + L.eur(gh) + ') wurde dafür verrechnet</label>' : ''));
    APP.modal({
      title: t.titel + ' ' + L.datum(t.datum), body: body,
      foot: (t.zahlung ? '' : (m.am ? '<div class="left"><button type="button" class="btn danger" id="te-weg">Zurücknehmen</button></div>' : '') + '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" id="te-ok">Als erledigt speichern</button>') || '<button type="button" class="btn pri" data-act="schliessen">Schließen</button>'
    });
    var ok = document.getElementById('te-ok');
    if (ok) ok.onclick = function () {
      var am = L.isoAus(document.getElementById('te-am').value), betrag = L.parse(document.getElementById('te-betrag').value);
      if (!am || !isFinite(betrag)) { APP.toast('Bitte Datum und Betrag prüfen.', { bad: true }); return; }
      var alle = Object.assign({}, D.einst.termine_erledigt || {});
      var cb = document.getElementById('te-guthaben'), verrechnet = cb && cb.checked ? Math.min(gh, t.betrag) : 0;
      alle[t.key] = { am: am, betrag: L.r2(betrag), notiz: document.getElementById('te-notiz').value.trim() || (verrechnet ? 'mit Guthaben verrechnet' : ''), von: APP.ich(), guthaben: verrechnet || undefined };
      APP.lauf(ok, function () {
        return APP.einstellung('termine_erledigt', alle).then(function () {
          if (verrechnet) { var neu = Object.assign({}, st, { abgabenkonto_guthaben: L.r2(gh - verrechnet), abgabenkonto_stand: am }); return APP.einstellung('steuer', neu); }
        }).then(function () { APP.schliessen(); APP.toast('Als erledigt eingetragen.'); APP.render(); });
      });
    };
    var weg = document.getElementById('te-weg');
    if (weg) weg.onclick = function () {
      var alle = Object.assign({}, D.einst.termine_erledigt || {}), alt = alle[t.key]; delete alle[t.key];
      APP.lauf(weg, function () {
        return APP.einstellung('termine_erledigt', alle).then(function () {
          if (alt && alt.guthaben) { var neu = Object.assign({}, st, { abgabenkonto_guthaben: L.r2(gh + alt.guthaben) }); return APP.einstellung('steuer', neu); }
        }).then(function () { APP.schliessen(); APP.toast('Zurückgenommen.'); APP.render(); });
      });
    };
  };
  /* Post von Finanzamt und SVS: wird beim Hochladen erkannt und hier abgelegt */
  /* ---------- Reisekosten: eigene Excel-Liste (Reisegebühren) ---------- */
  function reiseKarte(j) {
    var r = L.reisen(D, j), info = (D.einst.reiselisten || {})[j] || {};
    var kopf = '<div class="card" id="reisekosten" style="margin-top:20px"><div class="head"><h2>Reisekosten ' + j + '</h2></div>';
    if (!r.anzahl) {
      var keine = D.hinweise && D.hinweise['reise:' + j];
      return kopf + (keine ? '<p class="s" style="margin-top:0">Du hast bestätigt: keine Reisekosten für ' + j + '. <a href="#" data-act="hinweis-zurueck" data-k="reise:' + j + '">Doch welche?</a></p>'
        : '<p class="s" style="margin-top:0">Lade deine Reisegebühren-Liste hoch (Excel mit Datum, Örtlichkeit, Zweck, Tagesgeld, Nächtigungsgeld). Die App übernimmt die Beträge, zählt die Summe in der Jahresvorschau als Ausgabe und legt die Liste unverändert ins Jahrespaket für CNC.</p>') +
        '<div class="chips"><button type="button" class="btn' + (keine ? '' : ' pri') + '" data-act="reise-liste" data-j="' + j + '">Liste hochladen</button>' + (keine ? '' : '<button type="button" class="btn" data-act="hinweis-ok" data-k="reise:' + j + '">Habe keine</button>') + '</div></div>';
    }
    var item = function (t, v, fett) { return '<tr' + (fett ? ' class="sum"' : '') + '><td>' + t + '</td><td class="r num">' + L.eur(v) + '</td></tr>'; };
    return kopf + '<div class="tbl-wrap"><table class="tbl"><tbody>' + item('Tagesgeld', r.tagesgeld) + item('Nächtigungsgeld', r.naechtigung) + (r.ausland ? item('Ausland', r.ausland) : '') + item('Zusammen', r.summe, true) + '</tbody></table></div>' +
      '<p class="s">' + r.tage + ' Reisetage' + (r.anzahl !== r.tage ? ' (' + r.anzahl + ' Zeilen)' : '') + (info.name ? ' · „' + h(info.name) + '“' : '') + (info.am ? ' vom ' + L.datum(info.am) : '') + '. Zählt als Ausgabe in der Jahresvorschau und kommt ins Jahrespaket.</p>' +
      '<div class="chips"><button type="button" class="btn small" data-act="reise-zeilen" data-j="' + j + '">Zeilen ansehen</button>' +
      (info.datei ? '<button type="button" class="btn small" data-act="reise-datei" data-j="' + j + '">Liste herunterladen</button>' : '') +
      '<button type="button" class="btn small" data-act="reise-liste" data-j="' + j + '">Neue Version hochladen</button></div></div>';
  }
  APP.reiseKarte = reiseKarte;
  APP.A['reise-liste'] = function (el) {
    var j = +el.dataset.j, i = document.createElement('input');
    i.type = 'file'; i.accept = '.xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    i.onchange = function () {
      var f = i.files && i.files[0]; if (!f) return;
      if (/\.xls$/i.test(f.name)) { APP.fehler(new Error('„' + f.name + '“ ist im alten Excel-Format (.xls). Bitte in Excel als .xlsx speichern und noch einmal hochladen.')); return; }
      APP.modal({ title: 'Reisekosten ' + j, body: '<p><span class="spin"></span> ' + h(f.name) + ' wird gelesen …</p>' });
      APP.xlsxLesen(f).then(function (bl) {
        var res = L.reiseListe(bl, j);
        if (!res) throw new Error('In „' + f.name + '“ steht keine Kopfzeile mit „Datum“ und „Tagesgeld“. Ist das die Reisegebühren-Liste?');
        S.reiseNeu = { j: j, datei: f, res: res };
        var alt = L.reisen(D, j), info = (D.einst.reiselisten || {})[j] || {};
        var z = function (k, v) { return '<tr><td>' + k + '</td><td class="r num">' + L.eur(v) + '</td></tr>'; };
        var body = '<p style="margin-top:0">Aus „' + h(f.name) + '“' + (res.blatt ? ' (Blatt „' + h(res.blatt) + '“)' : '') + ': <b>' + res.tage + ' Reisetage</b> ' + j + (res.zeilen.length !== res.tage ? ' in ' + res.zeilen.length + ' Zeilen' : '') + '.</p>' +
          '<div class="tbl-wrap"><table class="tbl"><tbody>' + z('Tagesgeld', res.tagesgeld) + z('Nächtigungsgeld', res.naechtigung) + (res.ausland ? z('Ausland', res.ausland) : '') + '<tr class="sum"><td>Zusammen</td><td class="r num">' + L.eur(res.summe) + '</td></tr></tbody></table></div>' +
          (res.summeStimmt ? '<p class="s">✓ Die Summenzeile der Liste stimmt mit den einzelnen Zeilen überein.</p>' : '') +
          (res.fehler.length ? '<div class="card" style="background:#FDECEA;padding:12px"><b>Diese Zeilen kann die App nicht lesen und übernimmt sie nicht:</b><ul style="margin:6px 0 0 18px;padding:0">' + res.fehler.slice(0, 12).map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + (res.fehler.length > 12 ? '<li>… und ' + (res.fehler.length - 12) + ' weitere</li>' : '') + '</ul></div>' : '') +
          (res.hinweise.length ? '<div class="card" style="background:#FFF4E0;padding:12px">' + res.hinweise.map(function (x) { return '<p style="margin:0 0 4px">' + h(x) + '</p>'; }).join('') + '</div>' : '') +
          (alt.anzahl ? '<p class="s">Ersetzt die bisherige Liste' + (info.name ? ' „' + h(info.name) + '“' : '') + (info.am ? ' vom ' + L.datum(info.am) : '') + ' (' + alt.tage + ' Reisetage, ' + L.eur(alt.summe) + '). Die alten Zeilen bleiben im Protokoll.</p>' : '');
        APP.modal({
          title: 'Reisekosten ' + j + ' übernehmen', body: body,
          foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button>' + (res.zeilen.length ? '<button type="button" class="btn pri" data-act="reise-liste-ok" data-busy="Wird übernommen">' + (res.fehler.length ? 'Ohne diese Zeilen übernehmen' : 'Übernehmen') + '</button>' : '')
        });
      }).catch(function (e) { APP.schliessen(); APP.fehler(e); });
    };
    i.click();
  };
  APP.A['reise-liste-ok'] = function (el) {
    var x = S.reiseNeu; if (!x) return;
    APP.lauf(el, function () {
      var j = x.j, f = x.datei, res = x.res, pfad = 'reisen/' + j + '/' + APP.uuid() + (/\.xlsm$/i.test(f.name) ? '.xlsm' : '.xlsx');
      var alt = (D.reisen || []).filter(function (r) { return r.jahr === j && !r.storniert; }).map(function (r) { return r.id; });
      var rows = res.zeilen.map(function (z) {
        return { jahr: +z.datum.slice(0, 4), monat: +z.datum.slice(5, 7), datum: z.datum, ort: z.ort, zweck: z.zweck || '', tagesgeld: z.tagesgeld, naechtigung: z.naechtigung, ausland: z.ausland, quelle: 'liste', datei: pfad };
      });
      /* erst die Datei, dann die neuen Zeilen, zuletzt die alten stornieren: so fehlt nie etwas */
      return APP.hochladen('belege', pfad, f, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .then(function () { return APP.ins('reisen', rows); })
        .then(function () { return alt.length ? APP.upd('reisen', { id: alt }, { storniert: true, storno_grund: 'durch neue Liste ersetzt: ' + f.name }) : null; })
        .then(function () {
          var rl = Object.assign({}, D.einst.reiselisten || {});
          rl[j] = { datei: pfad, name: f.name, am: L.heute(), von: APP.ich(), tage: res.tage, summe: res.summe };
          return APP.einstellung('reiselisten', rl);
        })
        .then(function () { S.reiseNeu = null; APP.schliessen(); APP.ok('Reisekosten ' + j + ' übernommen: ' + res.tage + ' Reisetage, ' + L.eur(res.summe) + '.'); APP.render(); });
    });
  };
  APP.A['reise-zeilen'] = function (el) {
    var j = +el.dataset.j, r = L.reisen(D, j);
    APP.modal({
      title: 'Reisekosten ' + j, wide: true,
      body: '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Datum</th><th>Örtlichkeit</th><th>Zweck</th><th class="r">Tagesgeld</th><th class="r">Nächtigung</th>' + (r.ausland ? '<th class="r">Ausland</th>' : '') + '</tr></thead><tbody>' +
        r.liste.map(function (x) { return '<tr><td class="num">' + L.datum(x.datum) + '</td><td>' + h(x.ort) + '</td><td>' + h(x.zweck || '') + '</td><td class="r num">' + (x.tagesgeld ? L.fmt(x.tagesgeld) : '') + '</td><td class="r num">' + (x.naechtigung ? L.fmt(x.naechtigung) : '') + '</td>' + (r.ausland ? '<td class="r num">' + (x.ausland ? L.fmt(x.ausland) : '') + '</td>' : '') + '</tr>'; }).join('') +
        '<tr class="sum"><td colspan="3">Summe</td><td class="r num">' + L.fmt(r.tagesgeld) + '</td><td class="r num">' + L.fmt(r.naechtigung) + '</td>' + (r.ausland ? '<td class="r num">' + L.fmt(r.ausland) + '</td>' : '') + '</tr></tbody></table></div>'
    });
  };
  APP.A['reise-datei'] = function (el) {
    var j = +el.dataset.j, info = (D.einst.reiselisten || {})[j];
    if (!info || !info.datei) return;
    APP.lauf(el, function () { return APP.herunterladen('belege', info.datei).then(function (b) { APP.speichernUnter(b, info.name || ('Reisekosten-' + j + '.xlsx')); }); });
  };

  function postKarte() {
    var gesehen = {};
    var liste = (D.einst.unterlagen || []).filter(function (u) { if (u.art !== 'behoerde' || gesehen[u.pfad]) return false; gesehen[u.pfad] = 1; return true; })
      .sort(function (a, b) { return String(b.datum || b.am).localeCompare(String(a.datum || a.am)); });
    var zeig = S.allePost ? liste : liste.slice(0, 6);
    return '<div class="card flat" style="margin-top:20px"><div class="head"><h2>Post von Finanzamt und SVS</h2>' + (liste.length > 6 && !S.allePost ? '<button type="button" class="btn small ghost" data-act="post-alle">alle ' + liste.length + '</button>' : '') + '</div>' +
      (zeig.length ? '<div class="list">' + zeig.map(function (u) {
        var i = u.info || {}, z = i.naechste_zahlung;
        return '<div class="item"><div class="grow"><span class="t">' + h(u.titel || u.name) + '</span><span class="s">' + h(u.stelle || '') + (u.datum ? ' · ' + L.datum(u.datum) : '') + (z ? ' · ' + L.eur(z.betrag) + ' fällig ' + L.datum(z.faellig) : '') + (i.abgabenkonto ? ' · Abgabenkonto ' + (i.abgabenkonto.guthaben ? 'Guthaben ' + L.eur(i.abgabenkonto.betrag) : 'Rückstand ' + L.eur(i.abgabenkonto.betrag)) : '') + '</span></div>' +
          '<button type="button" class="btn small" data-act="datei-oeffnen" data-p="' + h(u.pfad) + '">Öffnen</button></div>';
      }).join('') + '</div>' : '<div class="empty">Bescheide und Benachrichtigungen von Finanzamt und SVS einfach wie einen Beleg hochladen. Die App erkennt sie, legt sie hier ab und übernimmt Vorauszahlungen und Guthaben.</div>') + '</div>';
  }
  APP.A['post-alle'] = function () { S.allePost = true; APP.render(); };
  APP.A['kontostand-eintragen'] = function () {
    var kh = L.kontostandHeute(D), hand = D.einst.kontostand_aktuell || {};
    APP.modal({
      title: 'Kontostand eintragen',
      body: '<p class="s" style="margin-top:0">Aktueller Kontostand aus der N26-App. Die App rechnet damit, bis ein neuerer Kontoauszug eingelesen ist.' + (kh.geschaetzt ? ' Geschätzt sind es gerade ' + L.eur(kh.betrag) + '.' : '') + '</p>' +
        '<label class="f">Kontostand €<input class="in" id="ks-betrag" inputmode="decimal" value="' + h(hand.betrag !== undefined && hand.datum === L.heute() ? L.fmt(hand.betrag) : '') + '" placeholder="0,00"></label>' +
        '<label class="f">Stand vom<input class="in" type="date" id="ks-datum" value="' + h(L.heute()) + '"></label>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" id="ks-save">Speichern</button>'
    });
    document.getElementById('ks-save').onclick = function () {
      var b = L.parse(document.getElementById('ks-betrag').value), d = document.getElementById('ks-datum').value;
      if (!isFinite(b) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d > L.heute()) { APP.toast('Bitte Betrag und ein Datum bis heute eintragen.', { bad: true }); return; }
      var alt = L.kontostandHeute(D);
      APP.einstellung('kontostand_aktuell', { betrag: L.r2(b), datum: d, am: new Date().toISOString(), von: APP.ich() }).then(function () {
        APP.schliessen();
        var diff = alt.geschaetzt && d === L.heute() ? L.r2(b - alt.betrag) : 0;
        APP.ok('Kontostand ' + L.eur(b) + ' vom ' + L.datum(d) + ' gespeichert.' + (Math.abs(diff) >= 1 ? ' Die Schätzung lag um ' + L.eur(Math.abs(diff)) + (diff > 0 ? ' darunter' : ' darüber') + ' (Zahlungen, die die App nicht kannte).' : ''));
        APP.render();
      }).catch(APP.fehler);
    };
  };
  APP.A['steuer-werte'] = function () {
    var st = D.einst.steuer || {}, f = function (k, l, hint) { return '<label class="f">' + l + '<input class="in" name="' + k + '" value="' + h(st[k] === undefined || st[k] === null ? '' : (typeof st[k] === 'number' ? L.fmt(st[k]) : st[k])) + '">' + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>'; };
    APP.modal({
      title: 'Steuerwerte', body: '<div class="grid g2" id="sw">' + f('stnr', 'Steuernummer') + f('est_vz_jahr', 'ESt-Vorauszahlung im Jahr €', 'laut letztem Bescheid') + f('est_vz_quartal', 'davon je Quartal €') + f('svs_quartal', 'SVS-Beitrag je Quartal €') +
        (function () {
          var y = APP.ausblickJahr(), bgl = (st.svs_bgl || {})[y - 3], aus = (st.svs_ausgleich || {})[y], wert = function (v) { return v === undefined || v === null ? '' : L.fmt(v); };
          return '<label class="f">SVS: endgültige Beitragsgrundlage ' + (y - 3) + ' (Jahr) €<input class="in" name="svs_bgl_basis" value="' + h(wert(bgl)) + '"><span class="hint">für die SVS-Beiträge ' + y + ' (§ 25a GSVG). Steht auf dem SVS-Kontoauszug bzw. der Berichtigung ' + (y - 3) + '; sonst Einkünfte aus Gewerbebetrieb laut ESt-Bescheid ' + (y - 3) + ' plus die für ' + (y - 3) + ' vorgeschriebenen PV- und KV-Beiträge</span></label>' +
            '<label class="f">SVS: Nachzahlung (+) / Gutschrift (−) ' + y + ' gesamt €<input class="in" name="svs_ausgleich_jahr" value="' + h(wert(aus)) + '"><span class="hint">aus der endgültigen Abrechnung von ' + (y - 2) + '; die App verteilt sie auf die vier Quartale</span></label>';
        })() +
        f('abgabenkonto_guthaben', 'Guthaben am Abgabenkonto €') + '<label class="f">Stand des Abgabenkontos<input class="in" name="abgabenkonto_stand" value="' + h(L.datum(st.abgabenkonto_stand || '')) + '" placeholder="TT.MM.JJJJ"></label>' + f('weitere_einkuenfte', 'Weitere Einkünfte im Jahr €', 'z. B. Gehalt; für die Jahresvorschau') + f('pkw_privat', 'PKW-Privatanteil %', 'private Fahrten; wird für die Jahresvorschau zum Gewinn dazugerechnet') +
        f('pkw_kaufpreis', 'Auto: Kaufpreis brutto €', 'für die Abschreibung; zählt höchstens bis 40.000 €') + '<label class="f">Auto: Kaufdatum<input class="in" name="pkw_kaufdatum" value="' + h(L.datum(st.pkw_kaufdatum || '')) + '" placeholder="TT.MM.JJJJ"></label>' +
        f('pkw_nd', 'Auto: Nutzungsdauer Jahre', 'neu 8 Jahre; gebraucht 8 minus Alter, so wie CNC es ansetzt') +
        f('pkw_afa_jahr', 'Auto: Abschreibung im Jahr € (laut CNC)', 'wenn bekannt; geht vor der Rechnung aus Kaufpreis und Datum') +
        f('afa_vorjahre', 'Abschreibung anderer Anlagen aus Vorjahren €', 'laut Anlagenverzeichnis der CNC, z. B. Computer und Handys') + '</div>',
      foot: '<button type="button" class="btn" data-act="schliessen">Abbrechen</button><button type="button" class="btn pri" data-act="steuer-speichern">Speichern</button>'
    });
  };
  APP.A['steuer-speichern'] = function (el) {
    var v = APP.formDaten(document.getElementById('sw')), st = Object.assign({}, D.einst.steuer || {});
    ['est_vz_jahr', 'est_vz_quartal', 'svs_quartal', 'abgabenkonto_guthaben', 'weitere_einkuenfte', 'pkw_privat', 'pkw_kaufpreis', 'pkw_nd', 'pkw_afa_jahr', 'afa_vorjahre'].forEach(function (k) { var n = L.parse(v[k]); st[k] = isFinite(n) ? n : 0; });
    (function () {
      var y = APP.ausblickJahr(), b = L.parse(v.svs_bgl_basis), a = L.parse(v.svs_ausgleich_jahr);
      st.svs_bgl = Object.assign({}, st.svs_bgl || {}); st.svs_ausgleich = Object.assign({}, st.svs_ausgleich || {});
      if (isFinite(b) && b > 0) st.svs_bgl[y - 3] = L.r2(b); else delete st.svs_bgl[y - 3];
      if (isFinite(a) && a !== 0) st.svs_ausgleich[y] = L.r2(a); else delete st.svs_ausgleich[y];
    })();
    st.stnr = v.stnr; st.abgabenkonto_stand = L.isoAus(v.abgabenkonto_stand) || st.abgabenkonto_stand;
    st.pkw_kaufdatum = v.pkw_kaufdatum ? (L.isoAus(v.pkw_kaufdatum) || st.pkw_kaufdatum || null) : null;
    APP.lauf(el, function () { return APP.einstellung('steuer', st).then(function () { APP.schliessen(); APP.toast('Gespeichert.'); APP.render(); }); });
  };
})();
