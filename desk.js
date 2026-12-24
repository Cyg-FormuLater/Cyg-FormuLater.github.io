(() => {
  const night = { sun: 0x91baff, power: 0.42, height: 4, sky: 0xc2cffa, fill: 1.04, bounce: 0.68, lamp: 15, glass: 0x101b42, tint: 0.83, plaster: 0.09 };
  const morning = { sun: 0xffd9a3, power: 2.32, height: 5.2, sky: 0xe2f1ff, fill: 1.75, bounce: 0.86, lamp: 0, glass: 0xffe7b5, tint: 0.14, plaster: 0.24 };
  const afternoon = { sun: 0xfff2d9, power: 2.05, height: 7.8, sky: 0xecf6ff, fill: 1.72, bounce: 0.84, lamp: 0, glass: 0xfff2d9, tint: 0, plaster: 0.22 };
  const dusk = { sun: 0xffad72, power: 1.8, height: 3.7, sky: 0xffddcf, fill: 1.25, bounce: 0.76, lamp: 8, glass: 0xff925c, tint: 0.32, plaster: 0.17 };
  const cycle = [[0, night], [5, night], [8, morning], [10, morning],
    [13, afternoon], [15, afternoon], [17, dusk], [18, night], [24, night]];

  function lightingAt(now) {
    const hour = now.getHours() + now.getMinutes() / 60;
    const i = cycle.findIndex(([at]) => at > hour);
    const [start, a] = cycle[i - 1], [end, b] = cycle[i];
    const x = (hour - start) / (end - start);
    return { a, b, t: x * x * (3 - 2 * x) };
  }

  function watchLighting(draw) {
    let timer;
    function refresh() {
      clearTimeout(timer);
      if (document.hidden) return;
      draw(lightingAt(new Date()));
      timer = setTimeout(refresh, 60000 - Date.now() % 60000);
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }

  // Stills captured from this scene at the four lighting presets.
  const photo = document.querySelector(".desk-art");
  const phases = new Map([[night, "night"], [morning, "morning"],
    [afternoon, "afternoon"], [dusk, "dusk"]]);
  // Sample the same clock as the desk. Keep diagram inks and screenshots intact.
  const pageColors = new Map([
    //             page       paper      window     shadow     edge       accent
    [morning,   ["#f9e8cd", "#fff9eb", "#ffedbf", "#e5c2a9", "#d1ac86", "#365d47"]],
    [afternoon, ["#fff9f1", "#fffdfa", "#fff4dc", "#e4e4ee", "#dfcec1", "#355749"]],
    [dusk,      ["#f3ccaf", "#ffefdd", "#ffdaa3", "#d89c98", "#bf8975", "#724335"]],
    [night,     ["#e1bd9e", "#fae7ce", "#ffe0a2", "#ad8c94", "#ae7e65", "#533934"]],
  ]);
  const tones = ["beige", "paper", "window-light", "room-shade", "line-strong", "green-deep"];
  function lightPage(a, b, t) {
    const from = pageColors.get(a), to = pageColors.get(b);
    tones.forEach((name, i) => {
      const color = a === b || !t ? from[i] :
        "color-mix(in srgb, " + from[i] + ", " + to[i] + " " + t*100 + "%)";
      document.body.style.setProperty("--" + name, color);
    });
  }

  function stillFrame(phase) {
    const name = phases.get(phase);
    const picture = document.createElement("picture");
    picture.dataset.phase = name;
    for (const [media, crop] of [["(max-width: 880px)", "phone"],
      ["(min-aspect-ratio: 9/5)", "wide"]]) {
      const source = document.createElement("source");
      source.media = media;
      source.srcset = "assets/desk-" + crop + "-" + name + ".webp" + (phase === night ? "?v=ceiling1" : "");
      picture.append(source);
    }
    const image = new Image();
    image.alt = "";
    image.fetchPriority = "high";
    picture.append(image);
    image.src = "assets/desk-desktop-" + name + ".webp" + (phase === night ? "?v=ceiling1" : "");
    return picture;
  }
  function lightPhoto({ a, b, t }) {
    if (photo.closest(".live") || document.documentElement.classList.contains("scene-loading")) return;
    lightPage(a, b, t);
    const layers = a === b || !t ? [a] : [a, b];
    const frames = layers.map(phase =>
      photo.querySelector('picture[data-phase="' + phases.get(phase) + '"]') || stillFrame(phase));
    for (const frame of photo.querySelectorAll("picture")) {
      if (!frames.includes(frame)) frame.remove();
    }
    frames.forEach((frame, i) => {
      frame.style.opacity = i ? t : 1;
      if (!frame.parentNode) photo.insertBefore(frame, photo.querySelector(".tip-jar"));
    });
  }
  if (photo) {
    watchLighting(lightPhoto);
    document.addEventListener("desk-timeout", () => lightPhoto(lightingAt(new Date())), { once: true });
  }

  const html = document.documentElement.classList;
  const status = document.getElementById("deskStatus");
  function showPhoto(reason) {
    if (status && reason) status.textContent = reason;
    html.remove("scene-loading");
    html.add("view-2d");
    if (photo) lightPhoto(lightingAt(new Date()));
  }
  if (html.contains("view-2d")) return;
  const root = document.querySelector("#top"),
    stage = root.querySelector(".desk"),
    copy = stage.querySelector(".intro");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const minimal = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
  const constrained = lowPowerDevice || navigator.connection?.saveData === true;
  const handheld = matchMedia("(pointer: coarse)").matches;
  let canvas, gl;
  // A browser may still be starting its graphics process after navigation.
  // Use a fresh canvas for each attempt and let the browser choose the GPU.
  async function startGraphics() {
    const attempts = [
      [0, { antialias: !constrained, alpha: false }],
      [350, { antialias: false, alpha: false }],
      [1200, {}],
    ];
    for (const [delay, options] of attempts) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (html.contains("view-2d")) return;
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.addEventListener("webglcontextcreationerror", event => {
        console.warn("WebGL 2 startup:", event.statusMessage || "No driver details");
      }, { once: true });
      try {
        gl = canvas.getContext("webgl2", options);
        if (gl && !gl.isContextLost()) {
          loaded();
          return;
        }
      } catch (error) {
        console.warn("WebGL 2 startup:", error);
      }
    }
    showPhoto("The browser couldn’t start WebGL 2. Restart the browser and select 3D again. If it persists, check graphics acceleration.");
  }
  const loadFailure = "The 3D desk could not load. Showing 2D. Select 3D to retry.";
  let loading = 3; // Graphics context, engine and phone pages.
  let disposeScene;
  const loaded = () => {
    if (--loading !== 0) return;
    if (html.contains("view-2d")) return;
    if (!window.DeskEngine || !window.deskPages || typeof makeNoticeboard !== "function") {
      showPhoto(loadFailure);
      return;
    }
    build(window.DeskEngine).catch(error => {
      console.error("3D desk initialization failed", error);
      try { disposeScene?.(); } finally { showPhoto(loadFailure); }
    });
  };
  startGraphics();
  for (const src of ["assets/engine.min.js", "assets/phone-pages.js"]) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = loaded;
    script.onerror = () => showPhoto(loadFailure);
    document.head.append(script);
  }

  async function build(T) {
    const renderer = new T.WebGLRenderer({
      canvas,
      context: gl,
      antialias: !constrained,
    });
    renderer.shadowMap.enabled = !minimal;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(32, 1, 0.06, 65);
    scene.background = new T.Color("#ffdab9");
    const V = T.Vector3,
      pi = Math.PI;
    function place(parent, obj, x, y, z) {
      parent.add(obj);
      obj.position.set(x, y, z);
      return obj;
    }
    const group = (p, ...xyz) => place(p, new T.Group(), ...xyz);
    function mesh(p, geo, color, ...xyz) {
      const mat = color.isMaterial
        ? color
        : new T.MeshStandardMaterial({ color, roughness: 0.63 });
      const m = place(p, new T.Mesh(geo, mat), ...xyz);
      m.castShadow = !mat.transparent;
      m.receiveShadow = true;
      return m;
    }
    const box = (p, c, x, y, z, w, h, d, r = 0.04) =>
      mesh(p, new T.RoundedBoxGeometry(w, h, d, constrained ? 1 : 3, r), c, x, y, z);
    const sphere = new T.SphereGeometry(1, constrained ? 16 : 36, constrained ? 12 : 24);
    function ball(p, c, x, y, z, a, b = a, d = a) {
      const m = mesh(p, sphere, c, x, y, z);
      m.scale.set(a, b, d);
      return m;
    }
    const cyl = (p, c, x, y, z, r, h, base = r) =>
      mesh(p, new T.CylinderGeometry(r, base, h, constrained ? 20 : 48), c, x, y, z);
    const ring = (p, c, x, y, z, r, t) =>
      mesh(p, new T.TorusGeometry(r, t, constrained ? 6 : 12, constrained ? 24 : 48), c, x, y, z);
    function line(p, c, r, ...points) {
      const path = new T.CatmullRomCurve3(points.map((a) => new V(...a)));
      return mesh(p, new T.TubeGeometry(path, constrained ? 16 : 32, r, constrained ? 6 : 10), c, 0, 0, 0);
    }
    function paint(draw, w = 1024, h = 512, options) {
      const bitmap = document.createElement("canvas");
      bitmap.width = w;
      bitmap.height = h;
      const ctx = bitmap.getContext("2d", options);
      draw(ctx, w, h);
      const map = new T.CanvasTexture(bitmap);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = constrained ? 1 : 4;
      return map;
    }
    function label(p, x, y, z, w, h, draw) {
      const mat = new T.MeshBasicMaterial({
        map: paint(draw),
        transparent: true,
        depthWrite: false,
      });
      return mesh(p, new T.PlaneGeometry(w, h), mat, x, y, z);
    }
    const cream = "#fff2d5",
      mint = "#81c7ac",
      peach = "#ff946f",
      gold = "#f6bc53",
      ink = "#493146",
      lilac = "#bb9adc",
      pink = "#ffaac0";
    let seed = 147;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const grain = paint(
      (c, w, h) => {
        const data = c.createImageData(w, h);
        for (let i = 0; i < data.data.length; i += 4) {
          const value = 200 + 55 * random();
          data.data.set([value, value, value, 255], i);
        }
        c.putImageData(data, 0, 0);
      },
      512,
      512,
    );
    grain.colorSpace = "";
    const finish = (color, scale = 0.008, roughness = 0.72, metalness = 0) =>
      new T.MeshStandardMaterial({
        color,
        roughness,
        metalness,
        bumpMap: grain,
        bumpScale: scale,
      });
    const brass = finish("#e6ba84", 0.002, 0.3, 0.47);
    const enamel = finish("#acc594", 0.004, 0.44, 0.08);
    const sun = place(scene, new T.DirectionalLight(0xffedd1, 1.76), 7, 8, 4);
    sun.target.position.set(0, 0, 0.45);
    scene.add(sun.target);
    sun.castShadow = !minimal;
    Object.assign(sun.shadow.camera, {
      left: -8,
      right: 10,
      top: 9,
      bottom: -6,
      near: 0.1,
      far: 40,
    });
    const shadowSize = constrained ? 768 : handheld ? 1024 : 1536;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.normalBias = 0.009;
    sun.shadow.radius = constrained ? 1.5 : 3;
    const ambient = new T.HemisphereLight(0xfff4ed, 0xffb18e, 1.62);
    scene.add(ambient);
    // A broad overhead source fills the walls and furniture without a second shadow map.
    const ceiling = place(scene, new T.PointLight(0xffebd5, 0, 24, 2), 2.8, 9.6, 5.6);
    const bounce = place(scene, new T.DirectionalLight(0xffdbab, 1), 3, 4, 5);
    const wall = paint(
      (c, w, h) => {
        const base = c.createLinearGradient(0, h * 0.65, w, h * 0.35);
        base.addColorStop(0, "#ae7064");
        base.addColorStop(0.48, "#efad8a");
        base.addColorStop(1, "#ffdfb0");
        c.fillStyle = base;
        c.fillRect(0, 0, w, h);

        const shade = c.createLinearGradient(0, h - 150, 0, h);
        shade.addColorStop(0, "#ad5c3000");
        shade.addColorStop(1, "#a7542a63");
        c.fillStyle = shade;
        c.fillRect(0, h - 150, w, 150);
        const data = c.getImageData(0, 0, w, h);
        for (let i = 0; i < data.data.length; i += 4) {
          const v = (random() - 0.5) * 16;
          for (let j = 0; j < 3; j++) data.data[i + j] += v;
        }
        c.putImageData(data, 0, 0);
      },
      2048,
      1152,
    );
    wall.repeat.set(42 / 18, 14.625 / 10.125);
    wall.offset.y = -4.5 / 10.125;
    wall.offset.x = (1 - wall.repeat.x) / 2;
    const wallBounce = paint((c, w, h) => {
      const light = c.createLinearGradient(w * 0.3, 0, w * 0.93, 0);
      light.addColorStop(0, "#000000");
      light.addColorStop(0.43, "#935132");
      light.addColorStop(1, "#fff0bc");
      c.fillStyle = light;
      c.fillRect(0, 0, w, h);
    }, 1024, 576);
    wallBounce.repeat.copy(wall.repeat);
    wallBounce.offset.copy(wall.offset);
    const backWall = mesh(
      scene,
      new T.PlaneGeometry(42, 14.625),
      new T.MeshStandardMaterial({
        map: wall,
        emissiveMap: wallBounce,
        emissive: 0xffffff,
        emissiveIntensity: 0.29,
      }),
      0,
      2.81,
      -2.5,
    );
    const wood = paint(
      (c, w, h) => {
        c.fillStyle = "#efad7a";
        c.fillRect(0, 0, w, h);
        for (let i = 0; i < 4600; i++) {
          const y = random() * h,
            x = random() * w;
          c.strokeStyle = i % 2 ? "#9c4d231a" : "#fff4c726";
          c.lineWidth = 0.35 + random() * 2;
          c.beginPath();
          c.moveTo(x, y);
          c.bezierCurveTo(
            x + 120,
            y + Math.sin(y * 0.064) * 7,
            x + 280,
            y - 4,
            x + random() * 780,
            y + random() * 5,
          );
          c.stroke();
        }
      },
      2048,
      1024,
      { willReadFrequently: true },
    );
    wood.repeat.set(1, 1);
    wood.wrapS = wood.wrapT = 1000;
    box(
      scene,
      new T.MeshStandardMaterial({
        map: wood,
        bumpMap: wood,
        bumpScale: 0.009,
        roughness: 0.58,
      }),
      0.75,
      -0.16,
      1.82,
      13.1,
      0.32,
      8.54,
      0.1,
    );
    function shadow(p, x, y, z, w, d) {
      const spread = minimal && p !== scene && y >= 0 ? 1.5 : 1;
      const s = label(p, x - w * (spread - 1) * 0.4, y, z, w * spread, d, (c) => {
        c.scale(2, 1);
        const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
        g.addColorStop(0, "#532111cc");
        g.addColorStop(0.55, "#71301464");
        g.addColorStop(1, "#6f251400");
        c.fillStyle = g;
        c.fillRect(0, 0, 512, 512);
      });
      s.rotation.x = -pi / 2;
    }
    function contact(p, x, y, z, w, d) {
      const patch = label(p, x, y, z, w * 1.45, d * 1.48, (c) => {
        c.filter = "blur(48px)";
        c.fillStyle = "#5e261969";
        c.fillRect(166, 94, 716, 342);
      });
      patch.rotation.x = -pi / 2;
    }
    const floorY = -4.35;
    const oak = finish("#b87750", 0.012);
    const trim = finish("#ffe5bf", 0.006);
    const floorMap = paint(
      (c, w, h) => {
        c.fillStyle = "#795141";
        c.fillRect(0, 0, w, h);
        const colors = ["#bc886b", "#bd8d73", "#c89778", "#c49277", "#cca285"];
        for (let row = 0; row < 23; row++) {
          for (let col = -1; col < 6; col++) {
            const x = col * 414 + ((row * 153) % 414),
              y = row * 90;
            c.fillStyle = colors[Math.floor(random() * colors.length)];
            c.fillRect(x, y, 412, 88);
            for (let j = 0; j < 85; j++) {
              c.fillStyle = j % 2 ? "#613b270f" : "#fffcca17";
              c.fillRect(
                x + random() * 156,
                y + random() * 85,
                random() * 245,
                1 + random(),
              );
            }
          }
        }
      },
      2048,
      2048,
    );
    box(
      scene,
      new T.MeshStandardMaterial({ map: floorMap, roughness: 0.92 }),
      0,
      floorY - 0.12,
      6.35,
      35,
      0.24,
      17.85,
    );
    box(scene, trim, 0, floorY + 0.23, -2.41, 35, 0.46, 0.16);
    box(scene, oak, 0.75, -0.43, 1.82, 12.6, 0.25, 8.05);
    for (const x of [-5.13, 6.63]) {
      for (const z of [-1.77, 5.42]) {
        cyl(scene, oak, x, -2.4, z, 0.245, 3.9, 0.16);
        cyl(scene, brass, x, -4.22, z, 0.17, 0.26);
        shadow(scene, x, floorY + 0.016, z, 1.75, 1.25);
      }
    }
    box(scene, oak, 4.82, -2.23, 2.64, 3.15, 3.65, 5.84, 0.11);
    for (let i = 0; i < 3; i++) {
      box(scene, trim, 4.82, -1.12 - 1.15 * i, 5.6, 3.01, 1.07, 0.19, 0.075);
      box(scene, brass, 4.82, -1.05 - 1.15 * i, 5.76, 0.77, 0.11, 0.17, 0.05);
    }
    shadow(scene, 4.8, floorY + 0.01, 2.84, 7, 9);
    const rug = group(scene, -0.5, floorY + 0.035, 8.28);
    for (const [r, color, y] of [
      [4.92, "#8b9283", 0],
      [4.74, "#f6d9b8", 0.014],
      [4.57, "#93ad99", 0.028],
      [4.28, "#b6c8af", 0.042],
    ]) {
      cyl(rug, finish(color, 0.02, 0.98), 0, y, 0, r, 0.05).scale.z = 0.83;
    }
    const chair = group(scene, -3.45, 0, 7.72);
    chair.rotation.y = -0.25;
    shadow(chair, 0, -4.24, 0, 5, 4.5);
    for (const x of [-1.16, 1.16]) {
      for (const z of [-1.02, 1.02]) {
        const leg = cyl(chair, oak, x, -3.03, z, 0.155, 2.48, 0.115);
        leg.rotation.z = x * 0.072;
        leg.rotation.x = -z * 0.082;
      }
      cyl(chair, oak, x, -0.4, 1.08, 0.138, 3.38);
    }
    box(chair, oak, 0, -1.79, 0, 3.18, 0.26, 2.76, 0.12);
    box(chair, finish("#93bda9", 0.019), 0, -1.51, 0, 3.08, 0.4, 2.69, 0.19);
    box(chair, oak, 0, 0.77, 1.12, 3.11, 1.36, 0.28, 0.13);
    box(chair, finish("#94bfa9", 0.019), 0, 0.77, 1.27, 2.98, 1.23, 0.24, 0.11);

    const stack = group(scene, 2.55, 0, 0);
    shadow(stack, 0, 0.009, 0, 4.7, 3.2);
    [mint, peach].forEach((color, i) => {
      const b = group(stack, 0, 0.24 + i * 0.48, 0);
      b.rotation.y = [0.21, 0.34, 0.16][i];
      const w = 2.95 - i * 0.19;
      const cloth = finish(color, 0.018);
      if (i === 0) contact(b, 0, -0.234, 0, w, 1.84);
      box(b, finish(cream, 0.012), 0, 0, 0, w - 0.1, 0.36, 1.63);
      for (const y of [-0.2, 0.2]) box(b, cloth, 0, y, 0, w, 0.08, 1.76);
      box(b, cloth, 0, 0, 0.81, w, 0.47, 0.25, 0.12);

      for (const side of [-1, 1]) {
        for (let j = -7; j <= 7; j++)
          box(
            b,
            j % 2 ? "#f1d2ad" : "#ffedce",
            side * (w / 2 - 0.049),
            j * 0.021,
            0,
            0.003,
            0.006,
            1.59,
            0.001,
          );
        for (const delta of [0.22, 0.3])
          box(b, brass, side * (w / 2 - delta), 0, 0.938, 0.025, 0.31, 0.012);
      }
      if (i > 0) shadow(b, 0, -0.236, 0, w * 1.12, 1.8);
    });
    label(scene, 2.7, 2.91, -2.49, 8, 8, (c) => {
      c.scale(2, 1);
      const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, "#fff4aebe");
      g.addColorStop(1, "#ffd77300");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
    });
    const lamp = group(scene, 4.16, 0, -0.98);
    shadow(lamp, 0, 0.008, 0, 2.3, 2);
    cyl(lamp, enamel, 0, 0.11, 0, 0.64, 0.22, 0.75);
    ball(lamp, enamel, 0, 0.21, 0, 0.64, 0.13, 0.64);
    const joints = [
      [0, 0.29, 0],
      [0.34, 2.23, 0],
      [-0.83, 4.15, 0],
    ];
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = joints[i];
      cyl(lamp, enamel, x, y, z, 0.17, 0.31).rotation.x = pi / 2;
      ball(lamp, brass, x, y, 0.16, 0.087, 0.087, 0.04);
      ring(lamp, brass, x, y, 0.16, 0.111, 0.013);
      box(lamp, "#906953", x, y, 0.201, 0.079, 0.015, 0.009).rotation.z = 0.65;
      if (i)
        for (const dz of [-0.098, 0.098])
          line(
            lamp,
            enamel,
            0.068,
            [...joints[i - 1].slice(0, 2), dz],
            [x, y, dz],
          );
    }
    for (let i = 0; i < 15; i++)
      ring(
        lamp,
        brass,
        0.19 + i * 0.006,
        0.66 + i * 0.035,
        0.135,
        0.046,
        0.009,
      ).rotation.x = pi / 2;
    cyl(lamp, brass, 0, 0.055, 0, 0.75, 0.036);
    const shade = group(lamp, -0.83, 4.15, 0);
    shade.rotation.z = -0.53;
    shade.rotation.x = -0.54;
    cyl(shade, enamel, 0, -0.2, 0, 0.21, 0.42);
    cyl(shade, brass, 0, -0.33, 0, 0.24, 0.08);
    const shell = new T.CylinderGeometry(1, 1, 0.74, 64, 24, true);
    const positions = shell.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const t = 0.5 - positions.getY(i) / 0.74;
      const r = 0.287 + 0.535 * (1 - Math.max(0, 1 - t) ** 2.35);
      positions.setX(i, positions.getX(i) * r);
      positions.setZ(i, positions.getZ(i) * r);
    }
    shell.computeVertexNormals();
    mesh(shade, shell, enamel, 0, -0.72, 0);
    ring(shade, enamel, 0, -1.09, 0, 0.813, 0.045).rotation.x = pi / 2;
    const glow = new T.MeshStandardMaterial({ color: 0xeee5cd, emissive: 0xffda77 });
    const bulb = new T.MeshStandardMaterial({ color: 0xf6f3e9, emissive: 0xfffbe7 });
    cyl(shade, glow, 0, -1.092, 0, 0.8, 0.02);
    ball(
      shade,
      bulb,
      0,
      -1.11,
      0,
      0.31,
      0.18,
      0.31,
    );
    const lampLight = place(shade, new T.PointLight(0xffcc86, 3.1, 8), 0, -1.4, 0);

    function pencil(p, color, x, y, z, tilt) {
      const pen = group(p, x, y, z);
      pen.rotation.z = tilt;
      cyl(pen, color, 0, 0, 0, 0.068, 1.56);
      cyl(pen, cream, 0, 0.88, 0, 0.019, 0.2, 0.068);
      cyl(pen, ink, 0, 1, 0, 0.001, 0.06, 0.021);
      for (const y of [-0.79, -0.83, -0.87])
        ring(pen, brass, 0, y, 0, 0.072, 0.006).rotation.x = pi / 2;
      cyl(pen, brass, 0, -0.83, 0, 0.072, 0.13);
      cyl(pen, pink, 0, -0.94, 0, 0.066, 0.1);
      return pen;
    }
    const cup = group(scene, 0.45, 0, -0.68);
    shadow(cup, 0, 0.008, 0, 1.55, 1.4);
    mesh(cup, new T.CylinderGeometry(0.43, 0.36, 0.98, 48, 1, true),
      finish(lilac, 0.012), 0, 0.49, 0);
    const lining = finish("#8667a2");
    lining.side = 1;
    mesh(cup, new T.CylinderGeometry(0.39, 0.32, 0.94, 48, 1, true),
      lining, 0, 0.51, 0);
    cyl(cup, "#644c7e", 0, 0.02, 0, 0.35, 0.04);
    ring(cup, lilac, 0, 0.98, 0, 0.421, 0.038).rotation.x = pi / 2;

    [mint, peach, gold, pink, "#589ac0"].forEach((color, i) => {
      const tilt = (2 - i) * 0.064;
      const x = (i - 2) * 0.082;
      const y = 0.04 + 0.066 * Math.abs(Math.sin(tilt));
      pencil(cup, color, x - 0.99 * Math.sin(tilt),
        y + 0.99 * Math.cos(tilt), i % 2 ? 0.112 : -0.09, tilt);
    });
    const volume = group(scene, 2.55, 1.2, 0);
    const binding = finish(lilac, 0.014);
    box(volume, binding, 0, -0.2, 0, 1.94, 0.08, 2.57);
    box(volume, finish(cream, 0.005), 0, -0.1, 0, 1.86, 0.16, 2.49);
    const spine = group(volume, -0.96, -0.235, 0);
    box(spine, binding, 0, 0.235, 0, 0.12, 0.47, 2.57, 0.06);
    const hinge = group(volume, -0.96, 0.035, 0);
    const coverHinge = group(volume, -0.96, 0.035, 0);
    box(coverHinge, binding, 0.96, 0.165, 0, 1.94, 0.075, 2.57);
    box(hinge, finish(cream, 0.005), 0.96, 0.062, 0, 1.86, 0.136, 2.49);
    for (const z of [-1.04, -0.96, 0.96, 1.04])
      box(spine, brass, -0.063, 0.235, z, 0.012, 0.36, 0.028);
    const paper = finish(cream, 0.005);
    function margin(parent, x, underside) {
      const geometry = new T.PlaneGeometry(0.42, 2.43, 32, 1);
      const sheet = mesh(parent, geometry, paper, x, 0, 0);
      sheet.rotation.x = underside ? pi / 2 : -pi / 2;
      const points = geometry.attributes.position;
      return (bend) => {
        for (let i = 0; i < points.count; i++) {
          const u = (i % 33) / 32;
          const base = underside ? 0.007 : -0.019;
          const seam = underside ? 0.035 - hinge.position.y : 0.035;
          const arch = 6.75 * u * (1 - u) ** 2;
          points.setXYZ(i, 0.42 * u, points.getY(i),
            base + (seam - base) * (1 - u) ** 4 + bend * arch);
        }
        points.needsUpdate = true;
        geometry.computeVertexNormals();
      };
    }
    const leftMargin = margin(hinge, 0, true);
    const rightMargin = margin(volume, -0.96, false);
    let lastOpen = -1;
    const cover = label(coverHinge, 0.96, 0.205, 0, 1.77, 2.39, (c) => {
      c.scale(2, 1);
      c.strokeStyle = "#ffe9ad";
      c.lineWidth = 3;
      c.strokeRect(21, 18, 470, 476);
      c.fillStyle = "#432945";
      c.textAlign = "center";
      c.font = "bold 44px Georgia";
      c.fillText("Beam solver", 256, 181);
      c.font = "19px Georgia";
      c.fillText("STRUCTURAL MECHANICS", 256, 114);
      c.beginPath();
      c.moveTo(90, 326);
      c.lineTo(422, 326);
      c.moveTo(90, 326);
      c.lineTo(256, 264);
      c.lineTo(422, 326);
      c.stroke();
      c.fillText("FormuLater", 256, 435);
    });
    cover.rotation.x = -pi / 2;
    const shadeBook = group(scene, 0, 0, 4.25);
    contact(shadeBook, 0, 0.008, 0, 3.95, 2.68);
    shadeBook.visible = false;
    const card = group(scene, 0.09, 0, 1.31);
    contact(card, 0, 0.01, 0, 1.56, 1.86);
    for (let i = 0; i < 5; i++) {
      const sheet = box(
        card,
        i === 4 ? "#fbf6eb" : i % 2 ? "#f4d4b6" : "#fff0cd",
        0,
        0.018 + 0.033 * i,
        0,
        1.39,
        0.035,
        1.75,
        0.017,
      );
      sheet.rotation.y = (4 - i) * 0.033;
    }
    const book = group(scene, 1.9, 0.06, 3.75);
    book.rotation.y = -0.22;
    contact(book, 0, -0.049, 0, 3.92, 2.3);
    shadow(book, 0, -0.052, 0, 4.6, 2.7);
    box(book, lilac, 0, 0, 0, 3.84, 0.105, 2.21);
    for (const side of [-1, 1]) {
      box(book, finish(cream, 0.006), side * 0.94, 0.096, 0, 1.84, 0.13, 2.12);
      const page = label(book, side * 0.94, 0.165, 0, 1.81, 2.07, (c) => {
        c.scale(2, 1);
        c.strokeStyle = "#a9c7db";
        c.lineWidth = 1;
        for (let i = 96; i < 490; i += 36) {
          c.beginPath();
          c.moveTo(32, i);
          c.lineTo(480, i);
          c.stroke();
        }
        c.fillStyle = ink;
        c.fillStyle = side < 0 ? "#94cfb16b" : "#ff9d8063";
        c.fillRect(34, 48, 315, 32);
        c.fillStyle = ink;
        c.font = "bold 36px Georgia";
        c.fillText(side < 0 ? "Forces in motion" : "Practice problem", 40, 74);
        c.font = "24px Georgia";
        if (side > 0) {
          c.strokeStyle = "#db775d";
          c.lineWidth = 3;
          c.beginPath();
          c.ellipse(95, 372, 70, 25, -0.1, 0, 2 * pi);
          c.stroke();
        }
        const lines =
          side < 0
            ? [
                "F = ma",
                "F   net force (N)",
                "m   mass (kg)",
                "a   acceleration (m/s²)",
              ]
            : ["m = 5 kg", "a = 3 m/s²", "F = 5 × 3", "F = 15 N"];
        lines.forEach((l, i) => c.fillText(l, 50, 163 + 72 * i));
      });
      page.rotation.x = -pi / 2;
    }
    for (let i = 0; i < 13; i++)
      ring(book, brass, 0, 0.12, -0.93 + i * 0.155, 0.115, 0.019);
    pencil(scene, gold, -3.3, 0.073, 2.19, -pi / 2).rotation.y = -0.09;
    const wallNotes = group(scene, 0, 0, 0);
    for (const [x, y, color, text] of [
      [0.86, 3.28, gold, "atom"],
      [1.89, 2.92, mint, "cube"],
      [0.68, 2.23, pink, "triangle"],
    ]) {
      const note = group(wallNotes, x, y, -2.46);
      note.rotation.z = x > 1 ? -0.12 : 0.12;
      box(note, color, 0, 0, 0, 0.85, 0.86, 0.026);
      box(note, "#ffe5be", 0, 0.42, 0.025, 0.34, 0.14, 0.012);
      label(note, 0, 0, 0.016, 0.77, 0.71, (c) => {
        c.fillStyle = ink;
        c.scale(2, 1);
        c.lineWidth = 7;
        c.strokeStyle = "#735041";
        c.lineJoin = "round";
        if (text === "atom") {
          for (let j = 0; j < 3; j++) {
            c.beginPath();
            c.ellipse(256, 256, 198, 65, (j * pi) / 3, 0, 2 * pi);
            c.stroke();
          }
          c.beginPath();
          c.arc(256, 256, 20, 0, 2 * pi);
          c.fill();
        } else {
          const paths =
            text === "cube"
              ? [
                  [
                    145, 167, 295, 210, 295, 388, 145, 342, 145, 167, 246, 109,
                    393, 150, 393, 333, 295, 388,
                  ],
                  [295, 210, 393, 150],
                ]
              : [
                  [100, 105, 100, 401, 400, 401, 100, 105],
                  [100, 359, 141, 359, 141, 401],
                ];
          for (const coords of paths) {
            c.beginPath();
            for (let i = 0; i < coords.length; i += 2)
              c.lineTo(coords[i], coords[i + 1]);
            c.stroke();
          }
        }
      });
    }
    function deskPlant(x, z, size) {
      const pot = group(scene, x, 0, z);
      pot.scale.setScalar(size);
      shadow(pot, 0, 0.012, 0, 1.56, 1.42);
      cyl(pot, "#ce805e", 0, 0.32, 0, 0.46, 0.64, 0.34);
      cyl(pot, "#f6b58c", 0, 0.61, 0, 0.49, 0.13);
      cyl(pot, "#573c30", 0, 0.68, 0, 0.425, 0.02);
      const greens = ["#578054", "#88a35e", "#678f50"];
      for (let i = 0; i < 12; i++) {
        const branch = group(pot, 0, 0.68, 0);
        branch.rotation.y = i * 2.4;
        const tilt = 1.2 - i * 0.1;
        const len = 0.76 + 0.032 * i;
        const leaf = ball(branch, greens[i % 3],
          Math.sin(tilt) * len * 0.52, Math.cos(tilt) * len * 0.52, 0,
          0.13, len * 0.56, 0.21);
        leaf.rotation.z = -tilt;
      }
    }
    deskPlant(4.38, 1.87, 0.88);
    deskPlant(-4.82, 1.32, 0.64);
    const jar = group(scene, -0.82, 0, -0.18);
    shadow(jar, 0, 0.012, 0, 1.55, 1.4);
    const glaze = new T.MeshStandardMaterial({
      color: "#a2e4df", transparent: true, opacity: 0.38,
      roughness: 0.18, depthWrite: false,
    });
    cyl(jar, glaze, 0, 0.51, 0, 0.44, 0.92, 0.44);
    for (const y of [0.065, 0.96])
      ring(jar, mint, 0, y, 0, 0.415, 0.042).rotation.x = pi / 2;
    cyl(jar, mint, 0, 0.04, 0, 0.425, 0.07);
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? 0.17 : -0.17;
      const z = i < 2 ? 0.16 : -0.16;
      for (let j = 0; j < [3, 5, 7, 6][i]; j++)
        cyl(jar, j % 2 ? "#ffda73" : gold, x, 0.11 + j * 0.07, z, 0.15, 0.064);
    }
    box(jar, cream, 0, 0.53, 0.432, 0.79, 0.43, 0.05);
    label(jar, 0, 0.53, 0.462, 0.77, 0.39, (c) => {
      c.textAlign = "center";
      c.fillStyle = "#d94c51";
      c.font = "bold 210px Arial";
      c.fillText("♥", 512, 190);
      c.fillStyle = ink;
      c.font = "bold 228px Arial";
      c.fillText("TIP JAR", 512, 426);
    });
    const halo = label(scene, 2.72, 3.13, -0.22, 2.9, 2.9, (c) => {
      c.scale(2, 1);
      const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
      g.addColorStop(0, "#fff4a96a");
      g.addColorStop(0.4, "#ffe58731");
      g.addColorStop(1, "#ffb15300");
      c.fillStyle = g;
      c.fillRect(0, 0, 512, 512);
    });
    // The flat tour is also the source of the interactive tour's copy.
    const pages = Array.from(document.querySelectorAll("#tourSteps .tour-step"), step => [
      step.dataset.page,
      step.querySelector("h3").textContent,
      step.querySelector("p:last-child").textContent,
    ]);
    const stand = group(scene, 2.65, 0, 1.63);
    contact(stand, 0, 0.008, 0, 1.54, 1.05);
    box(stand, enamel, 0, 0.07, 0, 1.46, 0.14, 1.02, 0.07);
    box(stand, enamel, 0, 0.32, -0.12, 0.65, 0.48, 0.16).rotation.x = -0.24;
    const phone = group(stand, 0, 1.32, 0);
    const tilt = 0.205;
    phone.rotation.x = -tilt;
    const rim = finish("#cab7a4", 0.001, 0.32, 0.46);
    box(phone, rim, 0, 0, 0, 1.14, 2.4, 0.156, 0.078);
    box(phone, "#24202a", 0, 0, 0.058, 1.124, 2.383, 0.076, 0.038);
    for (const y of [0.56, 0.31])
      box(phone, rim, -0.579, y, 0, 0.028, 0.175, 0.064);
    box(phone, rim, 0.58, 0.42, 0, 0.026, 0.31, 0.059);
    box(phone, "#07080c", 0, 1.167, 0.097, 0.23, 0.014, 0.005);
    const surface = paint(() => {}, 540, 1210);
    const glass = new T.MeshBasicMaterial({ map: surface, transparent: true });
    const display = mesh(
      phone,
      new T.PlaneGeometry(1.02, 2.286),
      glass,
      0,
      0,
      0.098,
    );
    const ctx = surface.image.getContext("2d");
    const images = pages.map(([name]) => {
      const image = new Image();
      image.src = "data:image/webp;base64," + window.deskPages[name];
      return image;
    });
    delete window.deskPages;
    try {
      await Promise.all(images.map((image) => image.decode()));
    } catch {
      showPhoto(loadFailure);
      return renderer.dispose();
    }
    if (gl.isContextLost()) showPhoto(loadFailure);
    if (html.contains("view-2d")) return renderer.dispose();
    const notes = document.createElement("aside");
    notes.className = "phone-details";
    notes.innerHTML =
      '<span></span><h2></h2><p></p><div><button type="button">Previous</button><button type="button">Next</button></div>';
    const [counter, title, body] = notes.children;
    const [back, next] = notes.querySelectorAll("button");
    const skip = document.createElement("a");
    skip.href = "#board";
    skip.className = "skip-desk";
    skip.textContent = "Skip tour ↓";
    stage.append(notes, skip);
    const tourStart = 2.45,
      step = 0.56,
      endPhone = tourStart + step * pages.length,
      flashAt = endPhone + 1.42,
      bookAt = flashAt + 3.25,
      boardAt = bookAt + 0.6,
      length = boardAt + 15.65;
    const flash = document.querySelector("#flashcards");
    const beam = document.querySelector("#beam");
    const flashStage = flash.querySelector(".flash-stage");
    const lab = beam.querySelector(".beam-lab");
    const flashHome = flashStage.parentElement;
    const labHome = lab.parentElement;
    const labChildren = Array.from(lab.children);
    const labStyle = lab.getAttribute("style");
    const grid = lab.querySelector(".chart-grid");
    // Android Chrome can corrupt the composited SVG grid in the portrait book.
    // Reuse the solver's geometry and values, but paint each plot as one bitmap.
    const androidChrome = /Android/.test(navigator.userAgent) &&
      /Chrome\//.test(navigator.userAgent) && handheld;
    let releasePlots;
    function mountPlots() {
      const plots = Array.from(grid.querySelectorAll("svg.chart"), svg => {
        const bitmap = document.createElement("canvas");
        bitmap.width = 640;
        bitmap.height = 300;
        bitmap.className = "chart book-plot";
        bitmap.setAttribute("role", "img");
        bitmap.setAttribute("aria-label", svg.getAttribute("aria-label").split(".")[0]);
        const ctx = bitmap.getContext("2d", { willReadFrequently: true, alpha: false });
        if (!ctx) return null;
        ctx.scale(2, 2);
        const cursor = svg.querySelector(".plot-cursor");
        const label = cursor.querySelector("text");
        const dot = cursor.querySelector("circle");
        const color = getComputedStyle(dot).fill;
        const curves = Array.from(svg.querySelectorAll("polygon, path"), el => {
          const style = getComputedStyle(el);
          const path = el.localName === "polygon"
            ? "M" + el.getAttribute("points") + "Z" : el.getAttribute("d");
          return { path: new Path2D(path), stroke: style.stroke, fill: style.fill,
            width: parseFloat(style.strokeWidth) };
        });
        function paint() {
          ctx.fillStyle = "#fff4da";
          ctx.fillRect(0, 0, 320, 150);
          ctx.lineJoin = "round";
          function line(x, y, endX, endY, stroke, dash) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(endX, endY);
            ctx.setLineDash(dash);
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = stroke;
            ctx.stroke();
            ctx.setLineDash([]);
          }
          line(24, 72, 300, 72, "#cbbea4", [4, 5]);
          line(24, 18, 24, 126, "#bfb094", []);
          ctx.font = "16px Manrope, sans-serif";
          ctx.fillStyle = "#665b54";
          for (const tick of svg.querySelectorAll(".chart-end, .chart-tick")) {
            ctx.textAlign = tick.getAttribute("text-anchor") === "middle" ? "center" :
              tick.getAttribute("text-anchor") || "start";
            ctx.fillText(tick.textContent.trim(), +tick.getAttribute("x"), +tick.getAttribute("y"));
          }
          for (const curve of curves) {
            if (curve.fill !== "none") {
              ctx.fillStyle = curve.fill;
              ctx.fill(curve.path);
            }
            if (curve.stroke !== "none") {
              ctx.strokeStyle = curve.stroke;
              ctx.lineWidth = curve.width;
              ctx.stroke(curve.path);
            }
          }
          const x = +dot.getAttribute("cx"), y = +dot.getAttribute("cy");
          line(x, 14, x, 130, color, [4, 3]);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, 4.4, 0, 2 * Math.PI);
          ctx.fill();
          ctx.strokeStyle = "#fff4da";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.font = "bold 16px Manrope, sans-serif";
          ctx.textAlign = label.getAttribute("text-anchor");
          const args = [label.textContent, +label.getAttribute("x"), +label.getAttribute("y")];
          ctx.lineWidth = 3.5;
          ctx.strokeText(...args);
          ctx.fillText(...args);
        }
        paint();
        const observer = new MutationObserver(paint);
        observer.observe(cursor, { attributes: true, childList: true, subtree: true });
        svg.after(bitmap);
        svg.classList.add("book-plot-source");
        return () => {
          observer.disconnect();
          bitmap.remove();
          svg.classList.remove("book-plot-source");
        };
      });
      return () => plots.forEach(remove => remove?.());
    }

    const table = lab.querySelector(".span-values");
    const tableHome = document.createElement("button");
    tableHome.type = "button";
    tableHome.className = "key-stations-open";
    tableHome.textContent = "Turn to key stations →";
    const pageBack = document.createElement("button");
    pageBack.type = "button";
    pageBack.className = "key-stations-back";
    pageBack.textContent = "← Back to diagrams";
    const chartFace = document.createElement("div");
    chartFace.className = "book-page-face book-page-front";
    chartFace.append(grid, tableHome);
    const stationsFace = document.createElement("div");
    stationsFace.className = "book-page-face book-page-back";
    stationsFace.append(pageBack, table);
    const turningLeaf = document.createElement("div");
    turningLeaf.className = "book-turn-leaf";
    const leafReverse = document.createElement("div");
    leafReverse.className = "book-page-face book-page-reverse";
    leafReverse.setAttribute("aria-hidden", "true");
    turningLeaf.append(chartFace, leafReverse);
    const left = document.createElement("div"),
      right = document.createElement("div");
    left.className = "solver-page";
    right.className = "solver-page";
    left.append(...lab.children);
    right.append(stationsFace, turningLeaf);
    left.classList.add("beam-sheet");
    // Roll the free edge back over the print. The fold follows it across
    // the binding, then flattens onto the facing page. Units are page %.
    const faceFrames = [], curlFrames = [], shadeFrames = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const lift = Math.sin(Math.PI * t);
      const edge = 100 * Math.cos(Math.PI * t);
      const fold = 100 * Math.max(0, Math.cos(Math.PI * t * .72));
      const width = Math.max(.001, fold - edge);
      const bow = 3.6 * lift;
      const ridgeLift = bow * Math.min(1, fold / 24);
      const top = [], bottom = [], rim = [], crease = [];
      for (let j = 0; j <= 16; j++) {
        const u = j / 16;
        const arc = Math.sin(Math.PI * u);
        // Both surfaces meet along the same curved ridge.
        const ridge = ridgeLift * (1.4 * arc - .85 * u);
        const x = 100 + ridge;
        rim.push(x + "% " + (100 * u - ridgeLift) + "%");
        crease.unshift((bow * (.55 * arc - 1.3 * u)) + "% " + (100 * u - 1.6 * bow) + "%");
        const y = -bow * (1.6 * (1 - u) + 1.1 * arc) - ridgeLift * u;
        top.push(100 * u + "% " + y + "%");
        bottom.unshift((100 * u - 1.3 * bow * (1 - u) - .85 * ridgeLift * u) + "% " + (100 + y + 1.6 * bow * arc) + "%");
      }
      // Only foreshorten the visible print slightly. The remainder is
      // hidden inside the roll instead of squeezing into the binding.
      const scale = .82 + .18 * fold / 100;
      const cut = Math.max(0, edge + .18 * width) / scale;
      const lowerCut = Math.max(0, edge + .1 * width) / scale;
      faceFrames.push({
        transform: "scaleX(" + scale + ") skewY(" + (-3.8 * lift * scale) + "deg)",
        clipPath: "polygon(0 0," + cut + "% 0," + lowerCut + "% " + (100 - 1.6 * bow) + "%,0 100%)",
      });
      curlFrames.push({
        transform: "translateX(" + edge + "%) scaleX(" + width / 100 + ")",
        clipPath: "polygon(" + top.concat(rim, bottom, crease).join(",") + ")",

      });
      shadeFrames.push({ transform: "translateX(" + fold + "%)", opacity: lift });
    }
    // Only the compact layout has no facing sheet to land on.
    const singleCurl = curlFrames.map((frame, i) => ({
      ...frame, opacity: Math.min(1, (1 - i / 48) * 6),
    }));
    const pageShade = document.createElement("div");
    pageShade.className = "paper-shadow";
    turningLeaf.append(pageShade);
    let turning = false;
    async function turnPage(open) {
      if (turning) return;
      turning = true;
      left.inert = true;
      left.classList.remove("covered");
      turningLeaf.inert = stationsFace.inert = true;
      right.classList.add("turning");
      const timing = { duration: still.matches ? 0 : constrained ? 520 : 820, easing: "cubic-bezier(.32,.08,.55,1)",
        direction: open ? "normal" : "reverse", fill: "both" };
      const motion = [chartFace.animate(faceFrames, timing),
        leafReverse.animate(bookView.classList.contains("compact-book") ? singleCurl : curlFrames, timing), pageShade.animate(shadeFrames, timing)];
      await Promise.allSettled(motion.map(animation => animation.finished));
      right.classList.toggle("show-stations", open);
      right.classList.remove("turning");
      motion.forEach(animation => animation.cancel());
      left.classList.toggle("covered", open);
      left.inert = open;
      turningLeaf.inert = open;
      stationsFace.inert = !open;
      turning = false;
      if (!bookView.inert) (open ? pageBack : tableHome).focus({ preventScroll: true });
    }
    stationsFace.inert = true;
    tableHome.onclick = () => turnPage(true);
    pageBack.onclick = () => turnPage(false);
    lab.append(left, right);
    lab.classList.add("is-visible");
    const cardView = document.createElement("div");
    cardView.className = "paper-demo";
    const cardControls = document.createElement("div");
    cardControls.className = "paper-controls";
    cardControls.innerHTML =
      '<button type="button" aria-label="Previous card">←</button><button type="button">Flip card</button><button type="button" aria-label="Next card">→</button><a href="#beam">Beam solver ↓</a>';
    cardControls
      .querySelectorAll("button")
      .forEach(
        (button, i) =>
          (button.onclick = () =>
            flashStage
              .querySelector(".scene")
              .dispatchEvent(
                new CustomEvent("deck-control", { detail: i - 1 }),
              )),
      );
    cardView.append(flashStage, cardControls);
    const bookView = document.createElement("div");
    bookView.className = "book-demo";
    bookView.append(lab);
    const guide = document.createElement("p");
    guide.className = "probe-guide";
    guide.textContent = "Drag the slider to move the probe";
    left.querySelector(".probe-scale").after(guide);
    let previousBookReady = false;
    for (const panel of [bookView, cardView]) {
      stage.append(panel);
      panel.hidden = true;
    }
    flash.hidden = beam.hidden = true;
    flash.id = "flash-static";
    beam.id = "beam-static";
    function stop(id, position) {
      const anchor = document.createElement("span");
      anchor.id = id;
      anchor.className = "desk-stop";
      anchor.style.top = position * 100 + "svh";
      root.prepend(anchor);
      return anchor;
    }
    const wallTour = makeNoticeboard({
      T,
      constrained,
      scene,
      stage,
      camera,
      group,
      box,
      mesh,
      ball,
      line,
      label,
      paint,
      finish,
      random,
      stop,
      start: boardAt,
      smooth: (v) => smooth(v),
      cyl,
      shadow,
      projectPage,
    });
    const tourMarks = pages.map((_, index) =>
      stop("tour-" + String(index + 1).padStart(2, "0"), tourStart + index * step));
    // Local +Z is the cat's nose. The same rig curls up, jumps and sits.
    function makeCat() {
      const root = group(scene, 0, 0, 0);
      const fur = finish("#e88b45", 0.004);
      const stripe = finish("#ac4e29", 0.004);
      const bib = finish("#fff0ce", 0.004);
      const pink = "#ed927d", dark = "#422635";
      const torso = group(root, 0, 0, 0);
      ball(torso, fur, 0, 0, 0, .49, .46, .65);
      ball(torso, bib, 0, -.04, .39, .355, .38, .33);
      for (const z of [-.31, -.09, .13]) {
        const r = Math.sqrt(1 - (z/.65)**2);
        line(torso, stripe, .043, ...[-1.15,-.65,0,.65,1.15].map(a =>
          [.48*r*Math.sin(a), .45*r*Math.cos(a), z]));
      }
      const head = group(root, 0, 0, 0);
      ball(head, fur, 0, 0, 0, .49, .415, .425);
      const eyes = [], legs = [];
      for (const s of [-1, 1]) {
        const ear = group(head, s*.32, .315, -.012);
        ear.rotation.z = -s*.32;
        cyl(ear, fur, 0, .035, 0, .024, .46, .221).scale.z = .68;
        cyl(ear, pink, 0, .043, .052, .008, .31, .145).scale.z = .67;
        ball(head, bib, s*.117, -.126, .357, .176, .14, .098);
        ball(head, pink, s*.31, -.076, .314, .071, .032, .026);
        for (const y of [-.145,-.08]) {
          line(head, dark, .007, [s*.215,y,.435],[s*.4,y-.01,.406],[s*.57,y+(y<-.1?-.055:.042),.37]);
        }
        const eye = group(head, s*.20, .035, .383);
        eye.rotation.y = s*.34;
        ball(eye, dark, 0, 0, 0, .068,.092,.039);
        ball(eye, "#fffaf0", -.016,.035,.034,.021);
        const lid = line(head,dark,.017,[s*.11,.033,.42],[s*.195,-.007,.396],[s*.278,.04,.349]);
        eyes.push({ eye, lid });
        line(head,dark,.011,[0,-.119,.462],[s*.054,-.162,.459],[s*.119,-.128,.456]);
        for (const front of [true,false]) {
          const leg = group(root,0,0,0);
          const upper = ball(leg,fur,0,0,0,front ? .128 : .202,.25,front ? .135 : .21);
          const lower = ball(leg,fur,0,0,0,.106,.22,.118);
          const paw = ball(leg,bib,0,-.322,.054,.14,.106,.174);
          legs.push({ leg, s, front, upper, lower, paw });
        }
      }
      for(const x of [-.12,0,.12]){
        line(head,stripe,.028,[x,.398,.045],[x*.87,.326,.234],[x*.75,.215+Math.abs(x)*.44,.35]);
      }
      ball(head,"#a24b4c",0,-.081,.456,.065,.045,.031);
      const tail = group(root,0,0,0);
      const tailPath = new T.CatmullRomCurve3([
        [0,0,0],[.42,0,-.19],[.77,.01,.06],[.79,.04,.61],[.51,.045,1.04],[.06,.06,1.12]
      ].map(v=>new V(...v)));
      for(let i=0;i<=24;i++){
        const p=tailPath.getPoint(i/24);
        ball(tail,i>=21?bib:i%6<2?stripe:fur,p.x,p.y,p.z,.133-i*.0013);
      }
      // Clone the shared sphere geometry before flexing the coat and its stripes.
      const spine = torso.children.map(part => {
        part.geometry = part.geometry.clone();
        const attr = part.geometry.attributes.position;
        const rest = attr.array.slice();
        const weights = new Float32Array(attr.count);
        for (let i=0;i<attr.count;i++) {
          const z = part.position.z + part.scale.z*attr.getZ(i);
          weights[i] = Math.max(0,1-(z/.66)**2)/part.scale.y;
        }
        return {attr,rest,weights};
      });
      let lastArch = 0;
      function bendBack(arch) {
        if (lastArch === arch) return;
        lastArch = arch;
        for (const {attr,rest,weights} of spine) {
          for(let i=0;i<attr.count;i++) attr.setY(i,rest[3*i+1]+arch*weights[i]);
          attr.needsUpdate = true;
        }
      }
      function span(part,y0,z0,y1,z1) {
        part.position.set(0,(y0+y1)/2,(z0+z1)/2);
        part.rotation.x = Math.atan2(z1-z0,y1-y0);
        part.scale.y = Math.hypot(y1-y0,z1-z0)/2 + .088;
      }
      const tailRest = tail.children.map(part=>part.position.clone());
      const tailPoint = new V();
      const nap = new V(2.17,1.445,.06);
      const seat = wallTour.catSeat;
      const shade = group(scene,0,0,0);
      shadow(shade,0,.003,0,2.18,1.43);
      let lastPhase = -1, returning = 0;
      const sight = new V();
      let nextBlink = 0, blinkStart = -Infinity;
      return function pose(phase, time) {
        const p = still.matches ? Number(phase >= .5) : phase;
        const wake = smooth(p / .19), sit = smooth((p - .86) / .14);
        // Position follows the tour. The limbs run takeoff-to-landing in either
        // direction. Blend a midair reversal over travel, not over frame count.
        if (lastPhase >= 0) returning = clamp(returning + (lastPhase-p)/.16);
        if (p === 0) returning = 0;
        if (p === 1) returning = 1;
        const back = smooth(returning);
        const directional = fn => (1-back)*fn(p) + back*fn(1-p);
        const pulse = (start, peak, end) => directional(q =>
          smooth((q-start)/(peak-start)) * (1-smooth((q-peak)/(end-peak))));
        const coil = pulse(.07,.185,.265), land = pulse(.765,.86,.99);
        const leap = clamp((p-.21)/.61);
        // Round the endpoints of the ballistic arc without slowing its apex.
        const ramp = .105;
        const ease = u => u < ramp ? u*u/(2*ramp) :
          u > 1-ramp ? 1-ramp-(1-u)**2/(2*ramp) : u-ramp/2;
        const u = ease(leap)/(1-ramp);
        const air = 4*u*(1-u);
        const extend = pulse(.175,.39,.68), tuck = pulse(.39,.59,.78);
        const reach = pulse(.59,.75,.86);
        root.position.copy(nap).lerp(seat,u);
        root.position.y += 2.45*air;
        root.position.z += .15*air;
        const face = Math.atan2(camera.position.x-seat.x,camera.position.z-seat.z);
        const yaw = face > pi/2 ? face-2*pi : face;
        const outward = -1.4 + 2.25*smooth((p-.035)/.203) +
          (yaw-.85)*smooth((p-.715)/.285);
        const towardBook = Math.atan2(nap.x-seat.x, nap.z-seat.z);
        const inward = -1.4 + (towardBook+1.4)*smooth((p-.045)/.18) +
          (yaw-towardBook)*smooth((p-.81)/.19);
        root.rotation.y = outward + (inward-outward)*back;
        // Leading shoulders lift first, then dip as the forepaws take the weight.
        const lift = .42+.14*wake+.13*sit-.146*coil-.155*land+.105*air;
        const pitch = -.06-.53*pulse(.16,.287,.548)+.53*pulse(.52,.754,.884)-1.04*sit;
        const arch = .105*coil-.064*extend+.145*tuck+.10*land;
        const length = 1+.26*extend+.12*reach-.1*tuck-.1*coil;
        torso.position.set(0,lift,-.085);
        torso.rotation.x = pitch;
        torso.scale.set(1-.1*extend,.88+.12*wake-.11*extend-.06*reach,length);
        bendBack(arch);
        const along = (z,y=0) => [
          lift + y*Math.cos(pitch) - z*length*Math.sin(pitch),
          -.085 + y*Math.sin(pitch) + z*length*Math.cos(pitch)
        ];
        const [neckY,neckZ] = along(.65,.185);
        head.position.set(.23*(1-wake),.396+(neckY-.396)*wake+.04*sit,
          .54+(neckZ-.54)*wake+.10*sit);
        head.rotation.order = "YXZ";
        head.rotation.y = 1.52*(1-smooth(p/(.215-.07*back))) +
          .14*extend - .19*back*pulse(.01,.12,.25);
        head.rotation.z = -.22*(1-wake) + .09*sit-.08*reach;
        head.rotation.x = -.13 + .45*pitch*(1-sit)+.19*coil+.14*land -
          sit*Math.min(.76, Math.atan2(camera.position.y-seat.y-1.25,
          Math.hypot(camera.position.x-seat.x,camera.position.z-seat.z)));
        // Animate only a resting cat that the current camera can see.
        sight.copy(root.position);
        sight.y += sit > .5 ? .85 : .45;
        sight.project(camera);
        const visible = !still.matches && Math.abs(sight.x) < 1.08 &&
          Math.abs(sight.y) < 1.08 && Math.abs(sight.z) < 1;
        const sleeping = visible && p === 0;
        const sitting = visible && p === 1;
        const seconds = time * .001;
        if (sleeping) {
          // Lift the rib cage slightly more than the chin, keeping paws planted.
          const cycle = seconds * 1.62 + .12*Math.sin(seconds*.73);
          const breath = (.5-.5*Math.cos(cycle)) ** 1.35;
          torso.scale.y += .042*breath;
          torso.scale.x += .014*breath;
          torso.position.y += .016*breath;
          head.position.y += .008*breath;
          head.rotation.z += .009*breath;
        }
        if (!sitting) {
          nextBlink = 0;
          blinkStart = -Infinity;
        } else if (!nextBlink) {
          nextBlink = time + 1450;
        } else if (time >= nextBlink) {
          blinkStart = time;
          nextBlink = time + 2800 + Math.random()*3900;
        }
        const elapsed = time-blinkStart;
        const blink = smooth(elapsed/110)*(1-smooth((elapsed-155)/195));
        for (const {eye,lid} of eyes) {
          eye.scale.y = Math.max(.001,wake*(1-blink));
          eye.visible = wake>.08 && blink<.86;
          lid.visible = !eye.visible;
        }
        for(const {leg,s,front,upper,lower,paw} of legs){
          const offset = s*.014;
          const stride = front ? pulse(.16+offset,.325+offset,.54+offset) + pulse(.59+offset,.735+offset,.827+offset) :
            pulse(.225+offset,.39+offset,.58+offset);
          const [jointY,jointZ] = along(front ? .37:-.38,-.075);
          const active = smooth(p/.15)*(1-sit);
          const baseZ = front ? .42-.13*sit : -.435+.24*sit;
          leg.position.set(s*(front ? .198:.314),.425+active*(jointY-.425),
            baseZ+active*(jointZ-baseZ));
          const floating = front ? pulse(.145,.31,.79) + pulse(.53,.705,.811)*.62 :
            pulse(.25,.54,.866);
          const y = -.322 + active*(.425-leg.position.y) +
            floating*(.28+.18*tuck) + (front ? .24:-.05)*stride;
          const z = .054+(front?1:-1)*(.63*stride-.12*tuck)+s*.07*air;
          // Elbows fold back, knees fold forward. Keep the toes level on contact.
          const bend = (front?-1:1)*(.14*coil+.19*tuck+.12*land+.06*air);
          const my = y*.5, mz = z*.5+bend;
          span(upper,0,0,my,mz);
          span(lower,my,mz,y,z);
          paw.position.set(0,y,z);
          paw.rotation.x = front ? -.32*stride : .82*stride;
        }
        const trail = directional(q => smooth((q-.105)/.23)*(1-smooth((q-.77)/.23)));
        const [hipY,hipZ] = along(-.49);
        tail.position.set(0,.14+.05*sit+trail*(hipY-.14),-.546+.19*sit+trail*(hipZ+.546));
        tail.rotation.y = .18;
        tail.scale.setScalar(.98-.15*sit);
        // Integrate a delayed bend along the tail so the tip follows the hips.
        let tx=0,ty=0,tz=0;
        let sx=0,sy=0,sz=0;
        const sway = seconds*1.52 + .36*Math.sin(seconds*.69);
        const flick = Math.max(0,Math.cos(seconds*1.19))**6;
        tail.children.forEach((part,i)=>{
          const f=i/24, delay=f*.105;
          const straight = directional(q => smooth((q-.09-delay)/.2)*(1-smooth((q-.695-delay)/.20)));
          const rest = tailRest[i];
          if (i) {
            const tilt = directional(q => .50*Math.sin(2*pi*(q-delay-.35)) +
              .81*Math.sin(5.6*f-8*q+2.25)) + .35*f*f;
            const swing = directional(q => .18+.44*Math.sin(8*q-3.7*f));
            tx += .088*Math.sin(swing)*Math.cos(tilt);
            ty += .088*Math.sin(tilt);
            tz -= .088*Math.cos(swing)*Math.cos(tilt);
          }
          part.position.copy(rest).lerp(tailPoint.set(tx,ty,tz),straight);
          if (sitting && i) {
            // Rotate each rest segment, preserving its length as the wave
            // travels from the haunches to the more mobile white tip.
            const prev = tailRest[i-1];
            const dx=rest.x-prev.x, dy=rest.y-prev.y, dz=rest.z-prev.z;
            const angle=.26*f*Math.sin(sway-2.1*f);
            const curl=f*f*(.24+.18*Math.sin(sway-3*f)+.44*flick);
            const across=dx*Math.cos(angle)+dz*Math.sin(angle);
            sx += across*Math.cos(curl)+dy*Math.sin(curl);
            sy += dy*Math.cos(curl)-across*Math.sin(curl);
            sz += dz*Math.cos(angle)-dx*Math.sin(angle);
            part.position.set(sx,sy,sz);
          }
        });
        shade.visible = leap===0 || leap===1;
        shade.position.copy(root.position);
        if(lastPhase!==p) renderer.shadowMap.needsUpdate = true;
        lastPhase=p;
        if (sitting) return elapsed < 360 ? 24 : 52;
        return sleeping ? 72 : 0;
      };
    }
    const poseCat = makeCat();
    let catPhase = 0, catDelay = 0;
    const flashMark = stop("flashcards", flashAt + 0.24),
      bookMark = stop("beam", bookAt + 0.18);
    const pageNav = document.createElement("div");
    pageNav.className = "desk-links";
    pageNav.innerHTML =
      '<a href="#flashcards">Flashcards</a><a href="#beam">Beam solver</a>';
    stage.append(pageNav);
    flashStage.querySelector("#flashCard").classList.add("flip");
    function clearMobileLayout() {
      if (!lab.style.zoom) return;
      lab.style.zoom = lab.style.left = lab.style.top = "";
    }

    function projectPage(node, parent, origin, dx, dy) {
      parent.updateWorldMatrix(true, false);
      const m = camera.projectionMatrix
        .clone()
        .multiply(camera.matrixWorldInverse)
        .multiply(parent.matrixWorld).elements;
      const project = (x, y, z, w) => {
        const u = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
        const v = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
        const d = m[3] * x + m[7] * y + m[11] * z + m[15] * w;
        return [
          ((d + u) * stage.clientWidth) / 2,
          ((d - v) * stage.clientHeight) / 2,
          0,
          d,
        ];
      };
      const a = project(...dx, 0),
        b = project(...dy, 0),
        c = project(...origin, 1);
      // A stationary open book is front-facing. Keep its scrolling SVGs
      // in a flat layer instead of a perspective-transformed scroll container.
      if ((node === lab || node === left || node === right) && !bookView.inert && !flight && !pan) {
        const scale = 1 / c[3];
        // Lay out the open touch book at screen resolution. Keeping the SVG
        // grid out of a transformed layer also avoids scaling its clip masks.
        if (node === lab && handheld && CSS.supports("zoom", "1")) {
          const zoom = a[0] * scale;
          if (zoom > 0 && Math.max(Math.abs(a[1]), Math.abs(b[0]),
              Math.abs(a[0] - b[1])) < a[0] * 0.001) {
            node.style.transform = "none";
            node.style.zoom = zoom;
            node.style.left = c[0] / a[0] + "px";
            node.style.top = c[1] / a[0] + "px";
            return;
          }
          clearMobileLayout();
        }
        node.style.transform = "matrix(" +
          [a[0], a[1], b[0], b[1], c[0], c[1]].map(v => v * scale).join(",") + ")";
        return;
      }
      if (node === lab && handheld) clearMobileLayout();
      node.style.transform =
        "matrix3d(" + [...a, ...b, 0, 0, 1, 0, ...c].join(",") + ")";
    }
    function restoreDemos() {
      releasePlots?.();
      wallTour.restore();
      guide.remove();
      right.classList.remove("show-stations");
      lab.replaceChildren(...labChildren);

      if (labStyle === null) lab.removeAttribute("style");
      else lab.setAttribute("style", labStyle);
      labHome.append(lab);
      flashHome.prepend(flashStage);
      flash.hidden = beam.hidden = false;
      flash.id = "flashcards";
      beam.id = "beam";
      for (const el of [
        bookView,
        cardView,
        ...tourMarks,
        flashMark,
        bookMark,
        pageNav,
      ])
        el.remove();
    }

    root.style.setProperty("--journey", "calc(" + length * 100 + "svh + 100dvh)");
    const oldTour = document.getElementById("tour"),
      link = document.querySelector('a[href="#tour"]');
    oldTour.hidden = true;
    const marker = document.createElement("span");
    marker.id = "phone-tour";
    marker.style.top = 100 * tourStart + "svh";
    root.prepend(marker);
    link.href = "#phone-tour";
    let active = -1;
    // Anchor distances stay in small viewport units as Chrome's toolbar moves.
    const unit = () => (root.getBoundingClientRect().height - stage.clientHeight) / length;
    function seek(index) {
      if (sceneMotion) return;
      if (stepped && index < pages.length) {
        stepScene(Math.sign(index - active));
        return;
      }
      if (index >= pages.length) {
        flyTo(flashMark, "#flashcards");
        return;
      }
      scrollTo({
        top:
          scrollY +
          root.getBoundingClientRect().top +
          (tourStart + index * step) * unit(),
        behavior: "smooth",
      });
    }
    back.onclick = () => seek(Math.max(0, active - 1));
    next.onclick = () => seek(active + 1);
    let sharpTimer, sharpPage = -1, sharpMap, lastPaint, textureChanged = false;
    function releasePage() {
      clearTimeout(sharpTimer);
      sharpPage = -1;
      glass.map = surface;
      sharpMap?.dispose();
      sharpMap = null;
    }
    function showPage(index) {
      if (sharpPage === index) return;
      releasePage();
      if (index < 0 || navigator.connection?.saveData) return;
      sharpPage = index;
      sharpTimer = setTimeout(async () => {
        const image = new Image();
        image.src = "assets/phone/" + encodeURIComponent(pages[index][0]) + ".png";
        try {
          await image.decode();
        } catch {
          return;
        }
        if (sharpPage !== index || sharpMap) return;
        sharpMap = paint((p, w, h) => {
          p.beginPath();
          p.roundRect(0, 0, w, h, 68);
          p.clip();
          const height = w * image.height / image.width;
          p.drawImage(image, 0, 0, w, height);
        }, 1080, 2420);
        glass.map = sharpMap;
        textureChanged = true;
        queue();
      }, 160);
    }
    function syncPhonePixels() {
      const next = glass.map.image;
      if (pagePixels === next) return;
      next.className = "phone-pixels";
      next.setAttribute("aria-hidden", "true");
      next.style.cssText = pagePixels.style.cssText;
      next.hidden = pagePixels.hidden;
      pagePixels.replaceWith(next);
      pagePixels = next;
    }
    function screen(position, wake) {
      const index = Math.floor(position),
        slide = smooth(position - index);
      const current = index + (slide >= 0.5 ? 1 : 0);
      if (current !== active) {
        active = current;
        const [, heading, description] = pages[active];
        counter.textContent =
          String(active + 1).padStart(2, "0") +
          " / " +
          pages.length +
          "     FormuLater";
        title.textContent = heading;
        body.textContent = description;
        back.disabled = !active;
        next.textContent =
          active === pages.length - 1 ? "Flashcards ↓" : "Next";
      }
      notes.inert = wake < 0.9;
      notes.classList.add("left-side");
      const shift = slide < 0.5 ? -slide : 1 - slide;
      notes.style.opacity = wake * smooth(1 - 2 * Math.abs(shift));
      notes.style.transform =
        "translateY(" + (10 * (1 - wake) + shift * 28) + "px)";
      const y = Math.round(1210 * slide);
      showPage(wake > 0.999 && (y === 0 || y === 1210) ? current : -1);
      const paintKey = wake ? index + "/" + y + "/" + Math.round(wake * 255) : "off";
      if (paintKey === lastPaint) return;
      lastPaint = paintKey;
      ctx.clearRect(0, 0, 540, 1210);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, 540, 1210, 34);
      ctx.clip();
      const reflection = ctx.createLinearGradient(0, 0, 470, 1210);
      reflection.addColorStop(0, "#514953");
      reflection.addColorStop(0.37, "#282633");
      reflection.addColorStop(0.375, "#201f29");
      reflection.addColorStop(1, "#11111a");
      ctx.fillStyle = reflection;
      ctx.fillRect(0, 0, 540, 1210);
      if (wake > 0) {
        ctx.globalAlpha = wake;
        ctx.drawImage(images[index], 0, -y);
        if (y) ctx.drawImage(images[index + 1], 0, 1210 - y);
      }
      ctx.restore();
      surface.needsUpdate = true;
    }
    if (constrained) {
      for (const moving of [phone, volume, book, card]) {
        moving.traverse(obj => { obj.castShadow = false; });
      }
    }
    const dust = Array.from({ length: constrained ? 0 : handheld ? 8 : 24 }, () => {
      const mat = new T.MeshBasicMaterial({
        color: 0xfff8ce,
        transparent: true,
        depthWrite: false,
      });
      const speck = mesh(scene, new T.PlaneGeometry(1, 1), mat, 0, 0, 0);
      speck.scale.setScalar(0.009 + random() * 0.022);
      return {
        speck,
        x: random() * 9 - 4.5,
        y: 0.54 + random() * 4,
        z: random() * 4 - 1.6,
        phase: random() * pi * 2,
      };
    });

    const tip = stage.querySelector(".desk-art .tip-jar").cloneNode(false);
    tip.hidden = true;
    stage.append(tip);
    const jarCenter = new V();
    // Sample both rims once in local space, then project them with the camera.
    const rims = Array.from({ length: 32 }, (_, i) => {
      const angle = i * pi / 8;
      return new V(.46 * Math.cos(angle), i < 16 ? 0 : 1, .46 * Math.sin(angle));
    });
    const rimPoint = new V();
    let pagePixels = surface.image;
    pagePixels.className = "phone-pixels";
    pagePixels.hidden = true;
    pagePixels.setAttribute("aria-hidden", "true");
    stage.prepend(canvas, pagePixels);
    const touch = matchMedia("(pointer: coarse)");
    root.classList.add("live");
    document.documentElement.classList.toggle("light-rendering", constrained);
    function updateLighting({ a, b, t }) {
      const mix = key => a[key] + (b[key] - a[key]) * t;
      const oldHeight = sun.position.y;
      const color = key => new T.Color(a[key]).lerp(new T.Color(b[key]), t);
      // Keep the shadow camera outside the entire opening, even at a low sun angle.
      const height = mix("height");
      sun.position.set(22, 2 * height, 4.95);
      sun.color.copy(color("sun"));
      sun.intensity = mix("power");
      ambient.color.copy(color("sky"));
      ambient.intensity = mix("fill");
      bounce.intensity = mix("bounce");
      const nightWeight = (a === night ? 1 - t : 0) + (b === night ? t : 0);
      ceiling.intensity = 92 * nightWeight;
      ceiling.visible = nightWeight > 0;
      lampLight.intensity = mix("lamp");
      const lit = Math.min(1, lampLight.intensity / 8);
      lampLight.visible = halo.visible = lit > 0;
      glow.emissiveIntensity = lit * .86;
      bulb.emissiveIntensity = lit;
      halo.material.opacity = lit * .22 + lampLight.intensity * .052;
      const daylight = Math.max(0, (sun.intensity - night.power) / (morning.power - night.power));
      backWall.material.emissive.copy(sun.color);
      backWall.material.emissiveIntensity = 0.44 * daylight;
      wallTour.setLighting(color("glass"), mix("tint"), mix("plaster"));
      fixedPhone = previousBookReady = false;
      if (oldHeight !== sun.position.y) renderer.shadowMap.needsUpdate = true;
      textureChanged = true;
      queue();
    }
    let stepped = false, lastUnit = 0, mobile,
      screenY,
      phoneShift,
      frame = 0,
      track,
      focus,
      last = -1,
      portrait,
      offset,
      aspect;
    let sized = "",
      viewW = 0,
      viewH = 0;
    function applySize() {
      const pixels = viewW * viewH;
      const ratio = Math.min(Math.max(devicePixelRatio, 1.5),
        Math.sqrt((constrained ? 3200000 : 8300000) / pixels));
      const width = Math.max(1, Math.round(viewW * ratio));
      const height = Math.max(1, Math.round(viewH * ratio));
      if (canvas.width !== width || canvas.height !== height)
        renderer.setSize(width, height, false);
    }
    function resize() {
      const w = stage.clientWidth,
        h = stage.clientHeight;
      const key = w + "x" + h + "@" + devicePixelRatio + "/" + copy.offsetHeight;
      if (key === sized) return;
      const nextUnit = unit();
      if (lastUnit && (stepped || touch.matches || w < 560 || w / h < 0.92) && Math.abs(lastUnit - nextUnit) > 0.5 && last >= 0) {
        const destination = sceneTarget ?? last * length;
        stopSceneMotion();
        resetTouch();
        scrollTo({ top: scrollY + root.getBoundingClientRect().top + destination * nextUnit, behavior: "instant" });
      }
      lastUnit = nextUnit;
      sized = key;
      viewW = w;
      viewH = h;
      portrait = w <= 880 && h > 510;
      aspect = w / h;
      applySize();
      camera.aspect = aspect;
      const distance = portrait
        ? Math.max(16, 9.9 / aspect)
        : Math.max(9.35, 16.6 / aspect);
      const center = portrait ? 1.48 : 0;
      renderer.shadowMap.needsUpdate = true;
      jar.position.x = portrait ? -0.56 : -0.82;
      offset = portrait
        ? Math.max(0.18, Math.min(0.33, (copy.offsetHeight / h) * 0.48))
        : 0;
      const curve = (points) =>
        new T.CatmullRomCurve3(
          points.map((a) => new V(...a)),
          false,
          "catmullrom",
          0.45,
        );
      mobile = w < 560 || aspect < 0.92;
      stepped = mobile || touch.matches;
      stage.classList.toggle("stack-phone", mobile);
      const topSpace = h < 540 ? 81 : 99;
      const bottomSpace = mobile ? (h <= 620 ? 203 : 236) : (w < 900 ? 60 : 24);
      const fraction = Math.min(
        (h - topSpace - bottomSpace) / h,
        aspect * (mobile ? 1.51 : 0.83),
        0.89,
      );
      const distanceToPhone = 2.4 / (0.57349 * Math.max(0.29, fraction)) + 0.1;
      phoneShift = mobile ? 0 : 0.365;
      screenY = 0.5 + (topSpace - bottomSpace) / (2 * h);
      track = curve([
        [center, distance * 0.155 + 1.86, distance],
        [0.35, 4.06, Math.max(9, 4.7 / aspect + 2)],
        [4.04, 2.95, Math.max(8.35, 2 + 2.94 / aspect)],
        [
          2.65,
          2.5 + Math.sin(tilt) * distanceToPhone,
          1.97 + Math.cos(tilt) * distanceToPhone,
        ],
      ]);
      focus = curve([
        [center, 1.86, 0],
        [2.36, 1.34, 1.52],
        [2.65, 1.96, 1.78],
        [2.65, 2.5, 1.97],
      ]);
      last = -1;
      previousBookReady = false;
      fixedPhone = false;
      queue();
    }
    const clamp = (t) => Math.max(0, Math.min(1, t));
    const smooth = (v) => {
      const x = clamp(v);
      return x * x * (3 - 2 * x);
    };
    let idle = 0;
    let pan = null;
    skip.addEventListener("click", (event) => {
      if (still.matches || skip.hash !== "#board") return;
      event.preventDefault();
      stopSceneMotion();
      if (!pan) pan = { start: performance.now(), source: Math.max(0, last), cat: catPhase, phase: 0 };
      queue();
    });
    function cancelPan() {
      if (flight && (mobile || touch.matches)) {
        flight = null;
        last = -1;
        queue();
      }
      if (!pan || pan.reversing) return;
      pan.reversing = true;
      pan.start = performance.now();
      pan.from = pan.phase;
    }
    for (const type of ["wheel", "pointerdown", "keydown"])
      addEventListener(type, cancelPan, { passive: true });
    const boardMark = stop("board", boardAt + 3.86);
    // One gesture completes one chapter, including the camera path between chapters.
    const swipeStops = [0, ...tourMarks.map(el => parseFloat(el.style.top) / 100),
      flashAt + 0.24, bookAt + 0.18,
      ...["features", "faq", "library", "contact"]
        .map(id => parseFloat(document.getElementById(id).style.top) / 100)];

    let flight = null;
    const angles = () => {
      const e = camera.rotation.clone().reorder("YXZ");
      if (e.y > pi / 2) e.y -= 2 * pi;
      return e;
    };
    function navigate(event) {
      if (event.defaultPrevented || event.button || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target.closest('a[href^="#"]');
      if (!anchor) return;
      const dest = document.getElementById(anchor.hash.slice(1));
      if (!dest?.matches("#top, #phone-tour, .desk-stop")) return;
      event.preventDefault();
      flyTo(dest, anchor.hash);
    }
    function flyTo(dest, hash) {
      stopSceneMotion();
      const top = dest === root ? 0 : parseFloat(dest.style.top) / 100;
      if (!flight && !pan && Math.abs(last * length - top) < 0.002) {
        if (location.hash !== hash) history.pushState(null, "", hash);
        return;
      }
      const from = angles();
      const across = (from.y < -pi / 2) !== (top > boardAt + 2.43 && top < boardAt + 13.45);
      flight = still.matches ? null : {
        cat: catPhase, caption: Number(notes.style.opacity), page: active,
        from, position: camera.position.clone(), zoom: camera.zoom,
        shift: camera.projectionMatrix.elements.slice(8, 10),
        lift: (phone.position.y - 1.32) / 1.18,
        take: 1 - volume.rotation.y / (pi / 2 + 0.16),
        open: hinge.rotation.z / pi,
        card: card.rotation.y, scale: volume.scale.z,
        start: performance.now(), phase: 0, across,
        duration: stepped && across ? 4700 :
          stepped && (dest === bookMark || (catPhase > 0 && top < bookAt)) ? 3700 :
          across ? 3300 : dest === flashMark ? 2200 : 1850,
      };
      pan = null;
      velocity = 0;
      last = -1;
      if (location.hash !== hash) history.pushState(null, "", hash);
      scrollTo({
        top: scrollY + root.getBoundingClientRect().top + top * unit(),
        behavior: "instant",
      });
      queue();
    }
    document.addEventListener("click", navigate);
    // A user gesture always takes control from an anchor flight.
    function interruptFlight() {
      if (!flight && !pan) return;
      flight = null;
      pan = null;
      velocity = 0;
      last = -1;
      queue();
    }
    addEventListener("wheel", interruptFlight, { passive: true });
    addEventListener("touchstart", interruptFlight, { passive: true });
    // On narrow screens one gesture advances one scene stop. This prevents
    // momentum and large wheel deltas from skipping the phone, solver or papers.
    let gestureStart = null, gestureStartX = null, sceneMotion = 0;
    let sceneTarget = null;
    function stopSceneMotion() {
      if (sceneMotion) cancelAnimationFrame(sceneMotion);
      sceneMotion = 0;
      sceneTarget = null;
    }
    const freeScroll = target => target.closest(
      ".site-header, .key-stations-page, input:not(#probeSlider)");
    const solverPath = [[0,0,0], [.29,.17,.68], [.61,.46,1], [1,1,0]];
    const boardPath = [[0,0,0], [.32,.27,.94], [.55,.46,.77], [.77,.69,1.55], [1,1,0]];
    function sceneProgress(t, path, reverse) {
      if (!path) return smooth(t);
      const time = reverse ? 1 - t : t;
      const i = path.findIndex(([end], index) => index > 0 && time <= end);
      const [start, a, va] = path[i - 1], [end, b, vb] = path[i];
      const span = end - start, u = (time - start) / span;
      const value = a + (b - a) * smooth(u) +
        span * u * (1 - u) * ((1 - u) * va - u * vb);
      return reverse ? 1 - value : value;
    }
    function stepScene(direction) {
      if (!stepped || !direction || sceneMotion || !root.classList.contains("live")) return;
      interruptFlight();
      const origin = root.getBoundingClientRect().top + scrollY;
      const position = (scrollY - origin) / unit();
      const next = direction > 0
        ? swipeStops.find(stop => stop > position + 0.12)
        : swipeStops.findLast(stop => stop < position - 0.12);
      if (next === undefined) return;
      sceneTarget = next;
      const from = scrollY, to = origin + next * unit();
      const span = Math.abs(next - position);
      const low = Math.min(position, next), high = Math.max(position, next);
      const solver = low < bookAt && high > flashAt + 0.3;
      const board = (low < boardAt + 3.68 && high > boardAt) ||
        (low < boardAt + 14.7 && high > boardAt + 12.2);
      const duration = board ? 6400 : solver ? 5200 : Math.min(4600, 950 + 620 * span);
      let previous = performance.now(), elapsed = 0;
      function advance(now) {
        elapsed += Math.min(80, Math.max(0, now - previous));
        previous = now;
        const t = still.matches ? 1 : Math.min(1, elapsed / duration);
        const path = solver ? solverPath : board ? boardPath : null;
        const eased = sceneProgress(t, path, board && low > boardAt ? direction > 0 : direction < 0);
        scrollTo({ top: from + (to - from) * eased, behavior: "instant" });
        if (frame) cancelAnimationFrame(frame);
        draw(now, t === 1 ? next : position + (next - position) * eased);
        if (t < 1) sceneMotion = requestAnimationFrame(advance);
        else {
          sceneTarget = null;
          sceneMotion = 0;
          last = -1;
          queue();
        }
      }
      sceneMotion = requestAnimationFrame(advance);
    }
    function onSceneWheel(event) {
      if (!stepped || event.ctrlKey || !event.deltaY || freeScroll(event.target) ||
          root.getBoundingClientRect().bottom <= 0 || root.getBoundingClientRect().top >= innerHeight) return;
      event.preventDefault();
      stepScene(Math.sign(event.deltaY));
    }
    const probe = lab.querySelector("#probeSlider");
    let probeTouch = false, axis = null;
    function resetTouch() {
      gestureStart = gestureStartX = axis = null;
      probeTouch = false;
    }
    function moveProbe(x) {
      const box = probe.getBoundingClientRect();
      if (!box.width || !probe.offsetWidth) return;
      const radius = 13 * box.width / probe.offsetWidth;
      const value = Math.round(clamp((x - box.left - radius) / Math.max(1, box.width - 2 * radius)) * Number(probe.max));
      if (value === Number(probe.value)) return;
      probe.value = value;
      probe.dispatchEvent(new Event("input", { bubbles: true }));
    }
    function onSceneTouchStart(event) {
      resetTouch();
      if (!stepped || !root.classList.contains("live") || event.touches.length !== 1 || freeScroll(event.target)) return;
      probeTouch = event.target === probe;
      if (probeTouch) event.preventDefault();
      gestureStart = event.touches[0]?.clientY ?? null;
      gestureStartX = event.touches[0]?.clientX ?? null;
    }
    function onSceneTouchMove(event) {
      if (gestureStart === null || event.touches.length !== 1) return;
      if (event.cancelable) event.preventDefault();
      if (!probeTouch) return;
      const {clientX, clientY} = event.touches[0];
      const dx = Math.abs(clientX - gestureStartX);
      const dy = Math.abs(clientY - gestureStart);
      if (!axis && Math.max(dx, dy) > 9) axis = dx > dy * 1.3 ? "x" : "y";
      if (axis === "x") moveProbe(clientX);
    }
    function onSceneTouchEnd(event) {
      if (gestureStart === null) return;
      const movement = gestureStart - (event.changedTouches[0]?.clientY ?? gestureStart);
      const sideways = (event.changedTouches[0]?.clientX ?? gestureStartX) - gestureStartX;
      const adjust = probeTouch && (axis === "x" || (!axis && Math.abs(movement) < 10));
      resetTouch();
      if (adjust) {
        moveProbe(event.changedTouches[0].clientX);
        return;
      }
      if (Math.abs(movement) > 42 && Math.abs(movement) > Math.abs(sideways) * 1.2)
        stepScene(Math.sign(movement));
    }
    addEventListener("wheel", onSceneWheel, { passive: false });
    addEventListener("touchstart", onSceneTouchStart, { passive: false });
    addEventListener("touchcancel", resetTouch);
    addEventListener("touchmove", onSceneTouchMove, { passive: false });
    addEventListener("touchend", onSceneTouchEnd, { passive: true });

    function glide() {
      const { from, position, zoom, shift, phase, across } = flight;
      const to = angles();
      const blend = smooth(phase);
      const arc = Math.sin(pi * blend);
      const turn = across ? smooth((phase - 0.1) / 0.8) : blend;
      camera.position.lerp(position, 1 - blend);
      camera.position.y += arc * (across ? 0.65 : 0.45);
      if (across) {
        camera.position.x -= arc * 1.35;
        camera.position.z += (6.5 - camera.position.z) * arc;
      }
      camera.rotation.set(
        from.x + (to.x - from.x) * blend - (across ? (from.x + to.x) * arc * 0.42 : 0),
        from.y + (to.y - from.y) * turn, 0, "YXZ",
      );
      camera.zoom = (zoom + (camera.zoom - zoom) * blend) / (1 + arc * (across ? 0.55 : 0.09));
      const m = camera.projectionMatrix.elements;
      const x = m[8], y = m[9];
      camera.updateProjectionMatrix();
      m[8] = shift[0] + (x - shift[0]) * blend;
      m[9] = shift[1] + (y - shift[1]) * blend;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      return camera.rotation.y < -pi / 2;
    }

    let fixedPhone = false, shadowLift = -1, lastCurtainShadow = -Infinity;
    let previousTime = 0,
      velocity = 0;
    function draw(time, swipePosition) {
      frame = 0;
      clearTimeout(idle);
      if (flight) {
        flight.phase = clamp((time - flight.start) / flight.duration);
        if (flight.phase === 1) {
          flight = null;
          last = -1;
        }
        queue();
      }
      if (pan) {
        const dt = Math.max(0, time - pan.start);
        pan.phase = pan.reversing ? pan.from - dt / (stepped ? 4200 : 1800) : dt / (stepped ? 4200 : 2700);
        if (pan.phase >= 1) {
          scrollTo({
            top: root.getBoundingClientRect().top + scrollY + (boardAt + 3.86) * unit(),
            behavior: "instant",
          });
          last = -1;
          pan = null;
        } else if (pan.phase < 0) {
          pan = null;
          last = -1;
        }
        velocity = 0;
        queue();
      }
      const rect = root.getBoundingClientRect();
      if (document.hidden || rect.bottom <= 0 || rect.top >= innerHeight)
        return;
      const range = rect.height - viewH;
      const rawProgress = clamp(-rect.top / range) * length;
      const progress = stepped && Math.abs(rawProgress - tourStart) * range <= length
        ? tourStart : rawProgress;
      const target = swipePosition !== undefined ? swipePosition / length :
        (progress <= tourStart || progress >= endPhone
          ? progress
          : tourStart +
            Math.min(
              pages.length - 1,
              Math.round((progress - tourStart) / step),
            ) *
              step) / length;
      const elapsed = Math.min(64, time - previousTime);
      previousTime = time;
      let t = target;
      if (pan) t = pan.source;
      else if (mobile || touch.matches) {
        // Native momentum already interpolates touch scrolling.
        velocity = 0;
      } else if (
        last >= 0 &&
        rect.bottom > 0 &&
        (Math.abs(target - last) > 0.00015 || Math.abs(velocity) > 0.000004)
      ) {
        const speed =
            target * length >= boardAt
              ? 0.01
              : target * length >= tourStart
                ? 0.011
                : 0.014,
          gap = last - target,
          slope = velocity + speed * gap;
        const decay = Math.exp(-elapsed * speed);
        t = clamp(target + (gap + slope * elapsed) * decay);
        velocity = (velocity - speed * slope * elapsed) * decay;
        queue();
      } else velocity = 0;
      const inRoom = t * length > boardAt;
      if (inRoom && !frame)
        idle = setTimeout(queue, 60020 - (Date.now() % 60000));
      const timeChanged = inRoom && wallTour.refreshClock();
      const roomDistance = pan ? 1.18 + 2.68 * pan.phase : t * length - boardAt;
      const depart = pan ? smooth(pan.phase / 0.34) : 0;
      const breeze = !constrained && (!handheld || last !== t) && wallTour.animate(time, roomDistance);
      if (breeze && time - lastCurtainShadow >= 100) {
        renderer.shadowMap.needsUpdate = true;
        lastCurtainShadow = time;
      }
      if (breeze && !handheld && !frame) {
        clearTimeout(idle);
        idle = setTimeout(queue, 36);
      }
      if (!flight && !pan && !textureChanged && last === t && t * length > tourStart && !timeChanged && !breeze && !catDelay)
        return;
      textureChanged = false;
      const changed = !!flight || !!pan || last !== t;
      last = t;
      const distance = swipePosition ?? (stepped && !pan && progress === tourStart ? tourStart : t * length);
      const blend = flight ? smooth(flight.phase) : 1;
      const arrive = flight ? smooth((flight.phase - 0.65) / 0.35) : 1;
      const propBlend = flight?.across
        ? smooth((flight.phase - (roomDistance > 0 ? 0.56 : 0)) / 0.44)
        : blend;
      const move = (key, end) => flight ? flight[key] + (end - flight[key]) * propBlend : end;
      const approach = clamp(distance / tourStart);
      const wake =
        arrive * (1 - depart) * smooth((approach - 0.78) / 0.22) *
        (1 - smooth((distance - endPhone) / 0.38));
      if (flight?.caption && flight.phase < 0.32) {
        screen(flight.page, flight.caption * (1 - smooth(flight.phase / 0.32)));
      } else if (changed && (distance < endPhone + 0.5 || notes.style.opacity !== "0"))
        screen(
          Math.min(
            pages.length - 1,
            Math.max(0, (distance - tourStart) / step),
          ),
          wake,
        );
      const phoneOnly = stepped && wake === 1 && !flight && !pan && distance >= tourStart && distance <= endPhone;
      if (fixedPhone && phoneOnly) {
        syncPhonePixels();
        return;
      }
      fixedPhone = phoneOnly;
      const travel = approach - (0.25 * Math.sin(approach * 6 * pi)) / (6 * pi);
      const fade = Math.max(1 - arrive, depart, smooth(approach * 6));
      copy.style.opacity = 1 - fade;
      copy.style.transform = "translateY(" + -32 * fade + "px)";
      copy.inert = fade === 1;
      camera.zoom = 1;
      camera.rotation.order = "XYZ";
      camera.position.copy(track.getPoint(travel));
      const out = smooth((distance - endPhone) / 1.32);
      const lift = move("lift", (1 - depart) * smooth((approach - 0.33) / 0.59) * (1 - out));
      phone.position.y = 1.32 + 1.18 * lift;
      phone.position.z = 0.34 * lift;
      phone.rotation.set(-tilt, 0, 0);
      const overhead = smooth((distance - endPhone) / 1.42);
      catPhase = pan ? pan.cat + (1-pan.cat)*smooth(pan.phase/.38) :
        move("cat", clamp((distance - flashAt - .28) / 1.16));
      const take = move("take", smooth((distance - flashAt - .72) / 1.06)) *
        smooth((catPhase - .35) / .35);
      const open = move("open", smooth((distance - flashAt - 1.78) / 1.05)) * smooth((catPhase-.55)/.38);
      const closeup = smooth((distance - flashAt - 2.58) / 0.67);
      const cardReady =
        distance >= flashAt - 0.014 && distance < flashAt + 0.78;
      const bookReady = distance >= bookAt && distance <= boardAt;
      skip.hidden = !!flight || !!pan || distance >= boardAt;
      cardView.inert = !cardReady || !!pan;
      const controls = (1 - smooth(catPhase/.12)) * arrive * smooth((distance - flashAt + 0.16) / 0.16) *
        (1 - smooth((distance - flashAt - 0.72) / 0.16)) * (1 - depart);
      cardView.style.setProperty("--controls", controls);
      const unfolding = open > 0.51 && distance < bookAt;
      bookView.inert = !bookReady;
      pageNav.hidden = !!flight || !!pan || distance < 0.12 || distance > endPhone + 0.02;
      const skipTarget = distance > flashAt - 0.01 ? "#features" : "#board";
      if (skip.getAttribute("href") !== skipTarget) {
        skip.href = skipTarget;
        skip.textContent = skipTarget === "#features" ? "Features ↓" : "Skip tour ↓";
      }
      const w = viewW, h = viewH;
      const single = w <= h || (w < 720 && aspect < 1.22);
      const flashHeight = Math.min(Math.max(178, h - 220), w * 1.05, 525);
      const bookHeight = Math.min(
        h - (h < 550 ? 98 : 122),
        w * (single ? 1.65 : 0.638),
        950,
      );
      const bookWidth = single
        ? Math.min(w * 0.94, bookHeight * 0.77)
        : (bookHeight * 1.92) / 2.57;
      const stretch = single ? ((bookHeight / bookWidth) * 1.92) / 2.57 : 1;
      volume.scale.z = move("scale", 1 + (stretch - 1) * closeup);
      const yCard = 0.5 + 18 / h;
      const yBook = 0.5 + (h < 550 ? 34 : 39) / h;
      card.rotation.y = move("card", -0.24 * (1 - overhead));
      book.position.x = 2.55 + take * 2.25;
      book.position.z = 4.04;
      volume.rotation.y = (pi / 2 + 0.16) * (1 - take);
      volume.position.set(
        2.55 - 1.59 * take,
        1.2 - 0.96 * take + (flight ? 1.25 : 3.1) * Math.sin(take * pi),
        4.25 * take,
      );
      // The boards separate first. Half the paper block follows the front board.
      const coverOpen = single ? open : 1 - (1-open)**1.45;
      coverHinge.rotation.z = pi * coverOpen;
      coverHinge.position.y = .035 - .07 * smooth(coverOpen);
      hinge.rotation.z = pi * open;
      hinge.position.y = 0.035 - 0.07 * smooth(open);
      spine.scale.y = 1 - 0.58 * smooth(open / 0.55);
      spine.scale.z = 1 - 0.025 * smooth(open);
      if (lastOpen !== open) {
        lastOpen = open;
        const flex = Math.sin(pi * open);
        leftMargin(0.009 + 0.065 * flex + 0.035 * Math.sin(pi * open ** 4));
        rightMargin(0.009 + 0.039 * flex);
      }
      shadeBook.visible = open > 0.9;

      cardView.style.setProperty("--card-height", flashHeight + "px");
      const cardEye = 0.169 + (1.75 * h) / (flashHeight * 0.57349);
      const beamEye = 0.224 + (stretch * 2.57 * h) / (bookHeight * 0.57349);
      const follow = smooth((distance - flashAt - 0.72) / 1.82);
      const bookX = single ? 0.96 : 0;
      const look = new V(0.09, 0.169, 1.31).lerp(
        new V(bookX * closeup, 0.224, 4.25),
        follow,
      );
      const high = new V(
        look.x,
        cardEye + (Math.max(8, 7.8 / aspect) - cardEye) * follow,
        look.z + 0.001,
      );
      high.y += (beamEye - high.y) * closeup;
      high.z += Math.sin(follow * pi) * 1.7;
      const aim = focus.getPoint(travel).lerp(look, overhead);
      camera.position.lerp(high, overhead);
      camera.position.y += Math.sin(overhead * pi) * 1.85;
      // Pull back briefly so the leap is visible before the beam book opens.
      const peek = still.matches || flight || pan ? 0 :
        smooth((distance-flashAt-.24)/(stepped ? .54 : .205)) * (1-smooth((distance-flashAt-.95)/(stepped ? .8 : .56)));
      aim.lerp(new V(2.56 + 2.35*smooth((catPhase-.22)/.32),1.78 + 1.14*smooth((catPhase-.2)/.26),.54),peek);
      camera.position.lerp(new V(.48,6.6,Math.max(7,3.5/aspect)),peek);
      camera.lookAt(aim);

      halo.quaternion.copy(camera.quaternion);
      const clock = time * 0.001;
      if (dust.length && !handheld && approach < 1 && !frame) idle = setTimeout(queue, 55);
      for (const { speck, x, y, z, phase } of dust) {
        speck.visible = approach < 1;
        speck.position.set(
          x + 0.16 * Math.sin(clock * 0.34 + phase),
          y + 0.29 * Math.sin(clock * 0.26 + phase),
          z + 0.09 * Math.cos(clock * 0.28 + phase),
        );
        speck.quaternion.copy(camera.quaternion);
        speck.material.opacity =
          (0.35 + 0.26 * Math.sin(clock * 0.92 + phase)) * (1 - wake);
      }
      camera.updateProjectionMatrix();
      const compose = smooth((approach - 0.69) / 0.31);
      camera.projectionMatrix.elements[8] =
        -phoneShift * compose * (1 - overhead);
      camera.projectionMatrix.elements[9] =
        2 * offset * (1 - smooth(approach * 3)) +
        (screenY * 2 - 1) * compose * (1 - overhead) +
        overhead * (2 * (yCard + (yBook - yCard) * follow) - 1);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      const showBook = wallTour.draw(roomDistance, w, h, pan?.phase, flight && glide);
      camera.updateMatrixWorld();
      catDelay = poseCat(catPhase, time);
      if (catDelay && !frame && !sceneMotion && !breeze && !(dust.length && !handheld && approach < 1)) {
        clearTimeout(idle);
        idle = setTimeout(queue, catDelay);
      }
      const point = jarCenter.copy(jar.position).setY(0.52).applyMatrix4(camera.matrixWorldInverse);
      const depth = -point.z;
      point.applyMatrix4(camera.projectionMatrix);
      tip.hidden = depth <= 0 || !!flight || !!pan || point.z > 1 || point.z < -1 ||
        Math.abs(point.x) > 1 || Math.abs(point.y) > 1 ||
        (approach >= 1 && roomDistance <= 0);
      if (!tip.hidden) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const rim of rims) {
          const p = rimPoint.copy(rim).add(jar.position).project(camera);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
        tip.style.left = (2 + minX + maxX) * 25 + "%";
        tip.style.top = (2 - minY - maxY) * 25 + "%";
        tip.style.width = (maxX - minX) * w / 2 + "px";
        tip.style.height = (maxY - minY) * h / 2 + "px";
      }
      syncPhonePixels();
      pagePixels.hidden = !(wake === 1 && !flight && !pan);
      if (!pagePixels.hidden) {
        display.updateWorldMatrix(true, false);
        const corner = sign => new V(sign * 0.51, -sign * 1.143, 0)
          .applyMatrix4(display.matrixWorld).project(camera);
        const tl = corner(-1), br = corner(1);
        Object.assign(pagePixels.style, {
          left: (1 + tl.x) * 50 + "%",
          top: (1 - tl.y) * 50 + "%",
          width: (br.x - tl.x) * 50 + "%",
          height: (tl.y - br.y) * 50 + "%",
        });
      }
      cardView.hidden = flight ? take > 0.35 : roomDistance > 2.1 || (take > 0.35 && roomDistance <= 0 && !pan);
      if (!cardView.hidden) {
        cardView.style.opacity = flight ? 1 - smooth((take - 0.12) / 0.23) : pan ? 1 - depart :
          roomDistance > 0 ? smooth(roomDistance) * (1 - smooth((roomDistance - 1.5) / 0.6)) :
          1 - smooth((take - 0.12) / 0.23);
        projectPage(
          cardView,
          card,
          [-0.695, 0.169, -0.875],
          [1.75 / flashHeight, 0, 0],
          [0, 0, 1.75 / flashHeight],
        );
      }

      bookView.hidden = flight ? open <= 0.51 : !(unfolding || showBook || bookReady);
      bookView.classList.add("unfolding");
      // The compact book projects a single sheet. Move the actual controls
      // with the plots so their event listeners and probe value survive rotation.
      if (single && left.parentNode !== chartFace) chartFace.prepend(left);
      if (!single && left.parentNode !== lab) lab.prepend(left);
      bookView.classList.toggle("compact-book", single);
      bookView.classList.toggle("project-compact", single);
      if (androidChrome && single && w < h && w < 600 && !bookView.hidden) {
        if (!releasePlots) releasePlots = mountPlots();
      } else if (releasePlots) {
        releasePlots();
        releasePlots = null;
      }
      if (!bookView.hidden && single) {
        const layoutWidth = 682 * bookWidth / bookHeight;
        lab.style.width = layoutWidth + "px";
        lab.style.opacity = smooth((open - 0.53) / 0.12);
        left.removeAttribute("style");
        right.removeAttribute("style");
        projectPage(
          lab,
          volume,
          [-0.96, -0.019, -1.285],
          [1.92 / layoutWidth, 0, 0],
          [0, 0, 2.57 / 682],
        );
      } else if (!bookView.hidden) {
        if (handheld) clearMobileLayout();
        lab.style.width = "";
        lab.style.opacity = 1;
        lab.style.transform = "";
        left.style.opacity = smooth((open - 0.51) / 0.19);
        right.style.opacity = smooth((open - 0.53) / 0.12);
        projectPage(
          left,
          hinge,
          [1.92, -0.016, -1.285],
          [-1.92 / 420, 0, 0],
          [0, 0, 2.57 / 562],
        );
        projectPage(
          right,
          volume,
          [-0.96, -0.019, -1.285],
          [1.92 / 420, 0, 0],
          [0, 0, 2.57 / 562],
        );
      }

      if (
        bookReady &&
        !flight && previousBookReady &&
        distance < boardAt &&
        distance > bookAt + 0.02
      )
        return;
      previousBookReady = !flight && bookReady && distance < boardAt;
      if (
        !constrained && changed &&
        (flight || lift !== shadowLift || (distance >= endPhone && distance < boardAt + 1))
      ) {
        renderer.shadowMap.needsUpdate = true;
        shadowLift = lift;
      }
      renderer.render(scene, camera);

    }
    function onScroll() {
      if (!sceneMotion) queue();
    }
    function queue() {
      if (!frame && !sceneMotion) frame = requestAnimationFrame(draw);
    }
    function fallback(event) {
      disposeScene = null;
      canvas.removeEventListener("webglcontextlost", fallback);
      still.removeEventListener("change", fallback);
      stopSceneLighting?.();
      cancelAnimationFrame(frame);
      stageObserver?.disconnect();
      cancelAnimationFrame(resizing);
      clearTimeout(idle);
      releasePage();
      restoreDemos();
      document.removeEventListener("click", navigate);
      removeEventListener("wheel", interruptFlight);
      removeEventListener("touchstart", interruptFlight);
      stopSceneMotion();
      removeEventListener("wheel", onSceneWheel);
      removeEventListener("touchstart", onSceneTouchStart);
      removeEventListener("touchmove", onSceneTouchMove);
      removeEventListener("touchcancel", resetTouch);
      removeEventListener("touchend", onSceneTouchEnd);
      notes.remove();
      skip.remove();
      document.getElementById("board")?.remove();
      for (const type of ["wheel", "pointerdown", "keydown"])
        removeEventListener(type, cancelPan);
      marker.remove();
      oldTour.hidden = false;
      link.href = "#tour";
      document.removeEventListener("visibilitychange", queue);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
      root.classList.remove("live");
      showPhoto(event?.type === "webglcontextlost"
        ? "The browser lost the 3D graphics connection. Showing 2D. Select 3D to retry."
        : "");
      document.documentElement.classList.remove("light-rendering");
      tip.remove();
      pagePixels.remove();
      canvas.remove();
      copy.removeAttribute("style");
      copy.inert = false;
      scene.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.map?.dispose();
        obj.material?.dispose();
      });
      wallBounce.dispose();
      renderer.dispose();
    }
    let resizing = 0;
    const onResize = () => {
      if (resizing) return;
      resizing = requestAnimationFrame(() => {
        resizing = 0;
        resize();
      });
    };
    let stopSceneLighting;
    disposeScene = fallback;
    canvas.addEventListener("webglcontextlost", fallback, { once: true });
    if (!still.matches) still.addEventListener("change", fallback, { once: true });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
    html.remove("scene-loading");
    const stageObserver = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    stageObserver?.observe(stage);
    stopSceneLighting = watchLighting(updateLighting);
    document.addEventListener("visibilitychange", queue);
    resize();
    try {
      if (!constrained) scene.traverse((obj) => {
        for (const mat of [].concat(obj.material || []))
          if (mat.map) renderer.initTexture(mat.map);
      });
      if (!constrained && gl.getExtension("KHR_parallel_shader_compile"))
        renderer.compileAsync(scene, camera).catch(() => {});
      else if (!constrained) renderer.compile(scene, camera);
    } catch {}
    const destination = document.getElementById(location.hash.slice(1));
    if (destination?.matches(".desk-stop,#phone-tour"))
      destination.scrollIntoView({ behavior: "instant" });
  }
})();
