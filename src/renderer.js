// =========================================================================
// 4. SUPER CUTE SQUISHY ANIMAL VECTOR RENDERER (12 SPECIES + ARENA + DOSSIER)
// =========================================================================
function drawCuteAnimal(c, x, y, radius, speciesId, opts = {}) {
  const sp = getAnimal(speciesId);
  const {
    angle = 0,
    wobble = 0,
    hitFlash = 0,
    mood = "normal",
    level = 1,
    squash = 1
  } = opts;

  c.save();
  c.translate(x, y);

  // Soft ground shadow
  c.fillStyle = "rgba(60, 45, 30, 0.22)";
  c.beginPath();
  c.ellipse(0, radius * 0.82, radius * 0.92, radius * 0.42, 0, 0, Math.PI * 2);
  c.fill();

  const tilt = Math.sin(wobble) * 0.09;
  const sy = squash * (1 + Math.sin(wobble * 2) * 0.045);
  const sx = (2 - squash) * (1 - Math.sin(wobble * 2) * 0.045);
  c.rotate(tilt);
  c.scale(sx, sy);

  const r = radius;
  const strokeCol = "#3d2f2e";
  c.lineWidth = Math.max(2, r * 0.11);
  c.strokeStyle = strokeCol;

  // Species ears / spikes / crest
  if (speciesId === "hedge") {
    c.fillStyle = sp.ear;
    const spikes = 12;
    c.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const sr = i % 2 === 0 ? r * 1.26 : r * 0.92;
      if (i === 0) c.moveTo(Math.cos(a) * sr, Math.sin(a) * sr);
      else c.lineTo(Math.cos(a) * sr, Math.sin(a) * sr);
    }
    c.closePath(); c.fill(); c.stroke();
  } else if (speciesId === "bunny") {
    [-1, 1].forEach(side => {
      c.save();
      c.translate(side * r * 0.56, -r * 0.78);
      c.rotate(side * (0.28 + Math.sin(wobble) * 0.08));
      c.fillStyle = sp.body;
      c.beginPath(); c.ellipse(0, -r * 0.35, r * 0.28, r * 0.68, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = sp.ear;
      c.beginPath(); c.ellipse(0, -r * 0.32, r * 0.14, r * 0.44, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    });
  } else if (speciesId === "corgi") {
    // Iconic big rounded Corgi ears!
    [-1, 1].forEach(side => {
      c.save();
      c.translate(side * r * 0.62, -r * 0.66);
      c.rotate(side * 0.42);
      c.fillStyle = sp.body;
      c.beginPath(); c.ellipse(0, -r * 0.34, r * 0.34, r * 0.56, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#ffbfd3";
      c.beginPath(); c.ellipse(0, -r * 0.3, r * 0.17, r * 0.34, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    });
  } else if (speciesId === "fox" || speciesId === "cat" || speciesId === "raccoon") {
    [-1, 1].forEach(side => {
      c.save();
      c.translate(side * r * 0.6, -r * 0.68);
      c.rotate(side * 0.32);
      c.fillStyle = speciesId === "fox" || speciesId === "raccoon" ? sp.ear : sp.body;
      c.beginPath();
      c.moveTo(-r * 0.34, r * 0.25);
      c.quadraticCurveTo(0, -r * 0.72, r * 0.34, r * 0.25);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#ffbfd3";
      c.beginPath();
      c.moveTo(-r * 0.16, r * 0.15);
      c.quadraticCurveTo(0, -r * 0.38, r * 0.16, r * 0.15);
      c.closePath(); c.fill();
      c.restore();
    });
  } else if (speciesId === "panda" || speciesId === "bear") {
    [-1, 1].forEach(side => {
      c.fillStyle = sp.ear;
      c.beginPath(); c.arc(side * r * 0.68, -r * 0.68, r * 0.35, 0, Math.PI * 2); c.fill(); c.stroke();
    });
  } else if (speciesId === "frog") {
    [-1, 1].forEach(side => {
      c.fillStyle = sp.body;
      c.beginPath(); c.arc(side * r * 0.55, -r * 0.68, r * 0.42, 0, Math.PI * 2); c.fill(); c.stroke();
    });
  } else if (speciesId === "dino") {
    c.fillStyle = "#ff7b54";
    [-0.38, 0, 0.38].forEach((ox, i) => {
      c.beginPath(); c.arc(ox * r, -r * (0.94 - Math.abs(ox) * 0.25), r * (i === 1 ? 0.26 : 0.2), 0, Math.PI * 2); c.fill(); c.stroke();
    });
  } else if (speciesId === "duck") {
    c.fillStyle = sp.body;
    c.beginPath(); c.ellipse(-r * 0.08, -r * 0.98, r * 0.18, r * 0.28, -0.3, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(r * 0.12, -r * 0.96, r * 0.15, r * 0.24, 0.3, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (speciesId === "pikachu") {
    // Lightning tail behind
    c.fillStyle = "#ffd93d"; c.strokeStyle = strokeCol;
    c.beginPath();
    c.moveTo(r * 0.65, r * 0.2); c.lineTo(r * 1.15, -r * 0.15); c.lineTo(r * 0.95, -r * 0.3);
    c.lineTo(r * 1.45, -r * 0.72); c.lineTo(r * 1.05, -r * 0.68); c.lineTo(r * 1.12, -r * 0.42);
    c.lineTo(r * 0.72, -r * 0.05); c.closePath(); c.fill(); c.stroke();
    // Long pointed ears with black tips
    [-1, 1].forEach(side => {
      c.save();
      c.translate(side * r * 0.55, -r * 0.75);
      c.rotate(side * 0.42);
      c.fillStyle = "#ffd93d";
      c.beginPath(); c.ellipse(0, -r * 0.42, r * 0.2, r * 0.62, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = "#2b2122";
      c.beginPath(); c.ellipse(0, -r * 0.78, r * 0.15, r * 0.26, 0, 0, Math.PI * 2); c.fill();
      c.restore();
    });
  } else if (speciesId === "ultraman") {
    // Iconic silver head fin crest
    c.fillStyle = "#cfd8dc"; c.strokeStyle = strokeCol;
    c.beginPath();
    c.moveTo(-r * 0.16, -r * 0.85); c.lineTo(0, -r * 1.38); c.lineTo(r * 0.16, -r * 0.85);
    c.closePath(); c.fill(); c.stroke();
  } else if (speciesId === "wukong") {
    // Monkey ears + red cape
    c.fillStyle = "#e53935";
    c.beginPath(); c.arc(0, r * 0.25, r * 1.08, 0.15, Math.PI - 0.15); c.fill(); c.stroke();
    [-1, 1].forEach(side => {
      c.fillStyle = sp.body;
      c.beginPath(); c.arc(side * r * 0.92, -r * 0.05, r * 0.26, 0, Math.PI * 2); c.fill(); c.stroke();
    });
  } else if (speciesId === "godzilla") {
    // Glowing electric-blue dorsal fins
    c.fillStyle = "#00e5ff"; c.strokeStyle = "#006064";
    [-0.48, 0, 0.48].forEach((ox, i) => {
      c.beginPath();
      c.moveTo(ox * r - r * 0.18, -r * 0.78);
      c.lineTo(ox * r, -r * (i === 1 ? 1.42 : 1.18));
      c.lineTo(ox * r + r * 0.18, -r * 0.78);
      c.closePath(); c.fill(); c.stroke();
    });
    c.strokeStyle = strokeCol;
  } else if (speciesId === "teacher_li" || speciesId === "teacher_sun") {
    // Boss golden / purple halo aura behind teacher!
    c.save();
    c.strokeStyle = speciesId === "teacher_li" ? "#f59e0b" : "#a855f7";
    c.lineWidth = Math.max(2.5, r * 0.14);
    c.beginPath(); c.arc(0, 0, r * 1.24, 0, Math.PI * 2); c.stroke();
    // Neat cartoon hair
    c.fillStyle = "#2b2122";
    c.beginPath(); c.arc(0, -r * 0.25, r * 0.96, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    c.restore();
  }

  // Body (SpongeBob is a cute rounded square!)
  c.fillStyle = hitFlash > 0.2 ? "#ffffff" : sp.body;
  if (speciesId === "spongebob") {
    c.beginPath();
    c.roundRect(-r * 0.92, -r * 0.96, r * 1.84, r * 1.86, r * 0.28);
    c.fill(); c.stroke();
    // Sponge pores
    c.fillStyle = "#d4c222";
    [[-0.58, -0.56, 0.12], [0.62, -0.48, 0.1], [-0.66, 0.25, 0.09], [0.58, 0.22, 0.11]].forEach(([px, py, pr]) => {
      c.beginPath(); c.arc(px * r, py * r, pr * r, 0, Math.PI * 2); c.fill();
    });
  } else {
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.stroke();
  }

  // Belly / Costume details
  if (speciesId === "ultraman") {
    // Red chest V-stripes + glowing blue Color Timer!
    c.fillStyle = "#e53935";
    c.beginPath(); c.arc(0, r * 0.28, r * 0.68, 0.15, Math.PI - 0.15); c.fill();
    c.fillStyle = "#38bdf8"; c.strokeStyle = "#ffffff"; c.lineWidth = Math.max(1.5, r * 0.07);
    c.beginPath(); c.arc(0, r * 0.56, r * 0.2, 0, Math.PI * 2); c.fill(); c.stroke();
    c.strokeStyle = strokeCol;
  } else if (speciesId === "doraemon") {
    // White face mask + red collar + golden bell!
    c.fillStyle = "#ffffff";
    c.beginPath(); c.arc(0, r * 0.14, r * 0.78, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#e53935";
    c.fillRect(-r * 0.56, r * 0.72, r * 1.12, r * 0.18);
    c.fillStyle = "#ffd54f"; c.strokeStyle = strokeCol; c.lineWidth = Math.max(1.2, r * 0.06);
    c.beginPath(); c.arc(0, r * 0.85, r * 0.18, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (speciesId === "spongebob") {
    // White shirt + red tie
    c.fillStyle = "#ffffff";
    c.fillRect(-r * 0.84, r * 0.52, r * 1.68, r * 0.34);
    c.fillStyle = "#e53935";
    c.beginPath(); c.moveTo(-r * 0.14, r * 0.52); c.lineTo(r * 0.14, r * 0.52); c.lineTo(0, r * 0.84); c.closePath(); c.fill();
  } else {
    c.fillStyle = sp.belly;
    c.beginPath();
    if (speciesId === "penguin") c.ellipse(0, r * 0.18, r * 0.72, r * 0.74, 0, 0, Math.PI * 2);
    else c.ellipse(0, r * 0.34, r * 0.66, r * 0.5, 0, 0, Math.PI * 2);
    c.fill();
  }

  // Markings
  if (speciesId === "panda") {
    c.fillStyle = "#2d3142";
    c.beginPath(); c.ellipse(-r * 0.38, -r * 0.08, r * 0.25, r * 0.2, -0.3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(r * 0.38, -r * 0.08, r * 0.25, r * 0.2, 0.3, 0, Math.PI * 2); c.fill();
  } else if (speciesId === "raccoon") {
    c.fillStyle = "#4a5568";
    c.beginPath(); c.ellipse(-r * 0.38, -r * 0.08, r * 0.28, r * 0.2, -0.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(r * 0.38, -r * 0.08, r * 0.28, r * 0.2, 0.2, 0, Math.PI * 2); c.fill();
  } else if (speciesId === "cat") {
    c.strokeStyle = "#d96b1f"; c.lineWidth = Math.max(1.8, r * 0.1);
    [-0.22, 0, 0.22].forEach(ox => {
      c.beginPath(); c.moveTo(ox * r, -r * 0.85); c.lineTo(ox * r, -r * 0.55); c.stroke();
    });
    // Cute cat whiskers!
    c.strokeStyle = "#5c3d2e"; c.lineWidth = Math.max(1.3, r * 0.06);
    [-1, 1].forEach(side => {
      [-0.02, 0.12, 0.26].forEach(oy => {
        c.beginPath();
        c.moveTo(side * r * 0.48, r * oy);
        c.lineTo(side * r * 0.96, r * (oy + (oy - 0.12) * 0.4));
        c.stroke();
      });
    });
  } else if (speciesId === "corgi") {
    // Classic Corgi white forehead blaze + white muzzle!
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.ellipse(0, -r * 0.34, r * 0.2, r * 0.44, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(0, r * 0.24, r * 0.62, r * 0.42, 0, 0, Math.PI * 2);
    c.fill();
    // Cute pink panting tongue!
    c.fillStyle = "#ff6b9d"; c.strokeStyle = "#3d2f2e"; c.lineWidth = Math.max(1.2, r * 0.06);
    c.beginPath(); c.ellipse(0, r * 0.44, r * 0.15, r * 0.19, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  } else if (speciesId === "wukong") {
    // Golden headband (紧箍咒)
    c.strokeStyle = "#ffd700"; c.lineWidth = Math.max(2.5, r * 0.14);
    c.beginPath(); c.arc(0, -r * 0.15, r * 0.78, Math.PI * 1.18, Math.PI * 1.82); c.stroke();
  }

  // Eyes
  const lookX = Math.cos(angle) * r * 0.1;
  const lookY = Math.sin(angle) * r * 0.08;
  const eyeY = speciesId === "frog" ? -r * 0.66 : -r * 0.12;
  const eyeX = speciesId === "frog" ? r * 0.52 : r * 0.36;

  if (speciesId === "ultraman") {
    // Glowing yellow almond eyes!
    [-1, 1].forEach(side => {
      c.save();
      c.translate(side * r * 0.36, -r * 0.12);
      c.rotate(side * -0.25);
      c.fillStyle = "#fff59d"; c.strokeStyle = "#f57f17"; c.lineWidth = Math.max(1.2, r * 0.06);
      c.beginPath(); c.ellipse(0, 0, r * 0.26, r * 0.16, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.restore();
    });
  } else {
    [-1, 1].forEach(side => {
      const ex = side * eyeX + lookX * 0.5;
      const ey = eyeY + lookY * 0.5;
      if (speciesId === "frog" || speciesId === "doraemon" || speciesId === "spongebob") {
        c.fillStyle = "#ffffff";
        c.beginPath(); c.arc(ex, ey, r * 0.24, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = (speciesId === "panda" || speciesId === "raccoon") ? "#ffffff" : "#2b2122";
      c.beginPath(); c.arc(ex, ey, r * (mood === "scared" ? 0.19 : 0.15), 0, Math.PI * 2); c.fill();
      if (speciesId === "panda" || speciesId === "raccoon") {
        c.fillStyle = "#2b2122";
        c.beginPath(); c.arc(ex + lookX * 0.25, ey + lookY * 0.25, r * 0.09, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = "#ffffff";
      c.beginPath(); c.arc(ex - r * 0.04, ey - r * 0.05, r * 0.055, 0, Math.PI * 2); c.fill();
    });
  }

  // Cheeks (Pikachu gets bright red electric cheeks!)
  c.fillStyle = speciesId === "pikachu" ? "rgba(255, 45, 45, 0.85)" : "rgba(255, 118, 150, 0.45)";
  const cheekR = speciesId === "pikachu" ? r * 0.22 : r * 0.18;
  c.beginPath(); c.ellipse(-r * 0.56, r * 0.16, cheekR, speciesId === "pikachu" ? cheekR : r * 0.11, 0, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(r * 0.56, r * 0.16, cheekR, speciesId === "pikachu" ? cheekR : r * 0.11, 0, 0, Math.PI * 2); c.fill();

  // Doraemon red nose!
  if (speciesId === "doraemon") {
    c.fillStyle = "#e53935";
    c.beginPath(); c.arc(0, r * 0.08, r * 0.16, 0, Math.PI * 2); c.fill();
  }

  // Teacher Boss glasses & tie!
  if (speciesId === "teacher_li" || speciesId === "teacher_sun") {
    c.strokeStyle = speciesId === "teacher_li" ? "#1e293b" : "#4c1d95";
    c.lineWidth = Math.max(1.8, r * 0.09);
    c.beginPath();
    c.arc(-r * 0.36, -r * 0.12, r * 0.24, 0, Math.PI * 2);
    c.moveTo(-r * 0.12, -r * 0.12); c.lineTo(r * 0.12, -r * 0.12);
    c.moveTo(r * 0.6, -r * 0.12);
    c.arc(r * 0.36, -r * 0.12, r * 0.24, 0, Math.PI * 2);
    c.stroke();
    // Tie / badge
    c.fillStyle = speciesId === "teacher_li" ? "#f59e0b" : "#e11d48";
    c.beginPath();
    c.moveTo(-r * 0.14, r * 0.48); c.lineTo(r * 0.14, r * 0.48); c.lineTo(0, r * 0.88);
    c.closePath(); c.fill();
  }

  // Mouth / beak
  if (speciesId === "duck" || speciesId === "penguin") {
    c.fillStyle = "#ff9f1c"; c.strokeStyle = strokeCol; c.lineWidth = Math.max(1.5, r * 0.08);
    c.beginPath(); c.ellipse(0, r * 0.18, r * 0.3, r * 0.18, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  } else {
    c.fillStyle = "#3d2f2e";
    c.beginPath(); c.ellipse(0, r * 0.12, r * 0.13, r * 0.09, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = "#3d2f2e"; c.lineWidth = Math.max(1.4, r * 0.08);
    c.beginPath();
    if (mood === "scared") {
      c.arc(0, r * 0.34, r * 0.11, 0, Math.PI * 2);
    } else {
      c.arc(-r * 0.1, r * 0.22, r * 0.1, 0.1, Math.PI * 0.9);
      c.moveTo(0, r * 0.22);
      c.arc(r * 0.1, r * 0.22, r * 0.1, 0.1, Math.PI * 0.9);
    }
    c.stroke();
  }

  if (mood === "angry") {
    c.strokeStyle = "#3d2f2e"; c.lineWidth = Math.max(2, r * 0.11);
    c.beginPath();
    c.moveTo(-r * 0.54, eyeY - r * 0.24); c.lineTo(-r * 0.2, eyeY - r * 0.12);
    c.moveTo(r * 0.54, eyeY - r * 0.24); c.lineTo(r * 0.2, eyeY - r * 0.12);
    c.stroke();
  }

  // Bouncing paws
  c.fillStyle = sp.body; c.strokeStyle = strokeCol; c.lineWidth = Math.max(1.5, r * 0.09);
  const pawSwing = Math.sin(wobble * 2) * r * 0.12;
  c.beginPath(); c.arc(-r * 0.72, r * 0.45 + pawSwing, r * 0.22, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.arc(r * 0.72, r * 0.45 - pawSwing, r * 0.22, 0, Math.PI * 2); c.fill(); c.stroke();

  // Golden crown at Lv.3+
  if (level >= 3) {
    c.save();
    c.translate(0, -r * 1.04);
    c.fillStyle = "#ffd166"; c.strokeStyle = "#b56c00"; c.lineWidth = Math.max(1.5, r * 0.08);
    c.beginPath();
    c.moveTo(-r * 0.36, 0); c.lineTo(-r * 0.42, -r * 0.38); c.lineTo(-r * 0.14, -r * 0.16);
    c.lineTo(0, -r * 0.46); c.lineTo(r * 0.14, -r * 0.16); c.lineTo(r * 0.42, -r * 0.38);
    c.lineTo(r * 0.36, 0); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  c.restore();
}

function getArenaTransform(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
  }
  const scale = Math.min(canvas.width / WORLD_W, canvas.height / WORLD_H);
  return { scale, offsetX: (canvas.width - WORLD_W * scale) / 2, offsetY: (canvas.height - WORLD_H * scale) / 2, dpr };
}

function renderArenaCanvas(canvas, ctx) {
  if (state.view !== "arena") return;
  const b = currentBiome();
  const { scale, offsetX, offsetY } = getArenaTransform(canvas);

  ctx.save();
  ctx.fillStyle = b.bgAlt; ctx.fillRect(0, 0, canvas.width, canvas.height);

  const sx = state.shake ? (Math.random() - 0.5) * state.shake * 2 : 0;
  const sy = state.shake ? (Math.random() - 0.5) * state.shake * 2 : 0;
  ctx.translate(offsetX + sx, offsetY + sy);
  ctx.scale(scale, scale);

  // Lawn tiles
  ctx.fillStyle = b.bg; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = b.bgAlt;
  for (let x = 0; x < WORLD_W; x += 140) {
    for (let y = 0; y < WORLD_H; y += 140) {
      if (((x / 140) + (y / 140)) % 2 === 0) ctx.fillRect(x, y, 140, 140);
    }
  }

  if (b.deco === "lava_center") {
    const g = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 15, WORLD_W / 2, WORLD_H / 2, 270);
    g.addColorStop(0, "rgba(255, 130, 50, 0.32)"); g.addColorStop(1, "rgba(255, 130, 50, 0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(WORLD_W / 2, WORLD_H / 2, 270, 0, Math.PI * 2); ctx.fill();
  }

  for (const d of state.decos) {
    ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
    if (b.deco === "flowers") {
      ctx.fillStyle = d.t === 0 ? "#ffffff" : (d.t === 1 ? "#ffe066" : "#ff9ebb");
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "#ffb703"; ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (b.deco === "snow") {
      ctx.fillStyle = "rgba(255,255,255,0.65)";
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.arc(7, 2, 5, 0, Math.PI * 2); ctx.fill();
    } else if (b.deco === "mushrooms") {
      ctx.fillStyle = "#f5e6ca"; ctx.fillRect(-3, 0, 6, 8);
      ctx.fillStyle = d.t === 0 ? "#ff6b9d" : "#a855f7";
      ctx.beginPath(); ctx.arc(0, 0, 8, Math.PI, 0); ctx.fill();
    } else {
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI); ctx.fill();
    }
    ctx.restore();
  }

  // Shrinking Tide Ring (skipped cleanly on noStorm biomes like Ice Tundra!)
  const isNoStormNow = Boolean(b.noStorm && state.mode !== "level_battle");
  if (!isNoStormNow) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.arc(state.zone.x, state.zone.y, state.zone.radius, 0, Math.PI * 2, true);
    ctx.fillStyle = b.stormFill; ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath(); ctx.arc(state.zone.x, state.zone.y, state.zone.radius, 0, Math.PI * 2);
    ctx.strokeStyle = b.stormStroke; ctx.lineWidth = 5; ctx.setLineDash([14, 10]); ctx.stroke();
    ctx.restore();
  } else {
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)"; ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, WORLD_W - 16, WORLD_H - 16);
    ctx.restore();
  }

  // Subtle thunderstorm rain streaks on beach biome
  if (b.deco === "shells") {
    ctx.save();
    ctx.strokeStyle = "rgba(59, 130, 246, 0.22)"; ctx.lineWidth = 2;
    const tOff = (state.time * 420) % 120;
    for (let rx = -120; rx < WORLD_W + 120; rx += 95) {
      for (let ry = -120; ry < WORLD_H + 120; ry += 120) {
        ctx.beginPath();
        ctx.moveTo(rx + tOff * 0.4, ry + tOff);
        ctx.lineTo(rx + tOff * 0.4 - 14, ry + tOff + 34);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Orbs (Strawberries & Roast Chicken)
  for (const orb of state.orbs) {
    const bob = Math.sin(orb.pulse) * 2.2;
    ctx.save();
    ctx.translate(orb.x, orb.y + bob);
    ctx.fillStyle = "rgba(60,40,20,0.18)";
    ctx.beginPath(); ctx.ellipse(0, orb.radius * 0.9, orb.radius * 0.85, orb.radius * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    if (orb.isSuper) {
      ctx.fillStyle = "rgba(255, 209, 102, 0.45)";
      ctx.beginPath(); ctx.arc(0, 0, orb.radius * 1.45, 0, Math.PI * 2); ctx.fill();
      ctx.font = "22px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("🍗", 0, 1);
    } else {
      const sbScale = b.strawberryBoost ? 1.25 : 1;
      if (b.strawberryBoost) {
        ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
        ctx.beginPath(); ctx.arc(0, 0, orb.radius * 1.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = b.strawberryBoost ? "#ec4899" : "#ff4d6d"; ctx.strokeStyle = "#3d2f2e"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, orb.radius * 0.82 * sbScale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#43d9a3";
      ctx.beginPath(); ctx.ellipse(0, -orb.radius * 0.72 * sbScale, 4.5 * sbScale, 2.5 * sbScale, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // Random Fun Power-up Items (⚡ 🛡️ 🌶️ 🧲 💣)
  for (const pu of (state.powerups || [])) {
    const bob = Math.sin(pu.pulse) * 3.5;
    const glowR = pu.radius + 7 + Math.sin(pu.pulse * 1.4) * 3;
    ctx.save();
    ctx.translate(pu.x, pu.y + bob);
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.strokeStyle = pu.color; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(0, 0, pu.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 0.28; ctx.fillStyle = pu.color;
    ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = "20px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(pu.icon, 0, 1);
    ctx.font = "900 11px sans-serif"; ctx.fillStyle = "#3d2f2e";
    ctx.fillText(pu.name, 0, pu.radius + 11);
    ctx.restore();
  }

  // Projectiles
  for (const bl of state.bullets) {
    ctx.save();
    ctx.fillStyle = bl.color; ctx.strokeStyle = "#3d2f2e"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(bl.x, bl.y, bl.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath(); ctx.arc(bl.x - bl.radius * 0.3, bl.y - bl.radius * 0.3, bl.radius * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Skill Waves
  for (const sw of state.skillWaves) {
    ctx.save();
    ctx.globalAlpha = clamp(sw.life / sw.maxLife, 0, 1) * 0.72;
    ctx.strokeStyle = sw.color; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Sort non-player animals by Y, and ALWAYS draw the player LAST (on top of everyone!)
  const otherAlive = state.warriors.filter(w => w.alive && !w.isPlayer).sort((a, b) => a.y - b.y);
  for (const w of otherAlive) {
    if (state.suddenDeathBerserk) {
      ctx.save();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.85)"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 9 + Math.sin(state.time * 14) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    drawArenaWarrior(ctx, w);
  }
  const playerAlive = state.warriors.find(w => w.alive && w.isPlayer);
  if (playerAlive) {
    if (state.suddenDeathBerserk) {
      ctx.save();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.9)"; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(playerAlive.x, playerAlive.y, playerAlive.radius + 10 + Math.sin(state.time * 14) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    drawArenaWarrior(ctx, playerAlive);
  }

  if (state.suddenDeathBerserk) {
    const pulseA = 0.22 + Math.abs(Math.sin(state.time * 6)) * 0.22;
    ctx.save();
    ctx.strokeStyle = `rgba(220, 38, 38, ${pulseA.toFixed(2)})`;
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, WORLD_W - 24, WORLD_H - 24);
    ctx.fillStyle = "rgba(185, 28, 28, 0.88)";
    ctx.beginPath(); ctx.roundRect(WORLD_W / 2 - 210, 14, 420, 38, 19); ctx.fill();
    ctx.fillStyle = "#fef08a"; ctx.font = "900 18px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("🔥 终局狂暴模式 · 全员攻击力 ×10 倍！", WORLD_W / 2, 33);
    ctx.restore();
  }

  if (b.fogOverlay) {
    const pl = state.warriors.find(w => w.isPlayer && w.alive);
    if (pl) {
      const vis = (155 + pl.stats.vis * 34) * b.visionMul;
      const fog = ctx.createRadialGradient(pl.x, pl.y, vis * 0.65, pl.x, pl.y, vis * 1.9);
      fog.addColorStop(0, "rgba(75, 45, 120, 0)"); fog.addColorStop(1, "rgba(55, 30, 95, 0.45)");
      ctx.fillStyle = fog; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
  }

  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = "900 14px sans-serif"; ctx.textAlign = "center";
  for (const f of state.floatTexts) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.lineWidth = 3.5; ctx.strokeStyle = "#ffffff";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawArenaWarrior(ctx, w) {
  const b = currentBiome(), isInsp = state.inspectedId === w.id;

  // Player ultra-clear spotlight, radar pulse, and opening "YOU ARE HERE" locator!
  if (w.isPlayer) {
    // 1. Soft bright golden spotlight disk under player's feet
    ctx.save();
    const spotR = w.radius + 28;
    const g = ctx.createRadialGradient(w.x, w.y, w.radius * 0.4, w.x, w.y, spotR);
    g.addColorStop(0, "rgba(255, 238, 130, 0.82)");
    g.addColorStop(0.65, "rgba(255, 145, 55, 0.42)");
    g.addColorStop(1, "rgba(255, 120, 40, 0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(w.x, w.y, spotR, 0, Math.PI * 2); ctx.fill();

    // 2. Crisp white + bright orange-red double ring around player
    const pulse = Math.sin(state.time * 7) * 2.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 11 + pulse, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = "#ff4d1a"; ctx.lineWidth = 3.8; ctx.stroke();

    // 3. Expanding gentle radar ripple every 1.4s
    const waveP = (state.time % 1.4) / 1.4;
    ctx.globalAlpha = (1 - waveP) * 0.65;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 12 + waveP * 44, 0, Math.PI * 2);
    ctx.strokeStyle = "#ff5a1f"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();

    // 4. Opening 3.5s shrinking focus ring ("👇 你在这里！")
    if (state.time < 3.5) {
      const p = state.time / 3.5;
      const focusR = w.radius + 14 + (1 - p) * 140;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - p) * 1.4);
      ctx.strokeStyle = "#ff3b30"; ctx.lineWidth = 5; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(w.x, w.y, focusR, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  } else if (isInsp) {
    ctx.save();
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 9 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = "#9b6dff"; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  if (w.stealthT > 0) ctx.globalAlpha = w.isPlayer ? 0.58 : 0.22;
  drawCuteAnimal(ctx, w.x, w.y, w.radius, w.speciesId, {
    angle: w.angle, wobble: w.wobble, hitFlash: w.hitFlash, mood: w.mood, level: w.level
  });
  ctx.restore();

  if (w.shieldT > 0) {
    ctx.save(); ctx.strokeStyle = "#ffd166"; ctx.lineWidth = 3.5; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 7, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  if (w.slowT > 0) {
    ctx.save(); ctx.fillStyle = "rgba(94, 192, 255, 0.34)";
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  if (w.rageT > 0) {
    ctx.save(); ctx.strokeStyle = "#ff5c8a"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 6, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  if (w.speedBoostT > 0) {
    ctx.save(); ctx.strokeStyle = "#ff9f43"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.radius + 5, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  // HP Bar (bigger & clearer for player!)
  const bw = w.isPlayer ? Math.max(54, w.radius * 2.6) : Math.max(34, w.radius * 2.1);
  const bh = w.isPlayer ? 8 : 5;
  const hpR = clamp(w.hp / w.maxHp, 0, 1);
  const barY = w.y - w.radius - (w.level >= 3 ? 28 : 18);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillRect(w.x - bw / 2 - 2, barY - 2, bw + 4, bh + 4);
  ctx.fillStyle = hpR < 0.35 ? "#ff3b6b" : (w.isPlayer ? "#ff5a1f" : "#2ec492");
  ctx.fillRect(w.x - bw / 2, barY, bw * hpR, bh);

  // Unmistakable Bouncing "★ 我" Pill Badge + Pointer Arrow over Player!
  if (w.isPlayer) {
    const bob = Math.sin(state.time * 7) * 4;
    const tagText = `★ 我 · ${w.name}`;
    ctx.save();
    ctx.font = "900 16px sans-serif";
    const tw = ctx.measureText(tagText).width + 24;
    const ph = 30;
    const bx = w.x - tw / 2;
    const by = barY - ph - 16 + bob;

    // Downward pointer triangle
    ctx.fillStyle = "#ff4d1a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w.x - 8, by + ph - 2);
    ctx.lineTo(w.x + 8, by + ph - 2);
    ctx.lineTo(w.x, by + ph + 10);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();

    // Bright orange-red pill badge with crisp white outline
    ctx.fillStyle = "#ff4d1a";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, ph, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tagText, w.x, by + ph / 2 + 0.5);
    ctx.restore();
  } else {
    const aliveCnt = state.warriors.filter(u => u.alive).length;
    if (isInsp || w.level >= 3 || aliveCnt <= 12) {
      ctx.font = "700 12px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3.5; ctx.strokeStyle = "#ffffff";
      ctx.strokeText(w.name, w.x, barY - 6);
      ctx.fillStyle = "#4a3d3b";
      ctx.fillText(w.name, w.x, barY - 6);
    }
  }

  // Thought bubble under player's animal (bigger, cleaner!)
  if (w.isPlayer) {
    const tag = w.activeRuleLabel.split("→")[1]?.trim() || w.activeRuleLabel;
    ctx.save();
    ctx.font = "900 13.5px sans-serif";
    const tw = ctx.measureText(tag).width + 20;
    const bx = w.x - tw / 2, by = w.y + w.radius + 16;
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#ff4d1a"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(bx, by, tw, 25, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#c9380a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(tag, w.x, by + 13);
    ctx.restore();
  }
}
