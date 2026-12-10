/* Timzy virtual tailoring studio. */
(async function () {
  const mount = document.getElementById('timzy3d');
  if (!mount) return;
  const preview = document.getElementById('senator3dPreview');
  // Retry links preserve the user's selected material and reopen the fitting room.
  function openFromLink() {
    if (preview && (new URLSearchParams(location.search).get('studio') === '1' ||
        location.hash === '#virtualStudio')) preview.open = true;
  }
  openFromLink();
  window.addEventListener('hashchange', openFromLink);
  document.querySelectorAll('a[href="#virtualStudio"]').forEach(link => {
    link.addEventListener('click', () => { if (preview) preview.open = true; });
  });
  if (preview && !preview.open) {
    await new Promise(resolve => {
      function onToggle() {
        if (!preview.open) return;
        preview.removeEventListener('toggle', onToggle);
        resolve();
      }
      preview.addEventListener('toggle', onToggle);
    });
  }

  const status = document.getElementById('studioStatus');
  const retry = document.getElementById('studioRetry');
  const controls = {
    build: document.getElementById('studioBuild'),
    top: document.getElementById('studioOutfit'),
    neckline: document.getElementById('studioNeckline'),
    topColor: document.getElementById('studioColor'),
    trouserStyle: document.getElementById('studioTrouserStyle'),
    shoeStyle: document.getElementById('studioShoeStyle'),
    trouserColor: document.getElementById('studioTrouser'),
    shoeColor: document.getElementById('studioShoe'),
  };
  const colors = {
    navy: 0x203451, black: 0x252525, cream: 0xd5c6a5,
    burgundy: 0x713645, forest: 0x345847, brown: 0x59402d,
  };
  const buildScales = { slim: [0.89, 0.91], standard: [1, 1], broad: [1.13, 1.15] };
  const storageKey = 'timzy-virtual-look';
  const saveButton = document.getElementById('studioSave');
  const viewButtons = Array.from(document.querySelectorAll('[data-studio-view]'));
  const zoomButtons = Array.from(document.querySelectorAll('[data-studio-zoom]'));
  const interactiveFields = [...Object.values(controls), ...viewButtons, ...zoomButtons, saveButton];
  interactiveFields.forEach(field => { field.disabled = true; });
  mount.setAttribute('aria-busy', 'true');

  document.getElementById('studioSave').addEventListener('click', () => {
    try {
      const values = Object.fromEntries(Object.entries(controls).map(([key, field]) => [key, field.value]));
      localStorage.setItem(storageKey, JSON.stringify({ ...values, version: 2 }));
      status.textContent = 'Outfit saved on this device.';
    } catch {
      status.textContent = 'Unable to save the outfit on this device.';
    }
  });

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const [key, field] of Object.entries(controls)) {
      const value = saved?.version === 1 && key === 'topColor' ? saved.color : saved?.[key];
      if (Array.from(field.options).some(option => option.value === value)) field.value = value;
    }
  } catch {
    // Preferences are optional when storage cannot be read.
  }

  const unavailable = 'The 3D preview is unavailable. You can still browse the catalogue below.';
  let stage = 'Loading 3D libraries';
  function showStage(next) {
    stage = next;
    status.textContent = next + '…';
  }
  function withDeadline(promise, ms, label) {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(label + ' timed out')), ms);
    })]).finally(() => clearTimeout(timer));
  }
  function retryStudio() {
    const url = new URL(location.href);
    url.searchParams.set('studio', '1');
    url.hash = 'virtualStudio';
    if (url.search === location.search) location.reload();
    else location.replace(url.href);
  }
  retry.addEventListener('click', retryStudio);
  let release = () => {};
  try {
    showStage(stage);
    const [THREE, { GLTFLoader }] = await withDeadline(Promise.all([
      import('three'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js'),
    ]), 20000, '3D libraries');
    const loader = new GLTFLoader();
    async function loadModel(file) {
      const url = new URL('../models/' + file, import.meta.url);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      let data;
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Model unavailable: ' + response.status);
        data = await response.arrayBuffer();
      } catch (error) {
        if (controller.signal.aborted) throw new Error('Model download timed out');
        throw error;
      } finally { clearTimeout(timer); }
      if (data.byteLength < 20) throw new Error('Incomplete GLB: ' + file);
      const header = new DataView(data);
      if (header.getUint32(0, true) !== 0x46546c67 ||
          header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== data.byteLength) {
        throw new Error('Invalid GLB header: ' + file);
      }
      return (await withDeadline(loader.parseAsync(data, new URL('.', url).href), 20000, 'Model processing')).scene;
    }

    showStage('Loading male avatar');
    const avatar = await loadModel('timzy-male-avatar.glb?v=2');
    // The skinned meshes need current world matrices before measuring the posed avatar.
    avatar.updateMatrixWorld(true);
    // Relax the arms for the fit of the Senator sleeves.
    for (const [side, angle] of [['L', -0.24], ['R', 0.24]]) {
      const bone = avatar.getObjectByName('upperarm01' + side);
      if (!bone?.isBone) continue;
      const worldRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0, angle));
      const parentRotation = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.premultiply(parentRotation.clone().invert().multiply(worldRotation).multiply(parentRotation));
    }
    avatar.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(avatar, true);
    const size = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(size.length()) || size.y <= 0) throw new Error('Invalid avatar bounds');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0ede7);
    const root = new THREE.Group();
    const model = new THREE.Group();
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    model.add(avatar);
    root.add(model);
    scene.add(root);
    // Keep the unclothed base mesh out of view until an outfit is available.
    root.visible = false;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8c8a84, 2.4));
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(3, 7, 5);
    scene.add(light);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    showStage('Initializing WebGL');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' }); }
    // Limit drawing-buffer cost on high-density mobile displays.
    const maxRenderPixels = 1200000;
    let previousWidth = 0, previousHeight = 0, previousRatio = 0;
    let frame = null;
    let contextLost = false;
    let zoom = 1;
    let failed = false;
    let observer;
    const listeners = new AbortController();
    release = () => {
      failed = true;
      listeners.abort();
      observer?.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      const geometries = new Set(), materials = new Set(), textures = new Set();
      scene.traverse(object => {
        if (object.geometry) geometries.add(object.geometry);
        for (const material of [object.material].flat().filter(Boolean)) {
          materials.add(material);
          for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        }
      });
      textures.forEach(texture => texture.dispose());
      materials.forEach(material => material.dispose());
      geometries.forEach(geometry => geometry.dispose());
      renderer.dispose();
    };
    renderer.domElement.setAttribute('aria-label', 'Rotatable 3D outfit preview');
    mount.appendChild(renderer.domElement);

    function render() {
      if (failed || frame !== null || contextLost || (preview && !preview.open)) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        if (!contextLost && (!preview || preview.open)) renderer.render(scene, camera);
      });
    }
    function resize() {
      const width = mount.clientWidth;
      const height = mount.clientHeight;
      if (failed || !width || !height) return;
      camera.aspect = width / height;
      const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const halfWidth = Math.hypot(size.x * root.scale.x, size.z * root.scale.z) / 2;
      const distance = Math.max(size.y / 2, halfWidth / camera.aspect) * 1.2 / halfFov + halfWidth;
      camera.zoom = zoom;
      camera.position.set(0, size.y / 2, distance);
      camera.lookAt(0, size.y / 2, 0);
      camera.updateProjectionMatrix();
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(maxRenderPixels / (width * height)));
      if (width !== previousWidth || height !== previousHeight || ratio !== previousRatio) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        previousWidth = width;
        previousHeight = height;
        previousRatio = ratio;
      }
      render();
    }
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(resize);
      observer.observe(mount);
    } else window.addEventListener('resize', resize, { signal: listeners.signal });
    preview?.addEventListener('toggle', resize, { signal: listeners.signal });
    resize();

    document.querySelectorAll('[data-studio-view]').forEach(button => {
      button.addEventListener('click', () => {
        root.rotation.y = Number(button.dataset.studioView);
        render();
      }, { signal: listeners.signal });
    });
    zoomButtons.forEach(button => {
      button.addEventListener('click', () => {
        if (button.dataset.studioZoom === 'reset') { zoom = 1; root.rotation.y = 0; }
        else zoom = Math.max(1, Math.min(1.8, zoom + Number(button.dataset.studioZoom)));
        resize();
      }, { signal: listeners.signal });
    });

    const canvas = renderer.domElement;
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      contextLost = true;
      status.textContent = '3D graphics interrupted. Retry the preview if it does not recover automatically.';
      retry.hidden = false;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      retry.hidden = true;
      status.textContent = root.visible ? '3D wardrobe ready. Custom necklines temporarily unavailable.' : 'Loading interactive preview…';
      resize();
    });
    let pointer = null;
    let lastX = 0;
    canvas.addEventListener('pointerdown', event => {
      if (pointer !== null || event.button !== 0) return;
      pointer = event.pointerId;
      lastX = event.clientX;
      canvas.setPointerCapture(pointer);
    });
    canvas.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer || !root.visible) return;
      root.rotation.y += (event.clientX - lastX) * 0.012;
      lastX = event.clientX;
      render();
    });
    canvas.addEventListener('lostpointercapture', event => {
      if (event.pointerId === pointer) pointer = null;
    });

    showStage('Loading wardrobe model');
    const wardrobe = await loadModel('timzy-wardrobe.glb');
    model.add(wardrobe);
    const longTop = wardrobe.getObjectByName('LongTunic');
    const shortTop = wardrobe.getObjectByName('ShortTunic');
    const trousers = wardrobe.getObjectByName('Trousers');
    const shoes = wardrobe.getObjectByName('Shoes');
    const polo = wardrobe.getObjectByName('PoloShirt');
    const relaxed = wardrobe.getObjectByName('RelaxedTrousers');
    const tall = wardrobe.getObjectByName('TallBoots');
    if (!longTop || !shortTop || !trousers || !shoes || !relaxed || !tall || !polo) throw new Error('Incomplete wardrobe');

    function findMaterials(group, prefix) {
      const materials = new Set();
      group.traverse(object => {
        if (!object.isMesh) return;
        for (const material of [object.material].flat()) {
          if (material.color && material.name.startsWith(prefix)) materials.add(material);
        }
      });
      return materials;
    }
    const slots = [
      [controls.topColor, new Set([...findMaterials(longTop, 'Main fabric'), ...findMaterials(shortTop, 'Main fabric'), ...findMaterials(polo, 'Main fabric')])],
      [controls.trouserColor, new Set([...findMaterials(trousers, 'Main fabric'), ...findMaterials(relaxed, 'Main fabric')])],
      [controls.shoeColor, new Set([...findMaterials(shoes, 'Shoe upper'), ...findMaterials(tall, 'Shoe upper')])],
    ];
    if (slots.some(([, materials]) => materials.size === 0)) throw new Error('Missing wardrobe materials');

    // Keep GLTF geometry intact until a validated replacement asset is available.
    function applyLook() {
      controls.neckline.disabled = true;
      const [width, depth] = buildScales[controls.build.value];
      root.scale.set(width, 1, depth);
      longTop.visible = controls.top.value === 'long';
      shortTop.visible = controls.top.value === 'short';
      polo.visible = controls.top.value === 'polo';
      trousers.visible = controls.trouserStyle.value === 'tapered';
      relaxed.visible = !trousers.visible;
      shoes.visible = controls.shoeStyle.value === 'ankle';
      tall.visible = !shoes.visible;
      for (const [field, materials] of slots) {
        for (const material of materials) material.color.setHex(colors[field.value]);
      }
      resize();
    }
    root.visible = true;
    for (const field of Object.values(controls)) field.addEventListener('change', applyLook);
    showStage('Applying outfit');
    applyLook();
    interactiveFields.forEach(field => { field.disabled = false; });
    controls.neckline.disabled = true;
    status.textContent = contextLost ? '3D graphics interrupted. Retry the preview if it does not recover automatically.' : '3D wardrobe ready. Custom necklines temporarily unavailable.';
  } catch (error) {
    console.error('Timzy wardrobe initialization failed:', error);
    release();
    interactiveFields.forEach(field => { field.disabled = true; });
    mount.replaceChildren();
    status.textContent = unavailable + ' (' + stage + ').';
    retry.hidden = false;
  } finally {
    mount.setAttribute('aria-busy', 'false');
  }
})();
