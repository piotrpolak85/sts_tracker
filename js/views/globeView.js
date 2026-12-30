let THREE = null;
let stan = null;
let obiektSladu = null;
let obiektFootprintu = null;
let obiektSatelity = null;
let obiektObserwatora = null;

function punktNaSferze(longitude, latitude, promien = 1) {
  const lon = longitude * Math.PI / 180;
  const lat = latitude * Math.PI / 180;
  return new THREE.Vector3(
    -promien * Math.cos(lat) * Math.cos(lon),
    promien * Math.sin(lat),
    promien * Math.cos(lat) * Math.sin(lon)
  );
}

function wyodrebnijPierscienie(geoJson) {
  const pierscienie = [];
  const dodaj = geometry => {
    if (!geometry) return;
    if (geometry.type === 'Polygon') {
      (geometry.coordinates || []).forEach(ring => pierscienie.push(ring));
    } else if (geometry.type === 'MultiPolygon') {
      (geometry.coordinates || []).forEach(poly => poly.forEach(ring => pierscienie.push(ring)));
    } else if (geometry.type === 'GeometryCollection') {
      (geometry.geometries || []).forEach(dodaj);
    }
  };

  if (geoJson?.type === 'FeatureCollection') {
    geoJson.features?.forEach(feature => dodaj(feature.geometry));
  } else if (geoJson?.type === 'Feature') {
    dodaj(geoJson.geometry);
  } else {
    dodaj(geoJson);
  }
  return pierscienie;
}

function dodajSiatke(scene) {
  const material = new THREE.LineBasicMaterial({
    color: 0x112636,
    transparent: true,
    opacity: 0.75
  });
  const group = new THREE.Group();

  for (let lat = -60; lat <= 60; lat += 30) {
    const points = [];
    for (let lon = -180; lon <= 180; lon += 3) {
      points.push(punktNaSferze(lon, lat, 1.005));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
  }

  for (let lon = -150; lon <= 180; lon += 30) {
    const points = [];
    for (let lat = -90; lat <= 90; lat += 3) {
      points.push(punktNaSferze(lon, lat, 1.005));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
  }
  scene.add(group);
}

function dodajKontynenty(scene, geoJson) {
  const rings = wyodrebnijPierscienie(geoJson);
  const material = new THREE.LineBasicMaterial({
    color: 0x00ff66,
    transparent: true,
    opacity: 0.62
  });
  const group = new THREE.Group();

  for (const ring of rings) {
    if (ring.length < 2) continue;
    const points = ring.map(([lon, lat]) => punktNaSferze(lon, lat, 1.008));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
  }
  scene.add(group);
}

function ustawObrotMyza(canvas, globeGroup) {
  let dragged = false;
  let previousX = 0;
  let previousY = 0;

  canvas.addEventListener('pointerdown', event => {
    dragged = true;
    previousX = event.clientX;
    previousY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!dragged) return;
    const dx = event.clientX - previousX;
    const dy = event.clientY - previousY;
    globeGroup.rotation.y += dx * 0.006;
    globeGroup.rotation.x += dy * 0.006;
    globeGroup.rotation.x = Math.max(-1.25, Math.min(1.25, globeGroup.rotation.x));
    previousX = event.clientX;
    previousY = event.clientY;
  });
  canvas.addEventListener('pointerup', event => {
    dragged = false;
    canvas.releasePointerCapture(event.pointerId);
  });
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const mnoznik = event.deltaY > 0 ? 1.08 : 0.92;
    const odleglosc = stan?.camera.position.length() * mnoznik;
    if (odleglosc >= 2.5 && odleglosc <= 7) {
      stan.camera.position.setLength(odleglosc);
    }
  });
}

