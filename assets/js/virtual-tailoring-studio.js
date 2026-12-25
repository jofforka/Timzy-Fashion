/* Timzy virtual tailoring studio. */
import { STUDIO_COLORS as colors, renderStill } from "./studio-stills.js";
(async function () {
  const mount = document.getElementById('timzy3d');
  if (!mount) return;
  const preview = document.getElementById('senator3dPreview');
  // Retry links preserve the user's selected material and reopen the fitting room.
  if (preview && new URLSearchParams(location.search).get('studio') === '1') preview.open = true;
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
  const buildScales = { slim: [0.89, 0.91], standard: [1, 1], broad: [1.13, 1.15] };
  const storageKey = 'timzy-virtual-look';
  const saveButton = document.getElementById('studioSave');
  const viewButtons = Array.from(document.querySelectorAll('[data-studio-view]'));
  const zoomButtons = Array.from(document.querySelectorAll('[data-studio-zoom]'));
  const interactiveFields = [...Object.values(controls), ...viewButtons, ...zoomButtons, saveButton];
  const still=document.getElementById('studioStill'), stillImage=document.getElementById('studioStillImage'), renderLabel=document.getElementById('studioRenderLabel'), imageError=document.getElementById('studioImageError'),retryButton=document.getElementById('studioRetry');
  let mode='still', stillAngle=0, stillZoom=1, stillRequest=0;
  const stillFields=[controls.top,controls.topColor,...viewButtons,...zoomButtons,saveButton];
  const ref=document.getElementById('studioFabricReference');const brief=document.getElementById('styleBrief');
  function displayReference(){if(!ref||!brief)return;const img=brief.querySelector('#briefPreview img'),name=brief.querySelector('#briefPreview h3');ref.hidden=!img;if(img){ref.querySelector('img').src=img.src;ref.querySelector('span').textContent=name?.textContent||'Selected fabric';}}
  if(brief&&typeof MutationObserver==='function'){new MutationObserver(displayReference).observe(brief,{childList:true,subtree:true});displayReference();}
  interactiveFields.forEach(field=>{field.disabled=!stillFields.includes(field)});
  function selectView(angle){viewButtons.forEach(b=>b.setAttribute('aria-pressed',String(Math.abs(Number(b.dataset.studioView)-angle)<.02)))}
  function drawStill(){
    if(mode!=='still')return;
    const request=++stillRequest;imageError.hidden=true;still.classList.remove('is-ready');stillImage.hidden=false;
    const scale='scale('+stillZoom+')';still.style.transform=scale;stillImage.style.transform=scale;
    renderStill(still,stillImage,controls.top.value,stillAngle,controls.topColor.value,()=>mode==='still'&&request===stillRequest).catch(()=>{if(mode==='still'&&request===stillRequest){stillImage.hidden=true;imageError.hidden=false}});
  }
  controls.top.addEventListener('change',drawStill);controls.topColor.addEventListener('change',drawStill);
  viewButtons.forEach(b=>b.addEventListener('click',()=>{if(mode!=='still')return;const a=Number(b.dataset.studioView);stillAngle=Math.round(a*180/Math.PI);if(stillAngle===360)stillAngle=0;selectView(a);drawStill()}));
  zoomButtons.forEach(b=>b.addEventListener('click',()=>{if(mode!=='still')return;if(b.dataset.studioZoom==='reset'){stillZoom=1;stillAngle=0;selectView(0)}else stillZoom=Math.max(1,Math.min(1.8,stillZoom+Number(b.dataset.studioZoom)));drawStill()}));
  retryButton.addEventListener('click',retryStudio);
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

  selectView(0);drawStill();
  const unavailable = 'Live 3D is unavailable on this browser. Style, colour and three rendered views remain available; build, trousers and footwear require live 3D.';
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

    showStage('Loading mannequin and wardrobe');
    const [avatar,wardrobe,robe,sleeves] = await Promise.all([loadModel('timzy-male-avatar.glb?v=2'),loadModel('timzy-wardrobe.glb'),loadModel('timzy-agbada.glb'),loadModel('timzy-tailored-fit.glb')]);
    // The skinned meshes need current world matrices before measuring the posed avatar.
    avatar.updateMatrixWorld(true);
    // Relax the arms for the fit of the Senator sleeves.
    for (const [side, angle] of [['L', -0.24], ['R', 0.24]]) {
      const bone = avatar.getObjectByName('upperarm01' + side) || avatar.getObjectByName('upperarm01.'+side);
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
    scene.background = new THREE.Color(0x2a2724);
    const root = new THREE.Group();
    const model = new THREE.Group();
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -bounds.min.y, -center.z);
    model.add(avatar);
    root.add(model);
    scene.add(root);
    // Keep the unclothed base mesh out of view until an outfit is available.
    root.visible = false;
    const mannequin=new THREE.MeshStandardMaterial({color:0x987f64,roughness:.62,metalness:0});
    const skinMeshes=[];
    avatar.traverse(o=>{if(o.isSkinnedMesh){o.material=mannequin;const idx=o.geometry.index;skinMeshes.push({mesh:o,original:idx?Array.from(idx.array):Array.from({length:o.geometry.attributes.position.count},(_,i)=>i)});}});
    const skinMask=style=>{for(const {mesh,original} of skinMeshes){const a=mesh.geometry.attributes.position;const keep=i=>{const x=Math.abs(a.getX(i)),y=a.getY(i);return y>=1.535 || (x>=(style==='polo'?.31:.43)&&y>=.85&&y<=(style==='polo'?1.48:1.20))};const indices=[];for(let i=0;i<original.length;i+=3){if(keep(original[i])&&keep(original[i+1])&&keep(original[i+2]))indices.push(original[i],original[i+1],original[i+2])}mesh.geometry.setIndex(indices);mesh.geometry.clearGroups();}};
    scene.add(new THREE.HemisphereLight(0xffffff,0x8c7663,1.35));
    function softLight(color,intensity,x,y,z){const light=new THREE.DirectionalLight(color,intensity);light.position.set(x,y,z);scene.add(light);return light;}
    softLight(0xffefda,2.5,-3,5,4);softLight(0xdde8ff,1.0,3,3,2);softLight(0xffdfb3,1.4,2,4,-4);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:0x393530,roughness:.88}));floor.rotation.x=-Math.PI/2;floor.position.y=-.012;scene.add(floor);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;const sh=shadowCanvas.getContext('2d');const gr=sh.createRadialGradient(64,64,6,64,64,62);gr.addColorStop(0,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');sh.fillStyle=gr;sh.fillRect(0,0,128,128);const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1.6,.9),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=-.009;scene.add(shadow);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    showStage('Initializing WebGL');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' }); }
    renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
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
    renderer.domElement.hidden=true;mount.appendChild(renderer.domElement);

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
      const robeWidth=controls.top.value==='agbada'?1.42: size.x; const halfWidth = Math.hypot(Math.max(size.x,robeWidth)*root.scale.x, size.z * root.scale.z) / 2;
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
        if(mode!=='3d')return;root.rotation.y = Number(button.dataset.studioView);selectView(root.rotation.y);
        render();
      }, { signal: listeners.signal });
    });
    zoomButtons.forEach(button => {
      button.addEventListener('click', () => {
        if(mode!=='3d')return; if (button.dataset.studioZoom === 'reset') { zoom = 1; root.rotation.y = 0; }
        else zoom = Math.max(1, Math.min(1.8, zoom + Number(button.dataset.studioZoom)));
        resize();
      }, { signal: listeners.signal });
    });

    const canvas = renderer.domElement;
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();contextLost=true;mode='still';canvas.hidden=true;still.hidden=false;renderLabel.textContent='Rendered style • three views';interactiveFields.forEach(f=>{f.disabled=!stillFields.includes(f)});status.textContent='Live graphics interrupted. Rendered style views remain available.';retryButton.hidden=false;drawStill();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      contextLost=false;if(!root.visible)return;mode='3d';canvas.hidden=false;still.hidden=true;stillImage.hidden=true;imageError.hidden=true;renderLabel.textContent='Interactive 3D';retryButton.hidden=true;interactiveFields.forEach(f=>{f.disabled=false});controls.neckline.disabled=true;applyLook();status.textContent='3D wardrobe ready.';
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

    showStage('Applying tailored wardrobe');
    model.add(wardrobe,robe,sleeves);const tailoredTrousers=sleeves.getObjectByName('TailoredTrousers');if(!tailoredTrousers)throw new Error('Tailored trouser asset missing');const fittedSleeves=sleeves.children.filter(o=>o!==tailoredTrousers);
    for(const name of ['LongTunic','ShortTunic'])wardrobe.getObjectByName(name)?.traverse(o=>{if(o.isMesh&&/long[ _-]*sleeve/i.test(o.name))o.visible=false;});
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
      [controls.topColor, new Set([...findMaterials(longTop, 'Main fabric'), ...findMaterials(shortTop, 'Main fabric'), ...findMaterials(polo, 'Main fabric'), ...Array.from(findMaterials(sleeves,'Main fabric')).filter(m=>!m.name.includes('trousers')), ...Array.from(findMaterials(robe,'Main fabric')).filter(m=>!m.name.includes('trousers'))])],
      [controls.trouserColor, new Set([...findMaterials(trousers, 'Main fabric'), ...findMaterials(relaxed, 'Main fabric'), ...findMaterials(robe,'Main fabric trousers'), ...findMaterials(tailoredTrousers,'Main fabric trousers')])],
      [controls.shoeColor, new Set([...findMaterials(shoes, 'Shoe upper'), ...findMaterials(tall, 'Shoe upper')])],
    ];
    if (slots.some(([, materials]) => materials.size === 0)) throw new Error('Missing wardrobe materials');

    // Micro-weave normal map for the untextured tailored garments only.
    const weave=document.createElement('canvas');weave.width=weave.height=128;const wc=weave.getContext('2d');const pixels=wc.createImageData(128,128);for(let y=0;y<128;y++)for(let x=0;x<128;x++){const i=(y*128+x)*4;pixels.data[i]=127+Math.round(8*Math.sin(x*Math.PI/2));pixels.data[i+1]=127+Math.round(8*Math.sin(y*Math.PI/2));pixels.data[i+2]=255;pixels.data[i+3]=255}wc.putImageData(pixels,0,0);const weaveTex=new THREE.CanvasTexture(weave);weaveTex.wrapS=weaveTex.wrapT=THREE.RepeatWrapping;weaveTex.repeat.set(16,16);for(const group of [wardrobe,sleeves])group.traverse(o=>{if(!o.isMesh)return;for(const m of [o.material].flat()){if(m.name.startsWith('Main fabric')){m.roughness=.82;m.metalness=0;if(o.geometry.attributes.uv&&!m.normalMap){m.normalMap=weaveTex;m.normalScale.set(.32,.32)}m.needsUpdate=true}}});
    // The licensed patterned robe is a distinct garment mesh, not a scaled tunic.
    function applyLook() {
      controls.neckline.disabled = true;
      const [width, depth] = buildScales[controls.build.value];
      root.scale.set(width, 1, depth);skinMask(controls.top.value);
      robe.visible=controls.top.value==='agbada';fittedSleeves.forEach(o=>{o.visible=['long','short'].includes(controls.top.value)});
      longTop.visible = controls.top.value === 'long';
      shortTop.visible = controls.top.value === 'short';
      polo.visible = controls.top.value === 'polo';
      trousers.visible=false;tailoredTrousers.visible=!robe.visible&&controls.trouserStyle.value==='tapered';
      relaxed.visible=!robe.visible&&!tailoredTrousers.visible;
      controls.trouserStyle.disabled=robe.visible;
      shoes.visible = controls.shoeStyle.value === 'ankle';
      tall.visible = !shoes.visible;
      for (const [field, materials] of slots) {
        for (const material of materials) material.color.setHex(colors[field.value]);
      }
      resize();
    }
    mode='3d';still.hidden=true;stillImage.hidden=true;imageError.hidden=true;renderer.domElement.hidden=false;renderLabel.textContent='Interactive 3D';retryButton.hidden=true;root.visible = true;
    for (const field of Object.values(controls)) field.addEventListener('change', applyLook);
    showStage('Applying outfit');
    interactiveFields.forEach(field => { field.disabled = false; });
    applyLook();
    controls.neckline.disabled = true;
    status.textContent = '3D wardrobe ready. Drag to rotate and explore the selected design.';
  } catch (error) {
    console.error('Timzy wardrobe initialization failed:', error);
    release();
    mode='still';mount.querySelectorAll('canvas:not(#studioStill)').forEach(c=>c.remove());still.hidden=false;stillImage.hidden=false;renderLabel.textContent='Rendered style • three views';
    interactiveFields.forEach(field => { field.disabled = !stillFields.includes(field); });
    status.textContent = unavailable;retryButton.hidden=false;drawStill();
  } finally {
    mount.setAttribute('aria-busy', 'false');
  }
})();
