// Submarine Rescue — v3 (Waves + Boss + Particles + PowerUps + Ranking)
(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const dpr = Math.max(1, window.devicePixelRatio || 1);

  let W = 0, H = 0;
  function resize() {
    W = Math.floor(window.innerWidth * dpr);
    H = Math.floor(window.innerHeight * dpr);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  // HUD
  const elWave = document.getElementById('wave');
  const elScore = document.getElementById('score');
  const elRescued = document.getElementById('rescued');
  const elDestroyed = document.getElementById('destroyed');
  const oxyFill = document.getElementById('oxygenFill');
  const btnStart = document.getElementById('btnStart');
  const btnPause = document.getElementById('btnPause');
  const btnSound = document.getElementById('btnSound');
  const powerupText = document.getElementById('powerupText');

  // Overlay
  const overlay = document.getElementById('overlay');
  const ovTitle = document.getElementById('ovTitle');
  const ovStats = document.getElementById('ovStats');
  const ovInput = document.getElementById('ovInput');
  const rankList = document.getElementById('rankList');
  const btnRestart = document.getElementById('btnRestart');
  const btnClose = document.getElementById('btnClose');
  const btnSaveScore = document.getElementById('btnSaveScore');
  const playerNameInput = document.getElementById('playerName');

  // Audio
  const sndSonar = document.getElementById('sndSonar');
  const sndTorpedo = document.getElementById('sndTorpedo');
  const sndExplosion = document.getElementById('sndExplosion');
  const sndRescue = document.getElementById('sndRescue');
  const sndOxygen = document.getElementById('sndOxygen');
  let soundOn = true;

  btnSound.addEventListener('click', () => {
    soundOn = !soundOn;
    btnSound.textContent = `Som: ${soundOn ? 'ON' : 'OFF'}`;
    if (!soundOn) { try { sndSonar.pause(); sndSonar.currentTime = 0; } catch(e){} }
    else if (running) { try { sndSonar.play(); } catch(e){} }
  });

  // World
  const surfaceHeight = 60 * dpr;
  const friction = 0.92;

  // Player
  const player = {
    x: 200 * dpr, y: 200 * dpr, w: 84 * dpr, h: 30 * dpr,
    vx: 0, vy: 0, speed: 0.9 * dpr, dir: 1,
    ox: 100, oxMax: 100,
    fireCooldown: 0, fireRateMs: 180,
    doubleShot: false, doubleShotTimer: 0,
  };

  // State
  let score = 0, rescued = 0, killCount = 0;
  let running = false, paused = false;
  let lastTime = 0;
  let key = {};
  let bullets = [], enemies = [], enemyBullets = [], fishes = [], divers = [], particles = [], powerups = [];
  let spawnTimers = { enemy: 0, fish: 0, diver: 0, power: 8000 };
  let wave = 1;
  let toKillThisWave = 10;
  let boss = null;

  // Mobile controls
  const mobile = {
    joystick: document.getElementById('joystick'),
    stick: document.getElementById('stick'),
    fireBtn: document.getElementById('btnFire'),
    firing: false,
    touching: false,
    input: {x:0,y:0},
  };

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }

  function reset() {
    score = 0; rescued = 0; killCount = 0;
    bullets.length = 0; enemies.length = 0; enemyBullets.length = 0; fishes.length = 0; divers.length = 0; particles.length = 0; powerups.length = 0;
    player.x = W*0.2; player.y = H*0.5; player.vx = 0; player.vy = 0; player.dir = 1;
    player.ox = player.oxMax; player.fireCooldown = 0; player.doubleShot = false; player.doubleShotTimer = 0;
    spawnTimers = { enemy: 0, fish: 0, diver: 0, power: 8000 };
    wave = 1; toKillThisWave = 10; boss = null;
    updateHUD();
  }

  function updateHUD() {
    elWave.textContent = wave;
    elScore.textContent = score;
    elRescued.textContent = rescued;
    elDestroyed.textContent = killCount;
    oxyFill.style.width = (clamp(player.ox / player.oxMax, 0, 1) * 100) + '%';
    powerupText.textContent = player.doubleShot ? `Tiro Duplo: ${Math.ceil(player.doubleShotTimer/1000)}s` : '';
  }

  // Visual helpers
  function drawSurfaceAndSeabed() {
    // água
    ctx.fillStyle = '#073047';
    ctx.fillRect(0, 0, W, H);

    // superfície
    ctx.fillStyle = '#2fb1e2';
    ctx.fillRect(0, 0, W, surfaceHeight);

    // ondas
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    const amp = 6 * dpr, waveLen = 140 * dpr;
    for (let x = 0; x <= W; x += 8 * dpr) {
      const y = surfaceHeight - 12 * dpr + Math.sin((x + Date.now()*0.2) / waveLen) * amp;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // fundo areia
    const seabedTop = H - 80 * dpr;
    const grad = ctx.createLinearGradient(0, seabedTop, 0, H);
    grad.addColorStop(0, '#3b2f2f');
    grad.addColorStop(1, '#5a463b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, seabedTop, W, H - seabedTop);

    // algas simples
    const t = Date.now() * 0.001;
    ctx.fillStyle = '#1f6a4f';
    for (let i=0;i<8;i++){
      const x = (i+0.5) * (W/8);
      const sway = Math.sin(t + i)*6*dpr;
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.quadraticCurveTo(x + sway, seabedTop + 20*dpr, x, seabedTop - 30*dpr);
      ctx.quadraticCurveTo(x - sway, seabedTop - 60*dpr, x, seabedTop - 80*dpr);
      ctx.lineWidth = 6*dpr;
      ctx.strokeStyle = '#2a8a68';
      ctx.stroke();
    }
  }

  function roundedCapsule(x, y, w, h, r) {
    if (w < 2*r) r = w/2;
    if (h < 2*r) r = h/2;
    ctx.beginPath();
    ctx.moveTo(x+r, y);
    ctx.arcTo(x+w, y, x+w, y+h, r);
    ctx.arcTo(x+w, y+h, x, y+h, r);
    ctx.arcTo(x, y+h, x, y, r);
    ctx.arcTo(x, y, x+w, y, r);
    ctx.closePath();
  }

  function drawSubmarine(s, primary='#f5d142', accent='#b88c1a') {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.dir, 1);

    const w = s.w, h = s.h;
    // corpo em cápsula
    ctx.fillStyle = primary;
    roundedCapsule(-w/2, -h/2, w, h, 14*dpr);
    ctx.fill();

    // cabine com periscópio
    ctx.fillStyle = '#2d3e50';
    roundedCapsule(-w*0.1, -h*0.78, w*0.32, h*0.55, 8*dpr); ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillRect(w*0.02, -h*1.05, 3*dpr, h*0.35);
    ctx.beginPath(); ctx.arc(w*0.02, -h*1.08, 5*dpr, 0, Math.PI*2); ctx.fill();

    // barbatanas
    ctx.fillStyle = accent;
    roundedCapsule(-w*0.45, 0, w*0.12, h*0.5, 6*dpr); ctx.fill(); // traseira
    roundedCapsule(w*0.1, h*0.35, w*0.22, h*0.18, 6*dpr); ctx.fill(); // inferior

    // canhão frontal
    ctx.fillStyle = accent;
    roundedCapsule(w*0.35, -3*dpr, 18*dpr, 6*dpr, 3*dpr); ctx.fill();

    ctx.restore();
  }

  function drawEnemy(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.dir, 1);
    const w = e.w, h = e.h;
    ctx.fillStyle = e.color;
    roundedCapsule(-w/2, -h/2, w, h, 12*dpr); ctx.fill();
    ctx.fillStyle = '#1a1a1a';
    roundedCapsule(-w*0.16, -h*0.64, w*0.28, h*0.5, 6*dpr); ctx.fill();
    ctx.restore();
  }

  function drawBoss(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.dir, 1);
    const w = b.w, h = b.h;
    // corpo
    ctx.fillStyle = '#b9f1ff';
    roundedCapsule(-w/2, -h/2, w, h, 26*dpr); ctx.fill();
    // detalhes
    ctx.fillStyle = '#3a5a6b';
    roundedCapsule(-w*0.2, -h*0.6, w*0.4, h*0.5, 10*dpr); ctx.fill();
    ctx.restore();

    // HP bar
    const barW = 200*dpr, barH = 10*dpr;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(b.x - barW/2, b.y - h/2 - 18*dpr, barW, barH);
    const hpPct = Math.max(0, b.hp / b.hpMax);
    ctx.fillStyle = '#ff5e5e';
    ctx.fillRect(b.x - barW/2, b.y - h/2 - 18*dpr, barW * hpPct, barH);
  }

  function drawFish(f) {
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(f.dir, 1);
    const grad = ctx.createLinearGradient(-f.size, 0, f.size, 0);
    grad.addColorStop(0, f.colorA);
    grad.addColorStop(1, f.colorB);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, f.size*1.25, f.size*0.7, 0, 0, Math.PI*2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-f.size*1.25, 0);
    ctx.lineTo(-f.size*1.9, -f.size*0.45);
    ctx.lineTo(-f.size*1.9, f.size*0.45);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBullet(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = b.enemy ? '#ff9a9a' : '#a2f3ff';
    roundedCapsule(-5*dpr, -2*dpr, 10*dpr, 4*dpr, 2*dpr); ctx.fill();
    ctx.restore();
  }

  function drawPowerup(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = p.type === 'oxygen' ? '#6dffb8' : '#ffd23d';
    roundedCapsule(-10*dpr, -6*dpr, 20*dpr, 12*dpr, 6*dpr);
    ctx.fill();
    ctx.restore();
  }

  function spawnFish() {
    const size = (6 + Math.random()*10)*dpr;
    const y = surfaceHeight + (Math.random()*(H - surfaceHeight - 40*dpr)) ;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const x = dir === 1 ? -40*dpr : W + 40*dpr;
    const speed = (0.3 + Math.random()*0.6) * dpr * dir;
    const palette = Math.random() < 0.5 ? ['#58d3ff', '#53ff93'] : ['#5db1ff', '#88ffd2'];
    fishes.push({x, y, size, dir, speed, colorA: palette[0], colorB: palette[1]});
  }

  function enemyColorByKills(k) {
    if (k >= 20) return '#ff2e2e';
    if (k >= 12) return '#ff7a1a';
    if (k >= 6)  return '#ffd23d';
    return '#ffffff';
  }

  function spawnEnemy() {
    const y = surfaceHeight + 40*dpr + Math.random()*(H - surfaceHeight - 140*dpr);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const x = dir === 1 ? -60*dpr : W + 60*dpr;
    const baseSpeed = (0.6 + wave*0.1) + Math.min(2.0, killCount * 0.04);
    const speed = baseSpeed * dpr * dir;
    const w = 76 * dpr, h = 28 * dpr;
    const color = enemyColorByKills(killCount);
    enemies.push({x, y, w, h, dir, speed, color, hp: 1});
  }

  function spawnDiver() {
    const x = 60*dpr + Math.random()*(W - 120*dpr);
    const y = surfaceHeight + 60*dpr + Math.random()*(H - surfaceHeight - 160*dpr);
    divers.push({x, y});
  }

  function spawnPowerup() {
    const type = Math.random() < 0.5 ? 'oxygen' : 'double';
    const x = 60*dpr + Math.random()*(W - 120*dpr);
    const y = surfaceHeight + 60*dpr + Math.random()*(H - surfaceHeight - 160*dpr);
    powerups.push({x, y, type, vy: (Math.random()*0.2-0.1)*dpr});
  }

  function spawnBoss() {
    const y = surfaceHeight + 120*dpr;
    const dir = -1;
    const x = W + 200*dpr;
    boss = { x, y, w: 240*dpr, h: 80*dpr, dir, speed: 0.8*dpr*dir, hp: 20 + wave*8, hpMax: 20 + wave*8, fireTimer: 0 };
  }

  function fire(from, dir, enemy=false, spread=0) {
    const speed = enemy ? 3.0*dpr : 4.8*dpr;
    const bullet = (offsetY=0) => ({
      x: from.x + (dir>0 ? from.w*0.35 : -from.w*0.35),
      y: from.y + offsetY,
      vx: speed * dir,
      vy: 0,
      enemy,
    });
    bullets.push(bullet(0));
    if (!enemy && spread && player.doubleShot) {
      bullets.push(bullet(6*dpr));
      bullets.push(bullet(-6*dpr));
    }
    if (soundOn) {
      try { (enemy ? sndExplosion : sndTorpedo).currentTime = 0; (enemy ? sndExplosion : sndTorpedo).play(); } catch(e){}
    }
  }

  function explode(x, y, color='#a2f3ff', amount=10) {
    for (let i=0;i<amount;i++) {
      particles.push({
        x, y,
        vx: (Math.random()-0.5)*2*dpr,
        vy: (Math.random()-0.5)*2*dpr,
        life: 600 + Math.random()*400,
        color,
        size: 2*dpr
      });
    }
  }

  // Input teclado
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { key['Space'] = true; e.preventDefault(); }
    else key[e.code] = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') key['Space'] = false;
    else key[e.code] = false;
  });

  // Joystick móvel
  (function setupJoystick(){
    const joy = mobile.joystick, stick = mobile.stick;
    function setStick(x,y) { stick.style.left = x + 'px'; stick.style.top = y + 'px'; }
    function resetStick() { setStick(joy.clientWidth/2 - stick.clientWidth/2, joy.clientHeight/2 - stick.clientHeight/2); }
    function handle(e){
      const rect = joy.getBoundingClientRect();
      const t = e.touches ? e.touches[0] : e;
      const x = t.clientX - rect.left, y = t.clientY - rect.top;
      const cx = rect.width/2, cy = rect.height/2;
      const dx = clamp(x - cx, -rect.width/2, rect.width/2);
      const dy = clamp(y - cy, -rect.height/2, rect.height/2);
      setStick(cx + dx - stick.clientWidth/2, cy + dy - stick.clientHeight/2);
      mobile.input.x = dx / (rect.width/2);
      mobile.input.y = dy / (rect.height/2);
      mobile.touching = true;
    }
    function end(){ mobile.touching = false; mobile.input.x = 0; mobile.input.y = 0; resetStick(); }
    joy.addEventListener('touchstart', handle, {passive:false});
    joy.addEventListener('touchmove', handle, {passive:false});
    joy.addEventListener('touchend', end);
    joy.addEventListener('touchcancel', end);
    resetStick();
  })();

  // Botão de fogo mobile
  mobile.fireBtn.addEventListener('touchstart', () => { mobile.firing = true; }, {passive:true});
  mobile.fireBtn.addEventListener('touchend', () => { mobile.firing = false; }, {passive:true});

  // Botões
  btnStart.addEventListener('click', async () => {
    if (!running) {
      reset();
      running = true; paused = false;
      try { if (soundOn) await sndSonar.play(); } catch(e) {}
      lastTime = performance.now();
      requestAnimationFrame(loop);
    } else { reset(); }
  });
  btnPause.addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    btnPause.textContent = paused ? 'Retomar' : 'Pausar';
    if (!paused) lastTime = performance.now();
  });

  function rectsOverlap(a, b) {
    return !(a.x + a.w/2 < b.x - b.w/2 ||
             a.x - a.w/2 > b.x + b.w/2 ||
             a.y + a.h/2 < b.y - b.h/2 ||
             a.y - a.h/2 > b.y + b.h/2);
  }

  function update(dt) {
    // Movimento
    let ax = 0, ay = 0;
    if (key['ArrowLeft'] || key['KeyA']) ax -= player.speed;
    if (key['ArrowRight'] || key['KeyD']) ax += player.speed;
    if (key['ArrowUp'] || key['KeyW']) ay -= player.speed;
    if (key['ArrowDown'] || key['KeyS']) ay += player.speed;
    if (mobile.touching) { ax += mobile.input.x * player.speed * 1.6; ay += mobile.input.y * player.speed * 1.6; }

    player.vx = (player.vx + ax) * friction;
    player.vy = (player.vy + ay) * friction;
    player.x += player.vx * dt * 0.1;
    player.y += player.vy * dt * 0.1;

    const minY = surfaceHeight + player.h/2;
    if (player.y < minY) player.y = minY;
    if (player.y > H - player.h/2) player.y = H - player.h/2;
    if (player.x < player.w/2) player.x = player.w/2;
    if (player.x > W - player.w/2) player.x = W - player.w/2;

    if (player.vx > 0.3) player.dir = 1;
    if (player.vx < -0.3) player.dir = -1;

    // Oxigênio
    if (player.y <= surfaceHeight + player.h/2 + 2*dpr) {
      player.ox = Math.min(player.oxMax, player.ox + 12.5 * dt / 1000);
      if (soundOn && Math.random() < 0.02) { try { sndOxygen.currentTime = 0; sndOxygen.play(); } catch(e){} }
    } else {
      player.ox -= 3.2 * dt / 1000;
      if (player.ox <= 0) { gameOver(); return; }
    }

    // Tiro contínuo
    player.fireCooldown -= dt;
    if ((key['Space'] || mobile.firing) && player.fireCooldown <= 0) {
      fire(player, player.dir, false, 1);
      player.fireCooldown = player.doubleShot ? 150 : 180;
    }

    // Atualiza power-up ativo
    if (player.doubleShot) {
      player.doubleShotTimer -= dt;
      if (player.doubleShotTimer <= 0) player.doubleShot = false;
    }

    // Balas
    bullets.forEach(b => { b.x += b.vx * dt * 0.1; b.y += b.vy * dt * 0.1; });
    bullets = bullets.filter(b => b.x > -100*dpr && b.x < W + 100*dpr);

    // Partículas
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= dt;
    });
    particles = particles.filter(p => p.life > 0);

    // Inimigos
    enemies.forEach(e => {
      e.x += e.speed * dt * 0.06;
      const pShoot = (0.0015 + wave*0.0004) + killCount*0.00015;
      if (Math.random() < pShoot) fire(e, e.dir, true);
    });
    enemies = enemies.filter(e => e.x > -140*dpr && e.x < W + 140*dpr);

    // Boss
    if (boss) {
      boss.x += boss.speed * dt * 0.06;
      if (boss.dir < 0 && boss.x < W*0.75) boss.dir = 1;
      if (boss.dir > 0 && boss.x > W*0.9) boss.dir = -1;
      boss.y += Math.sin(Date.now()/500) * 0.3 * dpr;
      boss.fireTimer -= dt;
      if (boss.fireTimer <= 0) {
        boss.fireTimer = 900 - wave*20;
        for (let off=-1; off<=1; off++) {
          enemyBullets.push({ x: boss.x - boss.w*0.35, y: boss.y + off*10*dpr, vx: -3.2*dpr, vy: off*0.6*dpr, enemy: true });
        }
      }
    }

    // Tiros inimigos
    enemyBullets.forEach(b => { b.x += b.vx * dt * 0.1; b.y += b.vy * dt * 0.1; });
    enemyBullets = enemyBullets.filter(b => b.x > -120*dpr && b.x < W + 120*dpr && b.y > surfaceHeight && b.y < H);

    // Peixes decor
    fishes.forEach(f => { f.x += f.speed * dt * 0.06; });
    fishes = fishes.filter(f => f.x > -100*dpr && f.x < W + 100*dpr);

    // Mergulhadores
    divers.forEach(d => { d.y += Math.sin(Date.now()/500 + d.x*0.01) * 0.08 * dpr; });

    // Powerups
    powerups.forEach(p => { p.y += p.vy; p.vy += (Math.random()*0.04 - 0.02)*dpr; });
    powerups = powerups.filter(p => p.y > surfaceHeight && p.y < H);

    // Spawns (sem boss)
    spawnTimers.enemy -= dt;
    spawnTimers.fish -= dt;
    spawnTimers.diver -= dt;
    spawnTimers.power -= dt;
    if (!boss) {
      if (spawnTimers.enemy <= 0) { spawnEnemy(); spawnTimers.enemy = 1200 - Math.min(900, killCount*25) - wave*20; }
      if (spawnTimers.fish <= 0) { spawnFish(); spawnTimers.fish = 900 + Math.random()*1200; }
      if (spawnTimers.diver <= 0) { spawnDiver(); spawnTimers.diver = 4800 + Math.random()*4200; }
      if (spawnTimers.power <= 0) { spawnPowerup(); spawnTimers.power = 12000 + Math.random()*8000; }
    }

    // Colisões: balas do player vs inimigos
    for (let i = enemies.length-1; i>=0; i--) {
      const e = enemies[i];
      const eRect = {x:e.x, y:e.y, w:e.w, h:e.h};
      let hit = false;
      for (let j = bullets.length-1; j>=0; j--) {
        const b = bullets[j];
        if (b.enemy) continue;
        const bRect = {x:b.x, y:b.y, w:12*dpr, h:6*dpr};
        if (rectsOverlap(eRect, bRect)) { bullets.splice(j,1); hit = true; explode(e.x, e.y, '#ffd23d', 8); break; }
      }
      if (hit) {
        enemies.splice(i,1);
        score += 10;
        killCount += 1;
        if (soundOn) { try { sndExplosion.currentTime = 0; sndExplosion.play(); } catch(e){} }
        toKillThisWave -= 1;
        if (toKillThisWave <= 0 && !boss) spawnBoss();
      }
    }

    // Colisões: balas do player vs boss
    if (boss) {
      const bRect = {x:boss.x, y:boss.y, w:boss.w, h:boss.h};
      for (let j = bullets.length-1; j>=0; j--) {
        const b = bullets[j];
        if (b.enemy) continue;
        const r = {x:b.x, y:b.y, w:10*dpr, h:4*dpr};
        if (rectsOverlap(bRect, r)) {
          bullets.splice(j,1);
          boss.hp -= 1;
          explode(b.x, b.y, '#a2f3ff', 5);
          if (boss.hp <= 0) {
            explode(boss.x, boss.y, '#ff9a9a', 30);
            score += 100;
            if (soundOn) { try { sndExplosion.currentTime = 0; sndExplosion.play(); } catch(e){} }
            boss = null;
            wave += 1;
            toKillThisWave = 10 + wave*4;
          }
        }
      }
    }

    // Colisão: tiros inimigos vs player
    const pRect = {x:player.x, y:player.y, w:player.w, h:player.h};
    for (let i = enemyBullets.length-1; i>=0; i--) {
      const b = enemyBullets[i];
      const r = {x:b.x, y:b.y, w:12*dpr, h:6*dpr};
      if (rectsOverlap(pRect, r)) {
        enemyBullets.splice(i,1);
        player.ox = Math.max(0, player.ox - 15);
        explode(player.x, player.y, '#a2f3ff', 8);
        if (soundOn) { try { sndExplosion.currentTime = 0; sndExplosion.play(); } catch(e){} }
        if (player.ox <= 0) { gameOver(); return; }
      }
    }

    // Resgate
    for (let i = divers.length-1; i>=0; i--) {
      const d = divers[i];
      const dRect = {x:d.x, y:d.y, w:12*dpr, h:24*dpr};
      if (rectsOverlap(pRect, dRect)) {
        divers.splice(i,1);
        rescued += 1;
        score += 5;
        if (soundOn) { try { sndRescue.currentTime = 0; sndRescue.play(); } catch(e){} }
      }
    }

    // Coleta de Powerups
    for (let i = powerups.length-1; i>=0; i--) {
      const p = powerups[i];
      const r = {x:p.x, y:p.y, w:20*dpr, h:12*dpr};
      if (rectsOverlap(pRect, r)) {
        powerups.splice(i,1);
        if (p.type === 'oxygen') {
          player.ox = Math.min(player.oxMax, player.ox + 35);
          if (soundOn) { try { sndOxygen.currentTime = 0; sndOxygen.play(); } catch(e){} }
        } else {
          player.doubleShot = true;
          player.doubleShotTimer = 10000; // 10s
        }
      }
    }

    updateHUD();
  }

  function draw() {
    drawSurfaceAndSeabed();

    // bolhas
    for (let i=0;i<8;i++){
      const x = (i*W/8 + (Date.now()*0.02 % (W/8))) % W;
      const y = surfaceHeight + (i*37 % (H-surfaceHeight));
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.arc(x, y, 3*dpr, 0, Math.PI*2); ctx.fill();
    }

    fishes.forEach(drawFish);
    divers.forEach(d => {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = '#ffef8a';
      roundedCapsule(-6*dpr, -12*dpr, 12*dpr, 24*dpr, 4*dpr); ctx.fill();
      ctx.fillStyle = '#ffe0b3';
      ctx.beginPath(); ctx.arc(0, -16*dpr, 6*dpr, 0, Math.PI*2); ctx.fill();
      ctx.restore();
    });
    enemies.forEach(drawEnemy);
    if (boss) drawBoss(boss);
    bullets.forEach(drawBullet);
    enemyBullets.forEach(drawBullet);
    powerups.forEach(drawPowerup);

    // partículas
    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life/800));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI*2); ctx.fill();
      ctx.globalAlpha = 1;
    });

    drawSubmarine(player);
  }

  function loop(t) {
    if (!running) return;
    const dt = Math.min(50, t - lastTime);
    lastTime = t;
    if (!paused) { update(dt); draw(); }
    else {
      draw();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0,0,W,H);
      ctx.fillStyle = '#fff';
      ctx.font = (28*dpr) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Pausado', W/2, H/2);
    }
    requestAnimationFrame(loop);
  }

  // Ranking Local
  function loadRanking() {
    try { return JSON.parse(localStorage.getItem('subRescueRanking') || '[]'); } catch(e){ return []; }
  }
  function saveRanking(list) {
    try { localStorage.setItem('subRescueRanking', JSON.stringify(list)); } catch(e){}
  }
  function showRanking() {
    const list = loadRanking().sort((a,b) => b.score - a.score).slice(0,10);
    rankList.innerHTML = '';
    list.forEach((r,i) => {
      const li = document.createElement('li');
      li.textContent = `${i+1}. ${r.name} — ${r.score} pts (Fase ${r.wave})`;
      rankList.appendChild(li);
    });
  }

  function openOverlay(title, stats, askName) {
    ovTitle.textContent = title;
    ovStats.textContent = stats;
    ovInput.classList.toggle('hidden', !askName);
    playerNameInput.value = '';
    showRanking();
    overlay.classList.remove('hidden');
  }
  function closeOverlay() { overlay.classList.add('hidden'); }

  btnRestart.addEventListener('click', () => { closeOverlay(); if (!running) { btnStart.click(); } });
  btnClose.addEventListener('click', closeOverlay);
  btnSaveScore.addEventListener('click', () => {
    const name = (playerNameInput.value || 'Player').slice(0,20);
    const list = loadRanking();
    list.push({ name, score, wave });
    saveRanking(list);
    showRanking();
    ovInput.classList.add('hidden');
  });

  function gameOver() {
    running = false;
    try { sndSonar.pause(); } catch(e){}
    draw();
    openOverlay(
      'Fim de Jogo',
      `Pontos: ${score}  •  Resgatados: ${rescued}  •  Destruídos: ${killCount}  •  Fase: ${wave}`,
      true
    );
  }

})();
