;(() => {
  const groups = [...document.querySelectorAll('.papers-extra,.jobs-extra')]
  const returning = performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward'
  const previous = returning && history.state?.reading
  const fromKey = (e) => e.detail === 0 || e.pointerType === ''
  const expanded = new URLSearchParams(location.search).get('expand') === 'all'
  for (const [i, group] of groups.entries()) {
    const summary = group.querySelector('summary')
    const first = group.querySelector('li, article')
    const collapse = document.createElement('button')
    collapse.type = 'button'
    collapse.className = 'toggle'
    collapse.setAttribute('aria-controls', group.id)
    collapse.setAttribute('aria-expanded', 'true')
    collapse.append(summary.querySelector('.opened'))
    group.append(collapse)
    group.classList.add('enhanced')
    first.tabIndex = -1
    if (previous?.groups?.[i]?.open ?? expanded) group.open = true

    summary.addEventListener('click', (event) => {
      event.preventDefault()
      group.open = true
      first.focus({ preventScroll: true })
      requestAnimationFrame(() => {
        if (!group.open) return
        const bounds = first.getBoundingClientRect()
        const room = Math.min(bounds.height + 16, innerHeight * 0.55)
        const delta = bounds.top + room - innerHeight
        if (delta > 1) scrollBy(0, delta)
      })
    })

    collapse.addEventListener('click', () => {
      const top = collapse.getBoundingClientRect().top
      group.open = false
      summary.focus({ preventScroll: true })
      const delta = summary.getBoundingClientRect().top - top
      if (Math.abs(delta) > 1) scrollBy(0, delta)
    })
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('main a[href^="https:"]')
    if (
      !link ||
      event.defaultPrevented ||
      event.button ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.metaKey
    )
      return
    const reading = {
      groups: groups.map((g) => ({ open: g.open })),
      focus: fromKey(event) ? link.href : null,
    }
    try {
      history.replaceState({ ...history.state, reading }, '')
    } catch {}
  })
  if (previous?.focus) {
    window.addEventListener(
      'pageshow',
      (event) => {
        if (event.persisted || document.activeElement !== document.body) return
        const link = [...document.links].find((a) => a.href === previous.focus)
        if (link?.getClientRects().length) link.focus({ preventScroll: true })
      },
      { once: true }
    )
  }
})()

