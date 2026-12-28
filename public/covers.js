/*
  Drawn cover artwork for projects that have no screenshot yet.
  Each cover is an SVG built from fixed shapes in this file (no user data).
  Replace a cover with a real screenshot by adding "images" to the project in data.js.
*/
window.COVERS = (function () {
  const W = 1600, H = 900;
  const wrap = (inner, bg) =>
    `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="cv-heat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc26b"/><stop offset=".55" stop-color="#ff7a1a"/><stop offset="1" stop-color="#d9480f"/></linearGradient>
        <linearGradient id="cv-ice" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b9bff"/><stop offset="1" stop-color="#38d6c8"/></linearGradient>
        <radialGradient id="cv-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff7a1a" stop-opacity=".35"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient>
        <pattern id="cv-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#1e3354" stroke-width="1"/></pattern>
      </defs>
      <rect width="${W}" height="${H}" fill="${bg || "#0d1c33"}"/>
      <rect width="${W}" height="${H}" fill="url(#cv-grid)" opacity=".6"/>
      ${inner}
    </svg>`;

  const panel = (x, y, w, h, extra) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="#122540" stroke="#24406a" ${extra || ""}/>`;
  const line = (x, y, w, c, o) => `<rect x="${x}" y="${y}" width="${w}" height="14" rx="7" fill="${c || "#2a4570"}" opacity="${o || 1}"/>`;
  const text = (x, y, s, t, c, w, a) =>
    `<text x="${x}" y="${y}" font-family="Archivo, Segoe UI, sans-serif" font-size="${s}" font-weight="${w || 600}" fill="${c || "#e9eff7"}" text-anchor="${a || "start"}">${t}</text>`;

  const covers = {
    thoth() {
      return wrap(`
        <circle cx="1180" cy="430" r="380" fill="url(#cv-glow)"/>
        <image href="img/thoth-logo.png" x="980" y="230" width="400" height="400"/>
        ${panel(120, 140, 640, 620)}
        ${line(170, 200, 260, "#2a4570")}
        <rect x="170" y="260" width="420" height="96" rx="20" fill="#1a3358"/>
        ${line(200, 290, 330, "#6b9bff", .9)}${line(200, 318, 220, "#6b9bff", .5)}
        <rect x="300" y="390" width="410" height="128" rx="20" fill="url(#cv-heat)" opacity=".95"/>
        ${line(330, 420, 330, "#fff", .9)}${line(330, 448, 280, "#fff", .7)}${line(330, 476, 180, "#fff", .5)}
        <rect x="170" y="550" width="460" height="96" rx="20" fill="#1a3358"/>
        <rect x="200" y="575" width="60" height="50" rx="6" fill="#38d6c8" opacity=".8"/>
        <rect x="270" y="595" width="60" height="30" rx="6" fill="#6b9bff" opacity=".8"/>
        <rect x="340" y="560" width="60" height="65" rx="6" fill="#ffc26b" opacity=".9"/>
        <rect x="170" y="680" width="540" height="52" rx="26" fill="#0d1c33" stroke="#24406a"/>
        ${text(200, 714, 22, "Ask Thoth about a document, data or CCTV", "#8ea0b8", 500)}
      `);
    },

    mom() {
      let bars = "";
      for (let i = 0; i < 46; i++) {
        const h = 40 + Math.abs(Math.sin(i * 0.7) * 120 + Math.sin(i * 1.9) * 60);
        bars += `<rect x="${130 + i * 14}" y="${450 - h / 2}" width="8" height="${h}" rx="4" fill="url(#cv-ice)" opacity="${0.5 + (i % 5) / 10}"/>`;
      }
      return wrap(`
        ${bars}
        <path d="M820 450h120" stroke="#ff7a1a" stroke-width="6" stroke-linecap="round"/>
        <path d="M925 425l30 25-30 25" fill="none" stroke="#ff7a1a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        ${panel(1000, 150, 460, 600)}
        ${text(1040, 220, 34, "Minutes", "#e9eff7", 750)}
        ${line(1040, 250, 380)}${line(1040, 280, 320)}
        ${text(1040, 350, 22, "Decisions", "#ffc26b", 650)}
        ${line(1040, 370, 360)}${line(1040, 398, 280)}
        ${text(1040, 470, 22, "Action items", "#ffc26b", 650)}
        <rect x="1040" y="492" width="22" height="22" rx="5" fill="none" stroke="#38d6c8" stroke-width="3"/>${line(1076, 496, 300)}
        <rect x="1040" y="532" width="22" height="22" rx="5" fill="none" stroke="#38d6c8" stroke-width="3"/>${line(1076, 536, 240)}
        <rect x="1040" y="572" width="22" height="22" rx="5" fill="none" stroke="#38d6c8" stroke-width="3"/>${line(1076, 576, 270)}
        ${text(1040, 690, 20, "TH  /  EN  /  JP", "#8ea0b8", 600)}
      `);
    },

    systix() {
      const pts = [0.2, -0.4, 0.5, 0.1, -0.2, 0.8, 0.3, -0.6, 0.0, 0.4, -0.1, 1.45, 0.2, -0.3, 0.6, 0.1, -0.5, 0.3, 0.0, -0.2];
      const x0 = 160, dx = 66, cy = 450, k = 200;
      let path = "", dots = "";
      pts.forEach((v, i) => {
        const x = x0 + i * dx, y = cy - v * k;
        path += (i ? "L" : "M") + x + " " + y;
        const out = Math.abs(v) > 1.2;
        dots += `<circle cx="${x}" cy="${y}" r="${out ? 14 : 9}" fill="${out ? "#ff5a4f" : "#6b9bff"}" stroke="#0d1c33" stroke-width="4"/>`;
        if (out) dots += `<circle cx="${x}" cy="${y}" r="30" fill="none" stroke="#ff5a4f" stroke-width="3" opacity=".6"/>`;
      });
      return wrap(`
        ${text(160, 150, 26, "I-MR control chart", "#8ea0b8", 600)}
        <line x1="140" y1="${cy - k * 1.2}" x2="1480" y2="${cy - k * 1.2}" stroke="#ff7a1a" stroke-width="3" stroke-dasharray="14 10"/>
        <line x1="140" y1="${cy}" x2="1480" y2="${cy}" stroke="#38d6c8" stroke-width="3"/>
        <line x1="140" y1="${cy + k * 1.2}" x2="1480" y2="${cy + k * 1.2}" stroke="#ff7a1a" stroke-width="3" stroke-dasharray="14 10"/>
        ${text(1490, cy - k * 1.2 + 8, 22, "UCL", "#ff7a1a", 700)}${text(1490, cy + 8, 22, "X̄", "#38d6c8", 700)}${text(1490, cy + k * 1.2 + 8, 22, "LCL", "#ff7a1a", 700)}
        <path d="${path}" fill="none" stroke="#6b9bff" stroke-width="4" stroke-linejoin="round"/>
        ${dots}
        ${panel(160, 760, 300, 90)}${text(190, 818, 30, "Cpk 1.42", "#e9eff7", 750)}
        ${panel(490, 760, 360, 90)}${text(520, 818, 30, "Nelson rule 1", "#ff5a4f", 750)}
      `);
    },

    helpdesk() {
      const col = (x, title, n, accent) => {
        let cards = "";
        for (let i = 0; i < n; i++) {
          const y = 250 + i * 150;
          cards += `${panel(x, y, 380, 128)}<rect x="${x}" y="${y}" width="6" height="128" rx="3" fill="${accent}"/>
            ${line(x + 30, y + 32, 240, "#3a5a8a")}${line(x + 30, y + 62, 300)}
            <circle cx="${x + 340}" cy="${y + 96}" r="16" fill="#1a3358" stroke="${accent}" stroke-width="3"/>
            ${line(x + 30, y + 90, 110, accent, .7)}`;
        }
        return `${text(x, 210, 28, title, "#e9eff7", 700)}${text(x + 380, 210, 26, String(n), "#8ea0b8", 600, "end")}${cards}`;
      };
      return wrap(`
        ${col(130, "New", 4, "#6b9bff")}
        ${col(610, "In progress", 3, "#ff7a1a")}
        ${col(1090, "Done", 4, "#38d6c8")}
      `);
    },

    mcp() {
      const nodes = [["SQL Server", 300, 220], ["RIS production", 300, 680], ["Employees", 1300, 220], ["CCTV", 1300, 680], ["News sentiment", 800, 800]];
      let edges = "", ns = "";
      nodes.forEach(([label, x, y], i) => {
        edges += `<path d="M800 420 L${x} ${y}" stroke="url(#cv-ice)" stroke-width="3" stroke-dasharray="10 10" opacity=".8"/>`;
        ns += `${panel(x - 150, y - 46, 300, 92)}<circle cx="${x - 110}" cy="${y}" r="10" fill="#38d6c8"/>${text(x - 85, y + 9, 26, label, "#e9eff7", 650)}`;
      });
      return wrap(`
        <circle cx="800" cy="420" r="300" fill="url(#cv-glow)"/>
        ${edges}
        <circle cx="800" cy="420" r="120" fill="url(#cv-heat)"/>
        ${text(800, 410, 34, "AI agent", "#0d1c33", 800, "middle")}
        ${text(800, 450, 24, "via MCP", "#0d1c33", 650, "middle")}
        ${ns}
        ${text(800, 110, 26, "Read-only tools. No personal data leaves the database.", "#8ea0b8", 600, "middle")}
      `);
    },

    modern() {
      const card = (x, title, sub, old) => `
        ${panel(x, 220, 520, 460, old ? 'opacity=".75"' : "")}
        ${text(x + 40, 300, 54, title, old ? "#8ea0b8" : "#e9eff7", 800)}
        ${text(x + 40, 350, 26, sub, old ? "#5f7391" : "#ffc26b", 600)}
        ${line(x + 40, 420, 420, old ? "#24406a" : "#2f5288")}${line(x + 40, 452, 360, old ? "#24406a" : "#2f5288")}
        ${line(x + 40, 484, 390, old ? "#24406a" : "#2f5288")}${line(x + 40, 516, 300, old ? "#24406a" : "#2f5288")}
        ${line(x + 40, 580, 200, old ? "#3a4b63" : "#38d6c8")}`;
      return wrap(`
        ${card(130, "PHP / .NET 2", "WordPress, VB.NET Web Forms", true)}
        <circle cx="800" cy="450" r="70" fill="url(#cv-heat)"/>
        <path d="M770 450h60M808 425l25 25-25 25" fill="none" stroke="#0d1c33" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
        ${text(800, 570, 26, "about 2 days", "#ffc26b", 700, "middle")}
        ${card(950, "React / .NET 10", "FastAPI, C#, SSR", false)}
      `);
    },

    sentiment() {
      let bars = "";
      const v = [0.6, 0.3, -0.2, 0.5, 0.8, -0.5, -0.3, 0.2, 0.4, 0.7, -0.1, 0.5, 0.9, 0.3, -0.4, 0.2, 0.6, 0.4];
      v.forEach((s, i) => {
        const x = 150 + i * 72, h = Math.abs(s) * 260;
        bars += `<rect x="${x}" y="${s > 0 ? 470 - h : 470}" width="44" height="${h}" rx="6" fill="${s > 0 ? "#38d6c8" : "#ff5a4f"}" opacity=".85"/>`;
      });
      return wrap(`
        ${text(150, 150, 26, "Steel market sentiment, daily", "#8ea0b8", 600)}
        <line x1="130" y1="470" x2="1470" y2="470" stroke="#24406a" stroke-width="3"/>
        ${bars}
        ${panel(150, 780, 330, 80)}${text(180, 832, 28, "Positive 72%", "#38d6c8", 750)}
        ${panel(510, 780, 330, 80)}${text(540, 832, 28, "Negative 28%", "#ff5a4f", 750)}
      `);
    },

    data() {
      let bars = "";
      [0.4, 0.55, 0.5, 0.7, 0.62, 0.8, 0.75, 0.9].forEach((v, i) => {
        bars += `<rect x="${860 + i * 76}" y="${720 - v * 460}" width="50" height="${v * 460}" rx="8" fill="${i === 7 ? "url(#cv-heat)" : "#2f5288"}"/>`;
      });
      return wrap(`
        ${panel(130, 180, 620, 200)}${line(170, 240, 200, "#3a5a8a")}${line(170, 290, 380, "#e9eff7", .85)}${line(170, 320, 260, "#e9eff7", .5)}
        ${panel(130, 420, 300, 300)}${panel(450, 420, 300, 300)}
        <circle cx="280" cy="570" r="90" fill="none" stroke="#24406a" stroke-width="26"/>
        <circle cx="280" cy="570" r="90" fill="none" stroke="#38d6c8" stroke-width="26" stroke-dasharray="400 566" transform="rotate(-90 280 570)"/>
        <path d="M480 650 L540 600 L600 620 L660 540 L720 500" fill="none" stroke="#ff7a1a" stroke-width="6" stroke-linecap="round"/>
        ${bars}
      `);
    }
  };

  let n = 0;
  // Each SVG gets its own gradient ids so covers never depend on each other.
  return function (name) {
    n += 1;
    return (covers[name] || covers.data)().replace(/cv-/g, "cv" + n + "-");
  };
})();