async function inicjalizuj(canvas) {
  if (stan?.canvas === canvas) return true;
  if (!THREE) {
    THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x050a0e, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.25, 4.1);

  const globeGroup = new THREE.Group();
  scene.add(globeGroup);

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 64, 64),
    new THREE.MeshPhongMaterial({
      color: 0x0a141d,
      specular: 0x112636,
      shininess: 18
    })
  );
  globeGroup.add(earth);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.04, 64, 64),
    new THREE.MeshBasicMaterial({
      color: 0x00ff66,
      transparent: true,
      opacity: 0.08,
      side: THREE.BackSide
    })
  );
  globeGroup.add(atmosphere);

  scene.add(new THREE.AmbientLight(0xd0e6f5, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(3, 2, 4);
  scene.add(sun);

  dodajSiatke(globeGroup);
  ustawObrotMyza(canvas, globeGroup);

  stan = { canvas, renderer, scene, camera, globeGroup };
  obiektSladu = null;
  obiektFootprintu = null;
  obiektSatelity = null;
  obiektObserwatora = null;
  resizeGlobe();
  return true;
}

function resizeGlobe() {
  if (!stan) return;
  const { canvas, renderer, camera } = stan;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function usunObiekt(stary) {
  if (!stary) return;
  stan.globeGroup.remove(stary);
  stary.traverse(child => {
    child.geometry?.dispose();
    if (Array.isArray(child.material)) child.material.forEach(material => material.dispose());
    else child.material?.dispose();
  });
}

function ustawKontynenty(geoJson) {
  if (!geoJson) return;
  const rings = wyodrebnijPierscienie(geoJson);
  const material = new THREE.LineBasicMaterial({ color: 0x00ff66, transparent: true, opacity: 0.62 });
  let group = stan.globeGroup.getObjectByName('kontynenty');
  if (group) usunObiekt(group);
  group = new THREE.Group();
  group.name = 'kontynenty';

  for (const ring of rings) {
    if (ring.length < 2) continue;
    const points = ring.map(([lon, lat]) => punktNaSferze(lon, lat, 1.012));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
  }
  stan.globeGroup.add(group);
}

export async function rysujGlobe(canvas, dane) {
  try {
    await inicjalizuj(canvas);
  } catch (blad) {
    console.error('Nie udało się uruchomić widoku Three.js:', blad);
    return;
  }

  resizeGlobe();
  if (!stan.globeGroup.getObjectByName('kontynenty') && dane.geoJson) {
    ustawKontynenty(dane.geoJson);
  }

  usunObiekt(obiektSladu);
  obiektSladu = new THREE.Group();
  for (const segment of dane.slad || []) {
    if (segment.length < 2) continue;
    const points = [];
    let lastFuture = null;
    for (let i = 0; i < segment.length; i++) {
      const point = segment[i];
      const future = Boolean(point.przyszlosc);
      if (lastFuture !== null && future !== lastFuture) {
        if (points.length > 1) {
          obiektSladu.add(new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(points),
            new THREE.LineBasicMaterial({ color: lastFuture ? 0xffb000 : 0x00ff66 })
          ));
        }
        points.length = 0;
      }
      points.push(punktNaSferze(point.longitude, point.latitude, 1.045));
      lastFuture = future;
    }
    if (points.length > 1) {
      obiektSladu.add(new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: lastFuture ? 0xffb000 : 0x00ff66 })
      ));
    }
  }
  stan.globeGroup.add(obiektSladu);

  usunObiekt(obiektFootprintu);
  if (dane.footprint?.obwod?.length) {
    const points = dane.footprint.obwod.map(([lon, lat]) => punktNaSferze(lon, lat, 1.055));
    obiektFootprintu = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x00ff66, transparent: true, opacity: 0.75 })
    );
    stan.globeGroup.add(obiektFootprintu);
  }

  usunObiekt(obiektSatelity);
  if (dane.satelity?.[0]?.pozycja) {
    const pozycja = dane.satelity[0].pozycja;
    const promien = 1.05 + Math.max(0, pozycja.altitude) / 6378.137 * 0.9;
    obiektSatelity = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xffb000 })
    );
    obiektSatelity.position.copy(punktNaSferze(pozycja.longitude, pozycja.latitude, promien));
    stan.globeGroup.add(obiektSatelity);
  }

  usunObiekt(obiektObserwatora);
  if (dane.obserwator) {
    obiektObserwatora = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x00ff66 })
    );
    obiektObserwatora.position.copy(punktNaSferze(
      dane.obserwator.longitude,
      dane.obserwator.latitude,
      1.018
    ));
    stan.globeGroup.add(obiektObserwatora);
  }

  stan.renderer.render(stan.scene, stan.camera);
}