;(() => {
  function reveal() {
    const id = location.hash.slice(1)
    if (!id) return
    const entry = document.getElementById(id)
    if (id === 'publications') {
      entry.querySelector('.papers-extra').open = true
      return
    }
    if (!entry?.matches('.publication, article')) return
    const group = entry.closest('details')
    if (group && !group.open) {
      group.open = true
      entry.scrollIntoView({ block: 'start' })
    }
  }
  addEventListener('hashchange', reveal)
  reveal()
})()
;(() => {
  const root = document.documentElement
  const button = document.querySelector('.buddy'),
    row = button.closest('.stickers')
  const params = new URLSearchParams(location.search)
  const initial = params.get('beam')
  const state = { day: false, night: initial !== '0' }
  let level = /^[1-3]$/.test(initial) ? Number(initial) : 1

  function installDrag(row, schedule) {
    const pins = [...row.querySelectorAll('.decal')]
    const clamp = (value, min, max) => Math.min(Math.max(min, value), max)
    const rect = (el) => el.getBoundingClientRect()
    const offset = (el, key) => positions.get(el)[key]
    let drag = null,
      block = null
    const positions = new Map(pins.map((pin) => [pin, { x: 0, y: 0 }]))

    function place(el, x, y) {
      const pos = positions.get(el)
      if (pos.x === x && pos.y === y) return
      pos.x = x
      pos.y = y
      el.style.transform = x || y ? 'translate3d(' + x + 'px,' + y + 'px,0)' : ''
    }
    function flush() {
      if (!drag?.pending) return
      drag.pending = false
      place(drag.el, drag.lastX, drag.lastY)
    }
    function finish() {
      if (!drag) return
      flush()
      const { el, id, resized } = drag
      drag = null
      window.removeEventListener('scroll', followScroll)
      el.classList.remove('held', 'moving')
      if (resized) fit()
      schedule(resized)
      try {
        if (id != null && el.hasPointerCapture(id)) el.releasePointerCapture(id)
      } catch {}
    }
    function reset() {
      finish()
      for (const pin of pins) {
        pin.style.removeProperty('order')
        pin.classList.remove('front')
        place(pin, 0, 0)
      }
      schedule(true)
    }
    function start(e) {
      const touch = e.changedTouches?.[0]
      if (!touch && (e.button !== 0 || e.isPrimary === false)) return
      if (touch && e.touches.length !== 1) return
      const el = e.target.closest?.('.decal')
      if (!pins.includes(el)) return
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
        block = null
        return
      }

      if (e.type === 'mousedown') {
        e.preventDefault()
        if (drag?.el === el && drag.id != null) return
      }
      if (touch && drag?.el === el && drag.id != null) {
        drag.finger = touch.identifier
        return
      }
      finish()
      block = null
      const point = touch || e
      drag = {
        el,
        id: e.pointerId,
        finger: touch?.identifier,
        type: e.pointerType || (touch ? 'touch' : 'mouse'),
        x: offset(el, 'x'),
        y: offset(el, 'y'),
        box: rect(el),
        clientX: point.clientX,
        clientY: point.clientY,
        scrollX,
        scrollY,
        width: document.documentElement.clientWidth,
        height: innerHeight,
        active: false,
      }
      el.classList.add('held')

      if (e.pointerId != null)
        try {
          el.setPointerCapture(e.pointerId)
        } catch {}
    }
    function pointFor(e) {
      if (e.changedTouches) return [...e.changedTouches].find((t) => t.identifier === drag.finger)
      if (e.pointerId != null) return e.pointerId === drag.id ? e : null
      return drag.type === 'mouse' ? e : null
    }
    function queue(d, sx, sy) {
      const tx = d.x + Math.round(d.dx + sx - d.scrollX)
      const ty = d.y + Math.round(d.dy + sy - d.scrollY)
      if (tx === d.lastX && ty === d.lastY) return
      d.lastX = tx
      d.lastY = ty
      d.pending = true
      schedule()
    }

    function followScroll() {
      if (drag?.active) queue(drag, scrollX, scrollY)
    }
    function track(e) {
      const d = drag
      if (!d) return
      const point = pointFor(e)
      if (!point) return
      const dx = point.clientX - d.clientX,
        dy = point.clientY - d.clientY
      if (!d.active && Math.hypot(dx, dy) >= (d.type === 'touch' ? 6 : 3)) {
        d.active = true
        block = d.el
        for (const pin of pins) pin.classList.toggle('front', pin === d.el)
        d.el.classList.add('moving')
        window.addEventListener('scroll', followScroll, { passive: true })
      }
      if (d.active) {
        if (e.cancelable) e.preventDefault()
        const top = d.el.classList.contains('buddy') ? 26 : 12
        d.dx = clamp(d.box.left + dx, 12, d.width - d.box.width - 12) - d.box.left
        d.dy = clamp(d.box.top + dy, top, d.height - d.box.height - 14) - d.box.top
        queue(d, point.pageX - point.clientX, point.pageY - point.clientY)
      }
      if (e.type.endsWith('up') || e.type === 'touchend') finish()
    }
    for (const event of ['pointerdown', 'mousedown', 'touchstart']) {
      window.addEventListener(event, start, { capture: true, passive: event === 'touchstart' })
    }
    for (const event of ['pointermove', 'pointerup', 'mousemove', 'mouseup']) {
      window.addEventListener(event, track, { capture: true, passive: false })
    }
    for (const event of ['pointercancel', 'touchcancel']) {
      window.addEventListener(
        event,
        (e) => {
          if (drag && pointFor(e)) finish()
        },
        true
      )
    }
    for (const event of ['touchmove', 'touchend'])
      row.addEventListener(event, track, { capture: true, passive: false })

    window.addEventListener('blur', finish)
    for (const el of pins) {
      el.addEventListener('dragstart', (e) => e.preventDefault())
      el.addEventListener(
        'click',
        (e) => {
          if (block === el && e.detail !== 0) {
            block = null
            e.preventDefault()
            e.stopImmediatePropagation()
          }
        },
        true
      )
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          reset()
          e.preventDefault()
          return
        }
        if (drag || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        const order = pins.slice().sort((a, b) => rect(a).left - rect(b).left)
        const i = order.indexOf(el),
          j = i + (e.key === 'ArrowLeft' ? -1 : 1)
        if (!order[j]) return
        order.splice(j, 0, ...order.splice(i, 1))
        reset()
        order.forEach((pin, i) => {
          pin.style.order = i
        })
      })
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) reset()
    })

    function fit() {
      if (drag) {
        drag.resized = true
        return
      }
      const moved = pins.filter((el) => offset(el, 'x') || offset(el, 'y'))
      if (!moved.length || !innerWidth || !innerHeight) return
      const width = document.documentElement.clientWidth
      const height = Math.max(innerHeight, rect(document.body).height)
      const sy = scrollY
      const boxes = moved.map(rect)
      moved.forEach((el, i) => {
        const r = boxes[i]
        const x = clamp(r.left, 12, width - r.width - 12)
        const y = clamp(r.top + sy, el.classList.contains('buddy') ? 26 : 12, height - r.height - 14)
        place(el, offset(el, 'x') + (x - r.left), offset(el, 'y') + (y - (r.top + sy)))
      })
    }
    return { positions, flush, fit }
  }

  function cutMasks(layer, svg) {
    const { width: w, height: h } = svg.viewBox.baseVal
    const path = svg.querySelector('.paper-cut').cloneNode(false)
    path.removeAttribute('class')
    path.removeAttribute('paint-order')
    path.setAttribute('stroke', 'white')

    const rim = parseFloat(path.getAttribute('stroke-width'))
    function mask(edge) {
      path.setAttribute('fill', edge ? 'none' : 'white')
      path.setAttribute('stroke-width', edge ? rim - 1.2 : 0)
      const paper = path.outerHTML
      const uri =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ' +
        (w + 4) +
        ' ' +
        (h + 4) +
        '" stroke-linejoin="round">' +
        paper +
        '</svg>'
      return 'url("data:image/svg+xml,' + encodeURIComponent(uri) + '")'
    }
    layer.classList.add('cut')
    layer.style.left = -200 / w + '%'
    layer.style.width = 100 + 400 / w + '%'
    layer.style.aspectRatio = w + 4 + ' / ' + (h + 4)
    layer.style.setProperty('--cut', mask(false))
    layer.style.setProperty('--edge-cut', mask(true))
  }
  const receivers = [...document.querySelectorAll('.gh>span,.mail>span,.sticker-face')].map((face) => {
    const host = face.querySelector('.brand-name,.event-art+.edition') || face
    const svg = face.querySelector('.contact-paper,.report-art')
    const light = document.createElement('span')
    light.setAttribute('aria-hidden', 'true')
    light.className = 'reflection'
    if (svg) cutMasks(light, svg)
    host.append(light)
    const accent = face.querySelector('.report-clip path:last-child,.brand-mark,.event-art')
    return { face, host, light, accent }
  })
  function clearLight(item) {
    if (!item.lit) return
    item.lit = false
    item.face.classList.remove('in-beam')
    if (item.accent) {
      for (const name of ['--mark-light', '--specular', '--shine']) item.face.style.removeProperty(name)
    }
  }

  function measurePaper(item, bounds) {
    const { face, host, accent } = item
    const r = host.getBoundingClientRect()
    item.visible = r.width > 0
    if (!item.visible) return
    const pos = gestures.positions.get(face.parentElement)
    item.pos = pos
    const dx = -bounds.left - (pos?.x || 0),
      dy = -bounds.top - (pos?.y || 0)
    item.x = r.left + r.width / 2 + dx
    item.y = r.top + r.height / 2 + dy
    item.radius = Math.hypot(r.width, r.height) / 2 + 5
    const transform = getComputedStyle(face).transform
    const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform)
    const scale = Math.hypot(matrix.a, matrix.b)
    item.ia = matrix.a / (scale * scale)
    item.ib = matrix.b / (scale * scale)
    item.rotation = Math.atan2(matrix.b, matrix.a)
    item.scale = 1 / scale
    if (accent) {
      const mark = midpoint(accent)
      item.ax = mark.x + dx
      item.ay = mark.y + dy
    }
  }
  const unit = (v) => Math.max(0, Math.min(v, 1))
  function reflect(sourceX, sourceY, beam) {
    const { ux, uy, range, angle, aperture, gain, cosEdge, sinEdge } = beam
    for (const item of receivers) {
      if (!item.visible) {
        clearLight(item)
        continue
      }
      const px = sourceX - (item.pos?.x || 0),
        py = sourceY - (item.pos?.y || 0)
      const x = item.x - px,
        y = item.y - py,
        r = item.radius
      const along = x * ux + y * uy,
        across = Math.abs(x * uy - y * ux)
      if (
        along + r < 12 ||
        x * x + y * y > (range + r) * (range + r) ||
        across * cosEdge - along * sinEdge > r
      ) {
        clearLight(item)
        continue
      }
      const sx = -(x * item.ia + y * item.ib),
        sy = x * item.ib - y * item.ia
      const heading = angle - item.rotation
      if (
        item.lit &&
        sx === item.sx &&
        sy === item.sy &&
        heading === item.heading &&
        item.scale === item.lastScale &&
        range === item.range
      )
        continue
      const { face, light, accent } = item
      if (!item.lit) face.classList.add('in-beam')
      const style = light.style
      style.setProperty('--light-x', 'calc(50% + ' + sx.toFixed(2) + 'px)')
      style.setProperty('--light-y', 'calc(50% + ' + sy.toFixed(2) + 'px)')
      if (heading !== item.heading)
        style.setProperty('--light-angle', (90 + (heading * 180) / Math.PI).toFixed(3) + 'deg')
      if (item.lastScale !== item.scale) style.setProperty('--light-scale', item.scale.toFixed(4))
      if (accent) {
        const dx = item.ax - px,
          dy = item.ay - py,
          d = Math.hypot(dx, dy)
        const error = Math.abs(Math.atan2(dx * uy - dy * ux, dx * ux + dy * uy)) / aperture
        const energy = gain * unit((d - 12) / 6) * unit(1 - (d / range) ** 1.65) * unit(1.5 - error)
        const highlight = Math.min(100, Math.round(energy * 114))
        if (!item.lit || item.highlight !== highlight) {
          face.style.setProperty('--mark-light', highlight + '%')
          if (face.parentElement.classList.contains('report')) {
            face.style.setProperty('--specular', highlight / 100)
            face.style.setProperty('--shine', Math.min(100, highlight * 1.65) + '%')
          }
          item.highlight = highlight
        }
      }
      item.sx = sx
      item.sy = sy
      item.heading = heading
      item.lastScale = item.scale
      item.lit = true
      item.range = range
    }
  }
  function midpoint(el) {
    const rect = el.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }
  const clip = document.createElement('div'),
    ray = document.createElement('div')
  clip.className = 'beam-bounds'
  clip.setAttribute('aria-hidden', 'true')
  ray.className = 'beam-ray'
  clip.append(ray)

  const gestures = installDrag(row, schedule)
  const pose = gestures.positions.get(button)
  const lens = button.firstElementChild
  const materials = new Map(receivers.map((item) => [item.face, item]))
  const changing = new Set(),
    finished = new Set()
  let pending = 0,
    dirty = true,
    beam = null
  function schedule(remeasure = false) {
    if (remeasure === true) dirty = true
    if (!pending) pending = requestAnimationFrame(draw)
  }
  function readLens(light, bounds) {
    const wick = midpoint(light.wick),
      grip = midpoint(light.grip)
    const a = Math.atan2(wick.y - grip.y, wick.x - grip.x)
    light.angle = a
    light.ux = Math.cos(a)
    light.uy = Math.sin(a)
    light.x = wick.x - bounds.left - pose.x - 16 * light.ux
    light.y = wick.y - bounds.top - pose.y - 16 * light.uy
  }
  function measureScene() {
    if (!clip.parentNode) document.body.prepend(clip)
    const wick = button.querySelector('.duck-lamp .wick')
    const grip = button.querySelector('.torch-grip')
    const bounds = clip.getBoundingClientRect()
    const css = getComputedStyle(root)
    const range = parseFloat(css.getPropertyValue('--beam-range'))
    const aperture = (parseFloat(css.getPropertyValue('--beam-angle')) * Math.PI) / 180
    const gain = parseFloat(css.getPropertyValue('--beam-opacity'))
    const light = {
      wick,
      grip,
      range,
      aperture,
      gain,
      sinEdge: Math.sin(aperture * 1.5),
      cosEdge: Math.cos(aperture * 1.5),
    }
    readLens(light, bounds)
    for (const item of receivers) measurePaper(item, bounds)
    return light
  }
  function refreshFace(face, bounds) {
    if (face === lens) readLens(beam, bounds)
    else measurePaper(materials.get(face), bounds)
  }
  function draw() {
    if (pending) cancelAnimationFrame(pending)
    pending = 0
    gestures.flush()
    if (root.dataset.mode !== 'night' || !state.night) {
      if (beam) receivers.forEach(clearLight)
      beam = null
      dirty = true
      finished.clear()
      return
    }
    if (dirty) {
      beam = measureScene()
      dirty = false
    } else if (changing.size || finished.size) {
      const bounds = clip.getBoundingClientRect()
      for (const node of changing) refreshFace(node, bounds)
      for (const node of finished) refreshFace(node, bounds)
    }
    finished.clear()
    const x = beam.x + pose.x,
      y = beam.y + pose.y
    {
      if (x !== beam.lastX || y !== beam.lastY || beam.angle !== beam.lastAngle) {
        ray.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + beam.angle + 'rad)'
        beam.lastX = x
        beam.lastY = y
        beam.lastAngle = beam.angle
      }
      reflect(x, y, beam)
    }
    if (changing.size) schedule()
  }
  function locate() {
    dirty = true
    draw()
  }
  function lift(e) {
    if (e.propertyName !== 'transform' || (e.target !== lens && !materials.has(e.target))) return
    if (e.type === 'transitionrun') changing.add(e.target)
    else {
      changing.delete(e.target)
      finished.add(e.target)
    }
    if (root.dataset.mode === 'night' && state.night) schedule()
  }
  for (const event of ['transitionrun', 'transitioncancel', 'transitionend'])
    document.addEventListener(event, lift)

  document.addEventListener(
    'toggle',
    (e) => {
      if (e.target.tagName === 'DETAILS') schedule(true)
    },
    true
  )

  const render = () => {
    const night = root.dataset.mode === 'night',
      pressed = state[root.dataset.mode]

    button.classList.toggle('on', !night && pressed)
    root.classList.toggle('raining', !night && pressed)
    button.setAttribute('aria-pressed', String(pressed))
    if (night) {
      const label = pressed ? ['', 'Near', 'Medium', 'Far'][level] : 'Off'
      const next = pressed ? ['', 'Medium', 'Far', 'Off'][level] : 'Near'
      root.dataset.beam = pressed ? String(level) : '0'
      root.style.setProperty('--torch-tilt', ['', '-26deg', '-19deg', '-12deg'][level])
      button.setAttribute('aria-label', 'Flashlight · ' + label)
      button.title = 'Flashlight · ' + label + ' / Next · ' + next + ' (Shift-click toggles power)'
    } else {
      delete root.dataset.beam
      root.style.removeProperty('--torch-tilt')
      button.setAttribute('aria-label', 'A little rain')
      button.removeAttribute('title')
    }
    if (night) {
      const power = pressed ? 'on' : 'off'
      if (root.dataset.lamp !== power) root.dataset.lamp = power
      locate()
    } else {
      delete root.dataset.lamp
      locate()
    }
  }
  button.addEventListener('click', (e) => {
    const mode = root.dataset.mode
    if (mode === 'night' && !e.shiftKey) {
      if (!state.night) {
        level = 1
        state.night = true
      } else if (level === 3) state.night = false
      else ++level
    } else state[mode] = !state[mode]
    render()
  })
  new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['data-mode'] })

  const resize = () => {
    gestures.fit()
    locate()
  }
  const measure = new ResizeObserver(resize)
  for (const area of [document.body, document.querySelector('header'), row]) measure.observe(area)
  window.addEventListener('resize', resize)
  window.addEventListener('pageshow', locate)
  document.fonts.ready.then(locate)
  render()
})()
