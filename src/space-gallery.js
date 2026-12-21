// Faithful Three.js + GSAP Space View & Index View WebGL engine:
// - 3D inward-facing curved cylindrical shell of 36 real cinema stills (12 worlds x 3 stills)
// - Intro tunnel fly-in (camera.position.z: 6800 -> 0, uOpacity: 0 -> 1)
// - Smooth power4.out camera sway + quadratic vertex Z-bend + vertical velocity tilt
// - Quarter-res BlendShader MotionBlurPass afterimage echoes during movement
// - Exact hover interaction: dim non-hovered worlds to 0.18, rotate hovered world's
//   stills +-22.5 deg on Y, reveal centered mono title + ribboned trailing letter cursor
// - Index View floating WebGL plane with vertical-collapse uWarpProgress fragment shader

import * as THREE from 'three'
import gsap from 'gsap'

const GRAB_VERTEX_SHADER = /* glsl */ `
  uniform float uCurveAmountX;
  uniform float uCurveAmountY;
  uniform float uTiltAngle;
  uniform float uSizeFactorX;
  uniform float uSizeFactorY;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float pctX = (uv.x - 0.5) * 2.0;
    float pctY = (uv.y - 0.5) * 2.0;
    pos.z += uCurveAmountX * pow(pctX, 2.0) * 0.003 * uSizeFactorX;
    pos.z += uCurveAmountY * pow(pctY, 2.0) * 0.003 * uSizeFactorY;
    pos.z += pos.y * tan(uTiltAngle);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`

const GRAB_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTexture;
  uniform float uOpacity;
  uniform float uWarpProgress;
  varying vec2 vUv;

  void main() {
    vec2 centeredUV = vUv - 0.5;
    float x = smoothstep(0.0, 1.0, (uWarpProgress * 2.0 + abs(centeredUV.y) * 2.0 - 1.0));
    vec2 warpedUV = mix(vUv, centeredUV * (1.0 - x) + 0.5, x);
    vec4 texColor = texture2D(uTexture, warpedUV);
    float alpha = texColor.a * uOpacity * mix(1.0, 0.0, x);
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(texColor.rgb, alpha);
  }
`

const BLEND_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const BLEND_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tCurrent;
  uniform sampler2D tPrevious;
  uniform float uMixRatio;
  varying vec2 vUv;

  void main() {
    vec4 curr = texture2D(tCurrent, vUv);
    vec4 prev = texture2D(tPrevious, vUv);
    gl_FragColor = mix(curr, prev, uMixRatio);
  }
`

const COPY_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D tInput;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(tInput, vUv);
  }
