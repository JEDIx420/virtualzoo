// In ocean.js each tank has an inward-facing skybox. Build an independent
// opaque skin outside those faces, leaving only the indoor glazing open.
// Continuous roof, fascia and plinth across all adjoining 72 m tanks.
export function aquariumShell(add, site, stops) {
  const width = 72,
    depth = 70,
    edge = width / 2
  const panel = (x, y, z, w, h, d, tint) => add('cladding', x, y, z, w, h, d, 0, tint)
  const rib = 0x9ca7aa
  const cap = 0x686d76
  // The water surface is at 12 m, the visitor gallery ceiling at 7.75 m.
  panel(0, 12.28, -35, width, 0.48, depth + 0.76)
  panel(0, 9.98, -0.03, width, 4.92, 0.4)
  panel(0, 8, 3.28, width, 0.57, 6.93)
  panel(0, 3.68, 6.58, width, 8.12, 0.25)
  panel(0, -1.35, -70.18, width, 27.52, 0.4)
  panel(0, 12.57, -70.23, width, 0.21, 0.79, cap)
  panel(0, 0.53, -70.44, width, 1.41, 0.27, cap)
  panel(0, 12.57, 0.12, width, 0.21, 0.83, cap)
  panel(0, 8.12, 6.77, width, 0.36, 0.56, cap)
  for (let x = -edge + 0.75; x < edge; x += 1.5) {
    panel(x, 6.92, -70.42, 0.094, 11.61, 0.21, rib)
    panel(x, 10.36, 0.22, 0.09, 4.2, 0.15, rib)
    panel(x, 3.75, 6.74, 0.094, 8.04, 0.19, rib)
  }

  for (const side of [-1, 1]) {
    if (stops.some((s) => s.h.ocean && s.z === site.z && s.x === site.x + side * width)) continue
    // Close only exposed ends. Folding the shell around each door creates
    // a short dark vestibule in front of the illuminated viewing windows.
    const end = (x, y, z, w, h, d, tint) => panel((edge + x) * side, y, z, w, h, d, tint)
    end(0.24, -1.35, -34.94, 0.42, 27.52, depth + 0.86)
    end(0.11, -1.35, -70.36, 0.79, 27.52, 0.34, cap)
    end(0.22, 12.57, -34.94, 0.81, 0.21, depth + 1.24, cap)
    end(0.36, 0.53, -35, 0.38, 1.41, depth + 1.22, cap)
    for (let z = -69.5; z < 0.1; z += 1.5) end(0.4, 6.92, z, 0.19, 11.61, 0.094, rib)
    end(0.11, 6.39, 3.39, 0.53, 3.81, 6.94)
    end(0.05, 2.24, 6.37, 0.63, 4.7, 0.86)
    end(0.05, 2.24, 0.39, 0.63, 4.7, 0.85)
    end(-3.64, 3.95, 0.33, 7.42, 7.91, 0.36)
    end(-3.74, 4.54, 3.26, 7.64, 0.22, 6.26)
    end(-3.68, 2.22, 5.98, 7.54, 4.46, 0.25)
    for (const z of [0.74, 5.94]) {
      add('marine', side * (edge - 3.71), 0.51, z < 1 ? 0.84 : 5.82, 7.49, 0.04, 0.05, 0, 0x66c2d4)
      end(0.42, 2.19, z, 0.47, 4.63, 0.27, cap)
    }
    end(0.48, 4.52, 3.34, 0.6, 0.31, 5.54, cap)
    add('marine', side * (edge + 0.72), 4.37, 3.34, 0.04, 0.053, 5.47, 0, 0x74e5ff)
    // Angled fins admit blue light along the edge of the first pane.
    for (let j = 0; j < 9; j++) {
      add('cladding', side * (edge - 7.58 - j * 0.32), 3.95, 0.43, 0.072, 7.26, 0.61, side * 0.72)
    }
  }
}
