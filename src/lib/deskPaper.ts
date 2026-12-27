import * as THREE from 'three'
import { mulberry32 } from './space'

/** Pixels across an A4 sheet lying upright. */
const W = 840
const H = 1188

const HAND = '"Bradley Hand", "Segoe Print", "Comic Sans MS", cursive'
const PENCIL = '#4a5054'
const INK = '#2b4c8c'

export type PaperKind = 'survey' | 'notes' | 'prototype' | 'hunt' | 'tip'

/** Things to look for on the map. The first is ticked off already. */
export const HUNT_LINES = ['the purple roof', 'the running track', 'two roundabouts', 'the biggest lake', 'three red roofs', 'the chapel'] as const
/** What the small yellow note says, line by line. */
export const TIP_LINES = ['Press a', 'building', 'to visit it!'] as const

type Ctx = CanvasRenderingContext2D

function line(ctx: Ctx, points: [number, number][], random: () => number, wobble = 2) {
  ctx.beginPath()
  points.forEach(([x, y], i) => {
    const px = x + (random() - 0.5) * wobble
    const py = y + (random() - 0.5) * wobble
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.stroke()
}

/** A box drawn by hand: sides that bow a little and overshoot the corners. */
function box(ctx: Ctx, x: number, y: number, w: number, h: number, random: () => number) {
  const o = 4
  line(ctx, [[x - o, y], [x + w / 2, y], [x + w + o, y]], random)
  line(ctx, [[x + w, y - o], [x + w, y + h / 2], [x + w, y + h + o]], random)
  line(ctx, [[x + w + o, y + h], [x + w / 2, y + h], [x - o, y + h]], random)
  line(ctx, [[x, y + h + o], [x, y + h / 2], [x, y - o]], random)
}

function text(ctx: Ctx, words: string, x: number, y: number, size: number) {
  ctx.font = `${size}px ${HAND}`
  ctx.fillText(words, x, y)
}

/** Ruled study notes. */
function notes(ctx: Ctx, random: () => number) {
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#b9cfe0'
  for (let y = 150; y < H - 40; y += 40) line(ctx, [[0, y], [W, y]], random, 0)
  ctx.strokeStyle = '#e3a49c'
  line(ctx, [[96, 0], [96, H]], random, 0)
  ctx.fillStyle = INK
  text(ctx, 'Campus fieldwork', 120, 104, 58)
  const lines = [
    'Walk the loop road, note each gate',
    'Lakes: great lake, chapel, west pond',
    'Roofs: red PT BB TR, purple library',
    'Ask about the tunnel to Law',
    '',
    'Paces: 100 steps = 74 m',
    'Library to chapel  250 steps',
    'Chapel to arena  215 steps',
    '',
    'To do',
    'Check sport field size again',
    'Redraw the river bend',
  ]
  lines.forEach((words, i) => text(ctx, words, 122, 224 + i * 80, 40))
  ctx.strokeStyle = '#d6573f'
  ctx.lineWidth = 5
  line(ctx, [[120, 962], [230, 970], [330, 958]], random, 6)
}

/** Squared paper with a pencil sketch of the campus. */
function survey(ctx: Ctx, random: () => number) {
  ctx.lineWidth = 1
  ctx.strokeStyle = '#cfdfd8'
  for (let x = 0; x <= W; x += 28) line(ctx, [[x, 0], [x, H]], random, 0)
  for (let y = 0; y <= H; y += 28) line(ctx, [[0, y], [W, y]], random, 0)
  ctx.fillStyle = ctx.strokeStyle = PENCIL
  text(ctx, 'Site survey, sheet 2', 70, 104, 52)
  ctx.lineWidth = 4
  // Loop road, lake and a few buildings.
  line(ctx, [[150, 260], [330, 220], [560, 236], [650, 330], [640, 560], [520, 700], [330, 760], [190, 690], [140, 500], [150, 260]], random, 6)
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(420, 420, 120, 84, 0.4, 0, Math.PI * 2)
  ctx.stroke()
  for (let i = 0; i < 6; i++) line(ctx, [[340 + i * 26, 396 + i * 5], [362 + i * 26, 392 + i * 5]], random, 5)
  text(ctx, 'lake', 384, 436, 34)
  const plots: [number, number, number, number, string][] = [
    [200, 300, 92, 56, 'PC'],
    [470, 270, 96, 50, 'SR'],
    [210, 580, 86, 60, 'PG'],
    [430, 600, 110, 52, 'BB'],
  ]
  for (const [x, y, w, h, code] of plots) {
    box(ctx, x, y, w, h, random)
    text(ctx, code, x + 18, y + h - 14, 34)
  }
  // Compass and scale bar.
  line(ctx, [[720, 190], [720, 90], [704, 122]], random)
  line(ctx, [[720, 90], [736, 122]], random)
  text(ctx, 'N', 706, 236, 40)
  line(ctx, [[120, 900], [400, 900]], random)
  for (const x of [120, 260, 400]) line(ctx, [[x, 886], [x, 914]], random)
  text(ctx, '0      50     100 m', 112, 962, 34)
  text(ctx, 'River bends more than this', 120, 1060, 38)
}

/** Paper prototype of the map on a phone. */
function prototype(ctx: Ctx, random: () => number) {
  ctx.fillStyle = ctx.strokeStyle = PENCIL
  text(ctx, 'Map app, paper prototype', 66, 100, 50)
  ctx.lineWidth = 4
  const phone = (x: number, y: number, name: string) => {
    ctx.beginPath()
    ctx.roundRect(x, y, 300, 420, 34)
    ctx.stroke()
    text(ctx, name, x + 24, y + 466, 32)
  }
  phone(70, 160, '1  Whole campus')
  phone(460, 160, '2  Pick a building')
  phone(70, 680, '3  Where to?')
  phone(460, 680, '4  Follow the line')
  ctx.lineWidth = 3
  box(ctx, 96, 190, 170, 44, random)
  line(ctx, [[110, 470], [180, 360], [260, 400], [340, 300]], random, 8)
  for (const [x, y] of [[150, 330], [240, 300], [300, 450], [200, 500]]) {
    ctx.beginPath()
    ctx.arc(x, y, 13, 0, Math.PI * 2)
    ctx.stroke()
  }
  box(ctx, 590, 184, 150, 366, random)
  for (let i = 0; i < 6; i++) line(ctx, [[610, 232 + i * 52], [690 + random() * 34, 232 + i * 52]], random)
  box(ctx, 96, 714, 248, 54, random)
  box(ctx, 96, 784, 248, 54, random)
  text(ctx, 'From', 112, 752, 30)
  text(ctx, 'To', 112, 822, 30)
  box(ctx, 140, 1010, 160, 52, random)
  text(ctx, 'Go', 198, 1048, 32)
  ctx.strokeStyle = '#2f6fd6'
  ctx.lineWidth = 10
  line(ctx, [[500, 1040], [560, 960], [640, 940], [660, 830], [710, 760]], random, 4)
  ctx.fillStyle = '#2f6fd6'
  text(ctx, 'A1', 512, 1080, 34)
  text(ctx, 'A4', 700, 740, 34)
  // Arrows from screen to screen.
  ctx.strokeStyle = '#d6573f'
  ctx.lineWidth = 5
  line(ctx, [[382, 370], [446, 370], [430, 356]], random)
  line(ctx, [[446, 370], [430, 386]], random)
  line(ctx, [[382, 890], [446, 890], [430, 876]], random)
  line(ctx, [[446, 890], [430, 906]], random)
}

/** A list of things to find on the map. */
function hunt(ctx: Ctx, random: () => number) {
  ctx.fillStyle = INK
  text(ctx, 'Can you find...?', 90, 150, 92)
  ctx.strokeStyle = '#d6573f'
  ctx.lineWidth = 6
  line(ctx, [[92, 184], [360, 192], [690, 180]], random, 8)
  HUNT_LINES.forEach((words, i) => {
    const y = 320 + i * 132
    ctx.strokeStyle = PENCIL
    ctx.lineWidth = 5
    box(ctx, 96, y - 52, 58, 58, random)
    ctx.fillStyle = INK
    text(ctx, words, 192, y, 68)
    if (i > 0) return
    ctx.strokeStyle = '#d6573f'
    ctx.lineWidth = 9
    line(ctx, [[104, y - 30], [126, y - 4], [176, y - 78]], random, 3)
  })
  ctx.fillStyle = '#d6573f'
  text(ctx, 'Have fun!', 440, 1120, 74)
}

/** A short tip in large letters, for a small note. */
function tip(ctx: Ctx, random: () => number) {
  ctx.fillStyle = INK
  TIP_LINES.forEach((words, i) => text(ctx, words, 90, 260 + i * 180, 150))
  // An arrow towards the map.
  ctx.strokeStyle = '#d6573f'
  ctx.lineWidth = 16
  line(ctx, [[230, 800], [330, 950], [560, 1040]], random, 6)
  line(ctx, [[460, 1090], [560, 1040], [500, 940]], random, 6)
}

const SHEETS: Record<PaperKind, { paper: string; draw: (ctx: Ctx, random: () => number) => void }> = {
  notes: { paper: '#e6e0cf', draw: notes },
  survey: { paper: '#dfe3da', draw: survey },
  prototype: { paper: '#e2e4e2', draw: prototype },
  hunt: { paper: '#ece5d2', draw: hunt },
  tip: { paper: '#f0d264', draw: tip },
}

export function createPaperTexture(kind: PaperKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas is unavailable')
  const { paper, draw } = SHEETS[kind]
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)
  ctx.lineCap = ctx.lineJoin = 'round'
  draw(ctx, mulberry32(kind.length * 31))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
