/* Mascota Volare: cuerpo 3D (imagen) + accesorios dibujados en SVG.
   Estados: natural, camina, foto, camino (con medio), sinred, madrugada, icono. */
(function () {
  const ACC = { mochila: '#1f5f86', mochila2: '#3b86b5', mochilaO: '#164764' };

  // Bota de turista vista de frente. (0,0) = centro del cuello de la bota.
  function bota(x, y, giro) {
    return `<g transform="translate(${x} ${y}) rotate(${giro})">
      <rect x="-52" y="88" width="104" height="24" rx="11" fill="#15181b"/>
      ${[-40, -26, -12, 2, 16, 30].map(v => `<rect x="${v}" y="106" width="9" height="8" rx="2" fill="#0a0c0e"/>`).join('')}
      <path d="M-31 2 L-39 52 Q-42 70 -30 76 L30 76 Q42 70 39 52 L31 2 Z" fill="url(#botaG)"/>
      <path d="M-45 62 Q-47 94 -18 98 L18 98 Q47 94 45 62 Q30 70 0 70 Q-30 70 -45 62 Z" fill="#7b828a"/>
      <path d="M-42 90 Q-44 76 -24 74 L24 74 Q44 76 42 90 Z" fill="#2c3035"/>
      <rect x="-11" y="6" width="22" height="58" rx="6" fill="#aab0b7"/>
      <path d="M-13 12 L13 24 M13 12 L-13 24 M-13 28 L13 40 M13 28 L-13 40 M-13 44 L13 56 M13 44 L-13 56" stroke="#15181b" stroke-width="4" stroke-linecap="round"/>
      ${[12, 28, 44].map(v => `<circle cx="-16" cy="${v}" r="3.5" fill="#d7dce1"/><circle cx="16" cy="${v}" r="3.5" fill="#d7dce1"/>`).join('')}
      <ellipse cx="0" cy="2" rx="33" ry="11" fill="#1b1e22"/>
      <path d="M-30 -2 Q0 -14 30 -2" stroke="#3a3f45" stroke-width="5" fill="none" stroke-linecap="round"/>
    </g>`;
  }

  function camara(zoom) {
    return `<g class="cam${zoom ? ' zoom' : ''}">
      <path d="M232 616Q168 556 96 462M368 616Q432 556 504 462" fill="none" stroke="#262b33" stroke-width="9" stroke-linecap="round"/>
      <g class="cam-cuerpo">
        <rect x="220" y="596" width="160" height="104" rx="22" fill="url(#camG)"/>
        <rect x="220" y="596" width="160" height="28" rx="14" fill="#cfd5dc"/>
        <rect x="340" y="584" width="26" height="16" rx="6" fill="#8f99a6"/>
        <rect x="236" y="603" width="30" height="13" rx="4" fill="#eef3f8"/>
        <circle cx="300" cy="652" r="42" fill="#14171c"/><circle cx="300" cy="652" r="33" fill="#2d333c"/>
        <circle cx="300" cy="652" r="24" fill="url(#vidG)"/><ellipse cx="290" cy="642" rx="8" ry="5" fill="#fff" opacity=".75"/>
      </g>
      <g class="flash"><circle cx="251" cy="609" r="150" fill="#fff8c8" opacity=".55"/><circle cx="251" cy="609" r="80" fill="#fffbe6" opacity=".8"/>
        <path d="M251 470l22 110 110 29-110 29-22 110-22-110-110-29 110-29z" fill="#fff"/></g>
    </g>`;
  }

  function cuerpo(gris) {
    const c = gris ? 'gris' : 'naranja';
    return `<image href="img/cuerpo-${c}.webp" x="66" y="40" width="468" height="698"/>
      <g clip-path="url(#ojoI)"><rect class="pa pa-i" x="100" y="266" width="160" height="152" fill="url(#lid-${c})"/></g>
      <g clip-path="url(#ojoD)"><rect class="pa pa-d" x="340" y="266" width="160" height="152" fill="url(#lid-${c})"/></g>
      <g class="cejas"><path class="ceja-i" d="M128 250 Q180 214 232 246" stroke="${gris ? '#55595c' : '#5a2a16'}" stroke-width="14" fill="none" stroke-linecap="round"/>
        <path class="ceja-d" d="M368 246 Q420 214 472 250" stroke="${gris ? '#55595c' : '#5a2a16'}" stroke-width="14" fill="none" stroke-linecap="round"/></g>`;
  }

  function mochila() {
    return `<path d="M318 30Q360-8 402 30" stroke="${ACC.mochilaO}" stroke-width="14" fill="none" stroke-linecap="round"/>
      <rect x="190" y="22" width="372" height="560" rx="96" fill="${ACC.mochila}"/>
      <path d="M190 120Q190 22 286 22H466Q562 22 562 120V150H190Z" fill="${ACC.mochilaO}" opacity=".55"/>
      <rect x="540" y="200" width="26" height="330" rx="13" fill="${ACC.mochilaO}" opacity=".35"/>
      <rect x="552" y="372" width="40" height="140" rx="18" fill="${ACC.mochila2}"/>`;
  }

  function piernas(gris) {
    const g = gris ? 'gris' : 'naranja';
    return `<g class="pi"><rect x="211" y="690" width="50" height="170" rx="25" fill="url(#lg-${g})"/>${bota(236, 850, -5)}</g>
      <g class="pd"><rect x="339" y="690" width="50" height="170" rx="25" fill="url(#lg-${g})"/>${bota(364, 850, 5)}</g>`;
  }

  // Ventanita del medio de transporte para el estado «camino».
  function ventana(medio) {
    let fondo = '<rect x="0" y="0" width="170" height="210" fill="url(#cieloG)"/>';
    let pasa = '';
    if (medio === 'tren' || medio === 'bus' || medio === 'taxi' || medio === 'van') {
      pasa = `<g class="pasa"><path d="M0 170 Q60 120 120 160 T240 150 T360 165 V210 H0Z" fill="#7fb069"/><path d="M0 185 Q80 160 160 180 T320 178 V210 H0Z" fill="#5b8f4a"/>
        <rect x="40" y="120" width="12" height="40" fill="#6b4f3a"/><circle cx="46" cy="112" r="18" fill="#3f7a3a"/><rect x="230" y="128" width="12" height="36" fill="#6b4f3a"/><circle cx="236" cy="120" r="16" fill="#3f7a3a"/></g>`;
    }
    const nubes = `<g class="nubes"><ellipse cx="40" cy="60" rx="30" ry="14" fill="#fff"/><ellipse cx="62" cy="52" rx="22" ry="14" fill="#fff"/>
      <ellipse cx="150" cy="110" rx="28" ry="12" fill="#fff"/><ellipse cx="240" cy="70" rx="30" ry="14" fill="#fff"/><ellipse cx="330" cy="100" rx="26" ry="12" fill="#fff"/></g>`;
    return `<g transform="translate(14 300)"><rect x="-10" y="-10" width="190" height="230" rx="60" fill="#d9dee4"/>
      <clipPath id="vclip"><rect x="0" y="0" width="170" height="210" rx="52"/></clipPath>
      <g clip-path="url(#vclip)">${fondo}${nubes}${pasa}</g>
      <rect x="0" y="0" width="170" height="210" rx="52" fill="none" stroke="#9aa3ad" stroke-width="6"/></g>`;
  }

  function silla() {
    return `<rect x="120" y="150" width="360" height="760" rx="70" fill="#3d5a80"/>
      <rect x="160" y="110" width="280" height="120" rx="46" fill="#4f6f97"/>
      <rect x="180" y="128" width="240" height="40" rx="18" fill="#e8eef5" opacity=".85"/>`;
  }
  function apoyabrazos() {
    return `<rect x="96" y="720" width="120" height="44" rx="20" fill="#2f4766"/><rect x="384" y="720" width="120" height="44" rx="20" fill="#2f4766"/>
      <rect x="150" y="800" width="300" height="110" rx="40" fill="#34506f"/>`;
  }

  function masc(estado, opc) {
    opc = opc || {};
    const gris = estado === 'sinred';
    let o = '';
    if (estado === 'camino') {
      o += ventana(opc.medio || 'avión');
      o += `<g transform="translate(205 0)">
        <rect x="150" y="-46" width="300" height="110" rx="44" fill="#4f6f97"/><rect x="170" y="-30" width="260" height="36" rx="16" fill="#e8eef5" opacity=".85"/>
        <rect x="36" y="20" width="528" height="820" rx="100" fill="#3d5a80"/>
        <rect x="36" y="700" width="528" height="140" rx="56" fill="#34506f"/>
        <g class="cu">${cuerpo(false)}${camara(false)}</g>
        ${bota(250, 790, -8)}${bota(350, 790, 8)}
        <rect x="0" y="600" width="96" height="48" rx="22" fill="#2b4262"/><rect x="504" y="600" width="96" height="48" rx="22" fill="#2b4262"/></g>`;
      return svg(o, 'camino', -10, -60, 830, 1000);
    }
    if (estado !== 'icono') o += `<ellipse class="sombra" cx="300" cy="968" rx="190" ry="20" fill="#0b2340" opacity=".14"/>`;
    o += mochila();
    o += piernas(gris);
    o += `<g class="cu">${cuerpo(gris)}${camara(estado === 'foto')}</g>`;
    if (gris) o += `<g transform="translate(430 0) scale(1.5)"><circle cx="54" cy="54" r="54" fill="#fff" stroke="#c9d1da" stroke-width="4"/><path d="M24 54a42 42 0 0 1 60 0M35 67a27 27 0 0 1 38 0" fill="none" stroke="#6b7685" stroke-width="8" stroke-linecap="round"/><circle cx="54" cy="80" r="7" fill="#6b7685"/><path d="M24 24L84 84" stroke="#d9452b" stroke-width="8" stroke-linecap="round"/></g>`;
    if (estado === 'madrugada') o += `<g class="zz" font-family="system-ui,sans-serif" font-weight="800"><text x="440" y="200" font-size="150" fill="#4b3fc9" stroke="#fff" stroke-width="6" paint-order="stroke">Z</text><text x="520" y="90" font-size="110" fill="#6a5cf0" stroke="#fff" stroke-width="6" paint-order="stroke">Z</text><text x="380" y="40" font-size="80" fill="#8a7ff5" stroke="#fff" stroke-width="5" paint-order="stroke">z</text></g>`;
    return svg(o, estado, -10, -10, 620, 1000);
  }
  function mochilaSentado() {
    return `<rect x="200" y="60" width="300" height="300" rx="90" fill="${ACC.mochila}" opacity="0"/>`;
  }
  function svg(cont, estado, x, y, w, h) {
    return `<svg class="masc s-${estado}" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true" focusable="false">${cont}</svg>`;
  }

  window.VolareMascota = { masc };
})();