`

function seededRandom(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function createSpaceGallery({
  canvas,
  worlds,
  reducedMotion = false,
  onHoverWorld,
  onSelectWorld,
  onIntroComplete,
}) {
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }

  renderer.setClearColor(0x000000, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const dpr = Math.min(window.devicePixelRatio || 1, 2)

  let width = canvas.clientWidth || window.innerWidth
  let height = canvas.clientHeight || window.innerHeight
  renderer.setPixelRatio(dpr)
  renderer.setSize(width, height, false)

  const isMobile = width < 768
  // Space View scene & camera (wider FOV on narrow portrait viewports so stills frame nicely)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(isMobile ? 64 : 46, width / height, 10, 22000)
  camera.position.set(0, 0, reducedMotion ? 0 : isMobile ? 4200 : 6600)

  // Index View floating WebGL scene & orthographic camera (1px = 1 world unit)
  const indexScene = new THREE.Scene()
  const indexCamera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    -2000,
    2000,
  )
  indexCamera.position.z = 1000

  // Quarter-res MotionBlurPass render targets
  const makeRT = (w, h) =>
    new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    })

  let rtCurrent = makeRT(Math.round(width * dpr), Math.round(height * dpr))
  let rtPrevA = makeRT(Math.round(width * 0.28), Math.round(height * 0.28))
  let rtPrevB = makeRT(Math.round(width * 0.28), Math.round(height * 0.28))

  const quadGeo = new THREE.PlaneGeometry(2, 2)
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  const blendMat = new THREE.ShaderMaterial({
    uniforms: {
      tCurrent: { value: rtCurrent.texture },
      tPrevious: { value: rtPrevA.texture },
      uMixRatio: { value: 0 },
    },
    vertexShader: BLEND_VERTEX_SHADER,
    fragmentShader: BLEND_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  })
  const blendScene = new THREE.Scene()
  blendScene.add(new THREE.Mesh(quadGeo, blendMat))

  const copyMat = new THREE.ShaderMaterial({
    uniforms: { tInput: { value: rtPrevB.texture } },
    vertexShader: BLEND_VERTEX_SHADER,
    fragmentShader: COPY_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  })
  const copyScene = new THREE.Scene()
  copyScene.add(new THREE.Mesh(quadGeo, copyMat))

  // Load textures once (shared between Space View and Index View)
  const loader = new THREE.TextureLoader()
  const worldTextures = new Map()
  const spaceMeshes = []
  const indexMeshes = new Map()
  const indexGroup = new THREE.Group()
  indexScene.add(indexGroup)

  const segs = isMobile ? 10 : 20
  const minRadius = isMobile ? 1950 : 2450
  const maxRadius = isMobile ? 3600 : 5100
  const populatedAngleDeg = isMobile ? 210 : 245
  const populatedRad = THREE.MathUtils.degToRad(populatedAngleDeg)
  const rand = seededRandom(20261222)

  // Flatten 36 frames interleaved by world so every slice of the cylinder has vivid variety
  const items = []
  for (let pass = 0; pass < 3; pass++) {
    for (let wIdx = 0; wIdx < worlds.length; wIdx++) {
      const world = worlds[wIdx]
      const frame = world.frames[pass]
      items.push({ world, frame, pass, wIdx })
    }
  }

  // Deterministic stratified cylindrical placement avoiding collisions (<= 30% overlap)
  const placed = []
  const total = items.length

  items.forEach((item, i) => {
    const tex = loader.load(item.frame.tex)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    if (item.pass === 0) worldTextures.set(item.world.code, { tex, ar: item.frame.ar })

    const baseWidth = isMobile ? 540 : 680
    const zFactor = ((i * 0.6180339887) % 1 + rand() * 0.25) % 1
    const radius = THREE.MathUtils.lerp(minRadius, maxRadius, zFactor)
    const scaleFactor = 1 + zFactor * 1.15
    const planeW = baseWidth * scaleFactor * (0.86 + rand() * 0.26)
    const planeH = planeW / item.frame.ar

    // Spread angles across [-populatedRad/2, +populatedRad/2] around -Z (facing camera)
    // Guarantee the first 12 grabs occupy prime forward viewport angles!
    let bestPos = null
    for (let attempt = 0; attempt < 28; attempt++) {
      const lane = (i + (attempt ? rand() * 1.4 - 0.7 : 0)) / total
      const angle = (lane - 0.5) * populatedRad + (rand() - 0.5) * 0.14
      const maxY = radius * (isMobile ? 0.42 : 0.34)
      // 3 vertical bands alternating to avoid center crowding around "+ INDEX VIEW"
      const band = (i % 3) - 1
      let y = band * (maxY * 0.68) + (rand() - 0.5) * (maxY * 0.56)
      if (Math.abs(angle) < 0.22 && Math.abs(y) < 230) {
        y = (y >= 0 ? 1 : -1) * (270 + rand() * 260)
      }

      const x = Math.sin(angle) * radius
      const z = -Math.cos(angle) * radius

      let tooClose = false
      for (const p of placed) {
        const dx = x - p.x
        const dy = y - p.y
        const dz = z - p.z
        const dist = Math.hypot(dx, dy, dz)
        const minClear = (planeW + p.w) * 0.36
        if (dist < minClear) {
          tooClose = true
          break
        }
      }
      bestPos = { x, y, z, w: planeW, h: planeH, angle }
      if (!tooClose) break
    }
    placed.push(bestPos)

    const geo = new THREE.PlaneGeometry(planeW, planeH, segs, segs)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: tex },
        uOpacity: { value: reducedMotion ? 1.0 : 0.0 },
        uWarpProgress: { value: 0.0 },
        uCurveAmountX: { value: 0.0 },
        uCurveAmountY: { value: 0.0 },
        uTiltAngle: { value: 0.0 },
        uSizeFactorX: { value: planeW },
        uSizeFactorY: { value: planeH },
      },
      vertexShader: GRAB_VERTEX_SHADER,
      fragmentShader: GRAB_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    })

    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(bestPos.x, bestPos.y, bestPos.z)
    mesh.lookAt(0, bestPos.y, 0)

    const origQuat = mesh.quaternion.clone()
    mesh.userData = {
      world: item.world,
      worldCode: item.world.code,
      origQuat,
      baseOpacity: 1.0,
      angle: bestPos.angle,
    }

    if (!reducedMotion) {
      // Slight initial angular twist that settles cleanly at end of intro fly-in
      const initRot = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (rand() - 0.5) * 0.65,
      )
      mesh.quaternion.multiply(initRot)
    }

    scene.add(mesh)
    spaceMeshes.push(mesh)
  })

  // Build Index View floating WebGL planes (1 per world, trailing mouse with uWarpProgress!)
  worlds.forEach((world) => {
    const entry = worldTextures.get(world.code)
    const ar = entry?.ar || 2.15
    const idxW = Math.min(width * 0.44, 580)
    const idxH = idxW / ar
    const geo = new THREE.PlaneGeometry(idxW, idxH, 20, 20)
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: entry.tex },
        uOpacity: { value: 0.56 },
        uWarpProgress: { value: 1.0 },
        uCurveAmountX: { value: 0.0 },
        uCurveAmountY: { value: 0.0 },
        uTiltAngle: { value: 0.0 },
        uSizeFactorX: { value: idxW },
        uSizeFactorY: { value: idxH },
      },
      vertexShader: GRAB_VERTEX_SHADER,
      fragmentShader: GRAB_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    })
    const m = new THREE.Mesh(geo, mat)
    m.visible = false
    indexGroup.add(m)
    indexMeshes.set(world.code, m)
  })

  // State
  let mode = 'space' // 'space' | 'index'
  let running = true
  let isVisible = true
  let introActive = !reducedMotion
  let hoveredCode = null
  let activeIndexCode = null
  let rafId = 0
  let scrollExit = 0
  let pointerOffsetY = 0

  let pointerNdc = new THREE.Vector2(99, 99)
  let lastMouseX = width / 2
  let lastMouseY = height / 2
  let pointerSpeed = 0
  let lastRaycastAt = 0
  let hoverDebounceTimer = null
  let dragTouchActive = false
  let touchStartX = 0
  let touchStartY = 0
  let touchYaw = 0
  let touchLift = 0

  const raycaster = new THREE.Raycaster()

  // Intro Fly-in Animation (matches michaelgatt.com: z 6600 -> 0 over 3.2s power1.inOut)
  function playIntro() {
    if (reducedMotion) {
      introActive = false
      onIntroComplete?.()
      return
    }
    const tl = gsap.timeline({
      onComplete: () => {
        introActive = false
        onIntroComplete?.()
      },
    })
    tl.to(
      camera.position,
      { z: 0, duration: 3.1, ease: 'power1.inOut' },
      0,
    )
    spaceMeshes.forEach((m) => {
      tl.to(
        m.material.uniforms.uOpacity,
        { value: 1.0, duration: 2.5, ease: 'power1.inOut' },
        0.15,
      )
      const qStart = m.quaternion.clone()
      const qTarget = m.userData.origQuat
      const proxy = { t: 0 }
      tl.to(
        proxy,
        {
          t: 1,
          duration: 1.0,
          ease: 'power1.inOut',
          onUpdate: () => {
            m.quaternion.slerpQuaternions(qStart, qTarget, proxy.t)
          },
        },
        2.1,
      )
    })
  }

  // Exact hover transition for a film world (dim others to 0.18, rotate hovered +-22.5 deg)
  function applySpaceHover(code) {
    if (hoveredCode === code) return
    hoveredCode = code
    canvas.classList.toggle('is-hovering-grab', Boolean(code))

    const worldObj = code ? worlds.find((w) => w.code === code) : null
    onHoverWorld?.(worldObj)

    spaceMeshes.forEach((m) => {
      const isMatch = code && m.userData.worldCode === code
      const targetOpacity = !code ? 1.0 : isMatch ? 1.0 : 0.18

      gsap.to(m.material.uniforms.uOpacity, {
        value: targetOpacity,
        duration: 0.75,
        ease: code ? 'power4.out' : 'power1.inOut',
        overwrite: 'auto',
      })

      const targetQuat = m.userData.origQuat.clone()
      if (isMatch && !reducedMotion) {
        // Rotate around Y by +-PI/8 (+-22.5 deg) oriented gracefully toward screen center
        const sign = m.userData.angle >= 0 ? -1 : 1
        const rot = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          sign * (Math.PI / 8),
        )
        targetQuat.multiply(rot)
        gsap.to(m.material.uniforms.uTiltAngle, {
          value: 0,
          duration: 0.6,
          ease: 'power4.out',
          overwrite: 'auto',
        })
      }

      const qFrom = m.quaternion.clone()
      const qProxy = { t: 0 }
      gsap.killTweensOf(m.userData, 'qTween')
      m.userData.qTween = gsap.to(qProxy, {
        t: 1,
        duration: 0.75,
        ease: 'power4.out',
        onUpdate: () => {
          m.quaternion.slerpQuaternions(qFrom, targetQuat, qProxy.t)
        },
      })
    })
  }

  function handlePointerMove(e) {
    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return

    const normX = (x / rect.width) * 2 - 1
    const normY = (y / rect.height) * 2 - 1
    pointerNdc.set(normX, -normY)

    const dx = x - lastMouseX
    const dy = y - lastMouseY
    lastMouseX = x
    lastMouseY = y
    pointerSpeed = Math.min(1, pointerSpeed + Math.hypot(dx, dy) * 0.016)

    if (mode === 'space' && !introActive) {
      if (!reducedMotion) {
        // Exact michaelgatt.com camera sway: power4.out over 2.0s
        const yawRange = isMobile ? 1.8 : 1.12
        const yRange = isMobile ? 360 : 440
        gsap.to(camera.rotation, {
          y: -normX * yawRange,
          duration: 2.0,
          ease: 'power4.out',
          overwrite: 'auto',
        })
        gsap.to(camera.position, {
          y: -normY * yRange + scrollExit * 260,
          duration: 2.0,
          ease: 'power4.out',
          overwrite: 'auto',
        })
        pointerOffsetY = -normY * yRange

        // Velocity-driven vertex curve bend & tilt
        const curveTarget = THREE.MathUtils.clamp(dx * 0.014, -0.32, 0.32)
        const tiltTarget = THREE.MathUtils.clamp(dy * 0.0085, -0.38, 0.38)
        spaceMeshes.forEach((m) => {
          gsap.to(m.material.uniforms.uCurveAmountX, {
            value: curveTarget,
            duration: 0.75,
            ease: 'power4.out',
            overwrite: 'auto',
            onComplete: () => {
              gsap.to(m.material.uniforms.uCurveAmountX, {
                value: 0,
                duration: 0.85,
                ease: 'power4.out',
                overwrite: 'auto',
              })
            },
          })
          if (!hoveredCode || m.userData.worldCode !== hoveredCode) {
            gsap.to(m.material.uniforms.uTiltAngle, {
              value: tiltTarget,
              duration: 1.4,
              ease: 'power4.out',
              overwrite: 'auto',
              onComplete: () => {
                gsap.to(m.material.uniforms.uTiltAngle, {
                  value: 0,
                  duration: 1.5,
                  ease: 'power4.out',
                  overwrite: 'auto',
                })
              },
            })
          }
        })
      }

      // Throttled raycast (matches 80-100ms throttle + smooth debounce)
      const now = performance.now()
      if (now - lastRaycastAt > 65) {
        lastRaycastAt = now
        raycaster.setFromCamera(pointerNdc, camera)
        const hits = raycaster.intersectObjects(spaceMeshes, false)
        const hitCode = hits.length > 0 ? hits[0].object.userData.worldCode : null
        clearTimeout(hoverDebounceTimer)
        hoverDebounceTimer = setTimeout(() => {
          if (mode === 'space') applySpaceHover(hitCode)
        }, 45)
      }
    } else if (mode === 'index') {
      // IndexViewGallery floating preview trails mouse smoothly (1.6s power4.out)
      const tx = x - rect.width / 2
      const ty = -(y - rect.height / 2)
      gsap.to(indexGroup.position, {
        x: tx * 0.65,
        y: ty * 0.65,
        duration: reducedMotion ? 0.1 : 1.6,
        ease: 'power4.out',
        overwrite: 'auto',
      })
      if (!reducedMotion) {
        const curve = THREE.MathUtils.clamp(dx * 0.015, -0.3, 0.3)
        const tilt = THREE.MathUtils.clamp(dy * 0.008, -0.35, 0.35)
        indexMeshes.forEach((m) => {
          gsap.to(m.material.uniforms.uCurveAmountX, {
            value: curve,
            duration: 0.7,
            ease: 'power4.out',
            overwrite: 'auto',
            onComplete: () => {
              gsap.to(m.material.uniforms.uCurveAmountX, {
                value: 0,
                duration: 0.9,
                ease: 'power4.out',
                overwrite: 'auto',
              })
            },
          })
          gsap.to(m.material.uniforms.uTiltAngle, {
            value: tilt,
            duration: 1.2,
            ease: 'power4.out',
            overwrite: 'auto',
            onComplete: () => {
              gsap.to(m.material.uniforms.uTiltAngle, {
                value: 0,
                duration: 1.2,
                ease: 'power4.out',
                overwrite: 'auto',
              })
            },
          })
        })
      }
    }
  }

  function handlePointerLeave() {
    clearTimeout(hoverDebounceTimer)
    if (mode === 'space') applySpaceHover(null)
  }

  function handleClick(e) {
    if (mode !== 'space' || introActive) return
    const rect = canvas.getBoundingClientRect()
    pointerNdc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    )
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(spaceMeshes, false)
    if (!hits.length) return
    const world = hits[0].object.userData.world

    // Tactile michaelgatt.com click shrink pulse before opening plate inspector
    spaceMeshes.forEach((m) => {
      const match = m.userData.worldCode === world.code
      gsap.to(m.scale, {
        x: match ? 0.975 : 0.92,
        y: match ? 0.975 : 0.92,
        duration: 0.45,
        ease: 'power3.out',
        yoyo: true,
        repeat: 1,
      })
    })
    onSelectWorld?.(world)
  }

  // Touch drag to pan the 3D cylinder on mobile
  function handleTouchStart(e) {
    if (mode !== 'space' || e.touches.length !== 1) return
    dragTouchActive = true
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
  }
  function handleTouchMove(e) {
    if (!dragTouchActive || mode !== 'space' || e.touches.length !== 1) return
    const dx = e.touches[0].clientX - touchStartX
    const dy = e.touches[0].clientY - touchStartY
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchYaw = THREE.MathUtils.clamp(touchYaw + dx * 0.0045, -2.4, 2.4)
    touchLift = THREE.MathUtils.clamp(touchLift + dy * 1.4, -460, 460)
    pointerSpeed = Math.min(1, pointerSpeed + Math.hypot(dx, dy) * 0.02)
    gsap.to(camera.rotation, { y: touchYaw, duration: 1.2, ease: 'power4.out', overwrite: 'auto' })
    gsap.to(camera.position, { y: touchLift, duration: 1.2, ease: 'power4.out', overwrite: 'auto' })
  }
  function handleTouchEnd() {
    dragTouchActive = false
  }

  // Switch between Space View and Index View
  function setMode(nextMode) {
    if (mode === nextMode) return
    mode = nextMode
    clearTimeout(hoverDebounceTimer)
    if (mode === 'index') {
      applySpaceHover(null)
      spaceMeshes.forEach((m) => {
        gsap.to(m.material.uniforms.uOpacity, {
          value: 0,
          duration: 0.55,
          ease: 'power2.out',
          overwrite: 'auto',
        })
      })
    } else {
      hoverIndexWorld(null)
      spaceMeshes.forEach((m) => {
        gsap.to(m.material.uniforms.uOpacity, {
          value: 1,
          duration: 0.75,
          ease: 'power2.out',
          overwrite: 'auto',
        })
      })
    }
  }

  // Exact uWarpProgress hover reveal in Index View (1.75s enter / 0.75s exit)
  function hoverIndexWorld(code) {
    activeIndexCode = code
    indexMeshes.forEach((m, k) => {
      const isTarget = k === code
      if (isTarget) m.visible = true
      gsap.to(m.material.uniforms.uWarpProgress, {
        value: isTarget ? 0.0 : 1.0,
        duration: reducedMotion ? 0.15 : isTarget ? 1.75 : 0.75,
        ease: 'power4.out',
        overwrite: 'auto',
        onComplete: () => {
          if (!isTarget && activeIndexCode !== k) m.visible = false
        },
      })
    })
  }

  function resize() {
    width = canvas.clientWidth || window.innerWidth
    height = canvas.clientHeight || window.innerHeight
    renderer.setSize(width, height, false)
    camera.fov = width < 768 ? 64 : 46
    camera.aspect = width / height
    camera.updateProjectionMatrix()

    indexCamera.left = -width / 2
    indexCamera.right = width / 2
    indexCamera.top = height / 2
    indexCamera.bottom = -height / 2
    indexCamera.updateProjectionMatrix()

    rtCurrent.dispose()
    rtPrevA.dispose()
    rtPrevB.dispose()
    rtCurrent = makeRT(Math.round(width * dpr), Math.round(height * dpr))
    rtPrevA = makeRT(Math.round(width * 0.28), Math.round(height * 0.28))
    rtPrevB = makeRT(Math.round(width * 0.28), Math.round(height * 0.28))
    blendMat.uniforms.tCurrent.value = rtCurrent.texture
  }

  function renderFrame() {
    rafId = 0
    if (!running || !isVisible || document.hidden) return

    // Gentle decay of motion blur mixRatio so trails echo on fast pan and settle crisp at rest
    pointerSpeed *= 0.91
    const mix =
      reducedMotion || mode === 'index'
        ? 0.0
        : Math.min(0.5, pointerSpeed * 0.62 + (introActive ? 0.34 : 0.0))

    if (mode === 'space') {
      if (mix > 0.015) {
        // 1. Render current crisp 3D scene to rtCurrent
        renderer.setRenderTarget(rtCurrent)
        renderer.render(scene, camera)

        // 2. Blend rtCurrent with quarter-res rtPrevA -> rtPrevB
        blendMat.uniforms.tCurrent.value = rtCurrent.texture
        blendMat.uniforms.tPrevious.value = rtPrevA.texture
        blendMat.uniforms.uMixRatio.value = mix
        renderer.setRenderTarget(rtPrevB)
        renderer.render(blendScene, postCam)

        // 3. Draw blended output directly to screen
        renderer.setRenderTarget(null)
        renderer.render(blendScene, postCam)

        // 4. Swap previous ping-pong targets
        const tmp = rtPrevA
        rtPrevA = rtPrevB
        rtPrevB = tmp
      } else {
        renderer.setRenderTarget(null)
        renderer.render(scene, camera)
        // Keep previous target synced cleanly
        copyMat.uniforms.tInput.value = rtCurrent.texture
      }
    } else {
      renderer.setRenderTarget(null)
      renderer.render(indexScene, indexCamera)
    }

    rafId = requestAnimationFrame(renderFrame)
  }

  function start() {
    running = true
    if (!rafId && isVisible && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame)
    }
  }

  function pause() {
    running = false
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function setVisible(v) {
    isVisible = v
    if (v) start()
    else if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true })
  canvas.addEventListener('pointerleave', handlePointerLeave)
  canvas.addEventListener('click', handleClick)
  canvas.addEventListener('touchstart', handleTouchStart, { passive: true })
  canvas.addEventListener('touchmove', handleTouchMove, { passive: true })
  canvas.addEventListener('touchend', handleTouchEnd, { passive: true })
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    } else if (!document.hidden && running && isVisible && !rafId) {
      rafId = requestAnimationFrame(renderFrame)
    }
  })

  start()
  playIntro()

  // Silky scroll-linked 3D camera exit as user scrolls from hero into research chapters
  function setScrollProgress(p) {
    const clamped = THREE.MathUtils.clamp(p, 0, 1)
    scrollExit = clamped
    if (introActive || mode === 'index') return
    if (!reducedMotion) {
      camera.position.z = clamped * 1550
      camera.position.y = pointerOffsetY + clamped * 260
    }
    const fade = 1 - clamped * 0.85
    spaceMeshes.forEach((m) => {
      const base = !hoveredCode ? 1.0 : m.userData.worldCode === hoveredCode ? 1.0 : 0.18
      m.material.uniforms.uOpacity.value = base * fade
    })
  }

  return {
    setMode,
    hoverIndexWorld,
    setVisible,
    setScrollProgress,
    pause,
    start,
    getMode: () => mode,
    simulateHover: (code) => applySpaceHover(code),
  }
}
