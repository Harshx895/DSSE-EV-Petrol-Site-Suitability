import type { jsPDF } from 'jspdf'
import type { CompareResult, Quadrant, ScoreResult, ShapValue } from '../types/api'
import {
  FEATURE_GROUPS,
  formatSpatialValue,
  getFeatureLabel,
  haversineDistanceKm,
} from './features'

type RGB = [number, number, number]

const PALETTE = {
  slate900: [15, 23, 42] as RGB,
  slate700: [51, 65, 85] as RGB,
  slate500: [100, 116, 139] as RGB,
  slate200: [226, 232, 240] as RGB,
  slate50:  [248, 250, 252] as RGB,
  white:    [255, 255, 255] as RGB,
  teal:     [13, 148, 136] as RGB,
  tealSoft: [240, 253, 250] as RGB,
  amber:    [217, 119, 6] as RGB,
  amberSoft:[255, 251, 235] as RGB,
  indigo:   [99, 102, 241] as RGB,
  indigoSoft:[238, 242, 255] as RGB,
  rose:     [225, 29, 72] as RGB,
  roseSoft: [255, 241, 242] as RGB,
}

const QUADRANT_PDF_META: Record<Quadrant, { label: string; color: RGB; bg: RGB }> = {
  BOTH_VIABLE: { label: 'BOTH VIABLE (EV / HYBRID)', color: PALETTE.indigo, bg: PALETTE.indigoSoft },
  BEST_EV:     { label: 'EV OPTIMAL',                color: PALETTE.teal,   bg: PALETTE.tealSoft },
  BEST_PETROL: { label: 'PETROL OPTIMAL',            color: PALETTE.amber,  bg: PALETTE.amberSoft },
  POOR_BOTH:   { label: 'POOR VIABILITY',            color: PALETTE.slate500, bg: PALETTE.slate50 },
}

const MARGIN_X = 14
const PAGE_WIDTH = 210
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2
const THRESHOLD = 45

function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function formatTimestampHuman(date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
}

function formatTimestampFile(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, '-').slice(0, 19)
}

function formatSigned(val: number, digits = 3): string {
  const prefix = val >= 0 ? '+' : ''
  return `${prefix}${val.toFixed(digits)}`
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const tableState = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
  return tableState?.finalY ?? fallback
}

function ensureSpace(doc: jsPDF, y: number, neededMm: number): number {
  if (y + neededMm > 274) {
    doc.addPage()
    return 18
  }
  return y
}

function drawSectionHeading(doc: jsPDF, y: number, title: string, subtitle?: string): number {
  const safeY = ensureSpace(doc, y, 16)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...PALETTE.slate900)
  doc.text(title, MARGIN_X, safeY)

  if (subtitle) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...PALETTE.slate500)
    doc.text(subtitle, MARGIN_X, safeY + 4.3)
    return safeY + 7.5
  }
  return safeY + 4.5
}

function drawHeaderBanner(
  doc: jsPDF,
  title: string,
  subtitle: string,
  metaLines: string[]
): number {
  const bannerHeight = 28 + Math.max(0, metaLines.length - 1) * 4.6
  doc.setFillColor(...PALETTE.slate900)
  doc.rect(0, 0, PAGE_WIDTH, bannerHeight, 'F')

  // Top Teal/Indigo accent strip
  doc.setFillColor(...PALETTE.teal)
  doc.rect(0, 0, PAGE_WIDTH * 0.65, 2.2, 'F')
  doc.setFillColor(...PALETTE.indigo)
  doc.rect(PAGE_WIDTH * 0.65, 0, PAGE_WIDTH * 0.35, 2.2, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14.5)
  doc.setTextColor(...PALETTE.white)
  doc.text(title, MARGIN_X, 11.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(203, 213, 225)
  doc.text(subtitle, MARGIN_X, 17)

  doc.setFont('courier', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(148, 163, 184)
  metaLines.forEach((line, idx) => {
    doc.text(line, MARGIN_X, 22.8 + idx * 4.5)
  })

  return bannerHeight + 7
}

function applyPageFooters(doc: jsPDF, footerLabel: string): void {
  const totalPages = doc.getNumberOfPages()
  for (let page = 1; page <= totalPages; page++) {
    doc.setPage(page)
    doc.setDrawColor(...PALETTE.slate200)
    doc.setLineWidth(0.3)
    doc.line(MARGIN_X, 283, PAGE_WIDTH - MARGIN_X, 283)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...PALETTE.slate500)
    doc.text(footerLabel, MARGIN_X, 288.5)

    doc.setFont('courier', 'normal')
    doc.text(`Page ${page} of ${totalPages}`, PAGE_WIDTH - MARGIN_X, 288.5, { align: 'right' })
  }
}

async function loadPdfModules() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])
  return { jsPDF, autoTable }
}

// ── Single-Site Exports ──────────────────────────────────────────────────────

export function exportSiteJson(score: ScoreResult): void {
  const filename = `dsse_site_${score.lat.toFixed(4)}_${score.lon.toFixed(4)}.json`
  downloadJson(filename, {
    exported_at: new Date().toISOString(),
    model: 'DSSE v2 (0.85 PU + 0.15 ACTI, threshold=45)',
    ...score,
  })
}

export async function exportSitePdf(score: ScoreResult): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfModules()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const generatedAt = formatTimestampHuman()

  let y = drawHeaderBanner(
    doc,
    'DSSE - Dynamic Site Suitability Report',
    'Pune, Maharashtra, India | Dual Infrastructure Intelligence (PU + ACTI)',
    [
      `Coordinates: ${score.lat.toFixed(5)} N, ${score.lon.toFixed(5)} E   |   Generated: ${generatedAt}`,
    ]
  )

  // Executive Verdict Box
  const qMeta = QUADRANT_PDF_META[score.quadrant] ?? QUADRANT_PDF_META.POOR_BOTH
  const verdictText = score.quadrant_label || qMeta.label
  const wrappedVerdict = doc.splitTextToSize(verdictText, CONTENT_WIDTH - 10)
  const verdictHeight = 14 + wrappedVerdict.length * 4.4

  doc.setFillColor(...qMeta.bg)
  doc.setDrawColor(...qMeta.color)
  doc.setLineWidth(0.45)
  doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, verdictHeight, 2.5, 2.5, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.5)
  doc.setTextColor(...qMeta.color)
  doc.text(`EXECUTIVE VERDICT: ${qMeta.label} (${score.quadrant})`, MARGIN_X + 5, y + 6.5)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...PALETTE.slate900)
  doc.text(wrappedVerdict, MARGIN_X + 5, y + 12)
  y += verdictHeight + 4

  // Rose warning strip if any hard constraint warnings exist
  if (score.warnings && score.warnings.length > 0) {
    const warnLines = score.warnings.flatMap(w =>
      doc.splitTextToSize(`! ALERT: ${w}`, CONTENT_WIDTH - 10) as string[]
    )
    const warnHeight = 6 + warnLines.length * 4.2
    doc.setFillColor(...PALETTE.roseSoft)
    doc.setDrawColor(...PALETTE.rose)
    doc.setLineWidth(0.4)
    doc.roundedRect(MARGIN_X, y, CONTENT_WIDTH, warnHeight, 2, 2, 'FD')

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(...PALETTE.rose)
    doc.text(warnLines, MARGIN_X + 5, y + 5.5)
    y += warnHeight + 5
  } else {
    y += 2
  }

  // Suitability Scorecard Table
  y = drawSectionHeading(doc, y, 'Suitability Scorecard', 'Composite = 0.85 x PU Viability + 0.15 x ACTI Throughput (Viability Threshold = 45)')
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    head: [[
      'Infrastructure',
      'Composite (0-100)',
      'Status (Threshold 45)',
      'PU Viability (85% wt)',
      'ACTI Throughput (15% wt)',
      'Conformal 90% Range',
    ]],
    body: [
      [
        'EV Charging',
        score.ev.composite.toFixed(1),
        score.ev.composite >= THRESHOLD ? 'VIABLE (>= 45)' : 'SUB-THRESHOLD (< 45)',
        score.ev.viability.toFixed(1),
        score.ev.throughput.toFixed(1),
        `[${score.ev.interval[0].toFixed(1)}, ${score.ev.interval[1].toFixed(1)}]`,
      ],
      [
        'Petrol Station',
        score.petrol.composite.toFixed(1),
        score.petrol.composite >= THRESHOLD ? 'VIABLE (>= 45)' : 'SUB-THRESHOLD (< 45)',
        score.petrol.viability.toFixed(1),
        score.petrol.throughput.toFixed(1),
        `[${score.petrol.interval[0].toFixed(1)}, ${score.petrol.interval[1].toFixed(1)}]`,
      ],
    ],
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: PALETTE.slate900,
      lineColor: PALETTE.slate200,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = data.row.index === 0 ? PALETTE.teal : PALETTE.amber
      }
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.font = 'courier'
      }
      if (data.section === 'body' && data.column.index === 2) {
        const text = String(data.cell.raw)
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = text.startsWith('VIABLE') ? PALETTE.teal : PALETTE.rose
      }
      if (data.section === 'body' && data.column.index >= 3) {
        data.cell.styles.font = 'courier'
      }
    },
  })
  y = getLastTableY(doc, y) + 7

  // Top SHAP Drivers Table (Top 8 EV + Top 8 Petrol)
  const sortTopShap = (vals: ShapValue[]) =>
    [...vals].sort((a, b) => Math.abs(b.shap_value) - Math.abs(a.shap_value)).slice(0, 8)

  const topEvShap = sortTopShap(score.shap.ev)
  const topPetrolShap = sortTopShap(score.shap.petrol)

  y = drawSectionHeading(
    doc,
    y,
    'Top Local SHAP Drivers',
    'Top 8 EV and Top 8 Petrol drivers ranked by absolute feature attribution'
  )
  const shapRows = [
    ...topEvShap.map(item => [
      'EV Charging',
      getFeatureLabel(item.feature, false),
      formatSpatialValue(item.feature, score.features[item.feature], true),
      formatSigned(item.shap_value),
    ]),
    ...topPetrolShap.map(item => [
      'Petrol Station',
      getFeatureLabel(item.feature, false),
      formatSpatialValue(item.feature, score.features[item.feature], true),
      formatSigned(item.shap_value),
    ]),
  ]

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'striped',
    head: [['Model', 'Feature Driver', 'Measured Spatial Value', 'SHAP Impact']],
    body: shapRows,
    styles: {
      fontSize: 8.2,
      cellPadding: 2.5,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: PALETTE.slate50,
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        const isEv = String(data.cell.raw).startsWith('EV')
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = isEv ? PALETTE.teal : PALETTE.amber
      }
      if (data.section === 'body' && data.column.index === 2) {
        data.cell.styles.font = 'courier'
      }
      if (data.section === 'body' && data.column.index === 3) {
        const str = String(data.cell.raw)
        const modelStr = String(data.row.cells[0]?.raw ?? '')
        data.cell.styles.font = 'courier'
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = str.startsWith('-')
          ? PALETTE.rose
          : modelStr.startsWith('EV')
          ? PALETTE.teal
          : PALETTE.amber
      }
    },
  })
  y = getLastTableY(doc, y) + 7

  // 14-Feature Spatial Profile Table
  y = drawSectionHeading(
    doc,
    y,
    '14-Feature Spatial Profile',
    'Complete KDTree catchment metrics grouped by Roads & Transit, Dwell & Commercial, and Grid & Competition'
  )

  const featureRows: string[][] = []
  for (const group of FEATURE_GROUPS) {
    for (const key of group.keys) {
      const raw = score.features[key]
      const gridNote = key === 'power_grid_dist_m' && typeof raw === 'number' && raw > 2500
        ? ' (> 2.5 km grid cost alert)'
        : ''
      featureRows.push([
        group.title,
        getFeatureLabel(key, false),
        `${formatSpatialValue(key, raw)}${gridNote}`,
      ])
    }
  }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    head: [['Category', 'Spatial Feature', 'Measured Value']],
    body: featureRows,
    styles: {
      fontSize: 8.2,
      cellPadding: 2.4,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = PALETTE.slate500
      }
      if (data.section === 'body' && data.column.index === 2) {
        const val = String(data.cell.raw)
        data.cell.styles.font = 'courier'
        if (val.includes('alert')) {
          data.cell.styles.textColor = PALETTE.rose
          data.cell.styles.fontStyle = 'bold'
        } else {
          data.cell.styles.textColor = PALETTE.slate900
        }
      }
    },
  })

  applyPageFooters(doc, 'DSSE - Pune Site Suitability Engine')
  doc.save(`dsse_site_${score.lat.toFixed(4)}_${score.lon.toFixed(4)}.pdf`)
}

// ── Comparison A vs B Exports ────────────────────────────────────────────────

export function exportCompareJson(result: CompareResult): void {
  const filename = `dsse_compare_A_vs_B_${formatTimestampFile()}.json`
  const distanceKm = haversineDistanceKm(
    result.location_a.lat,
    result.location_a.lon,
    result.location_b.lat,
    result.location_b.lon
  )
  downloadJson(filename, {
    exported_at: new Date().toISOString(),
    haversine_distance_km: Number(distanceKm.toFixed(3)),
    ...result,
  })
}

export async function exportComparePdf(result: CompareResult): Promise<void> {
  const { jsPDF, autoTable } = await loadPdfModules()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const generatedAt = formatTimestampHuman()
  const a = result.location_a
  const b = result.location_b
  const distanceKm = haversineDistanceKm(a.lat, a.lon, b.lat, b.lon)

  let y = drawHeaderBanner(
    doc,
    'DSSE - Site Comparison Report (Site A vs Site B)',
    'Pune, Maharashtra, India | Head-to-Head Suitability Evaluation',
    [
      `Site A: ${a.lat.toFixed(5)} N, ${a.lon.toFixed(5)} E   |   Site B: ${b.lat.toFixed(5)} N, ${b.lon.toFixed(5)} E`,
      `Separation: ${distanceKm.toFixed(2)} km (Haversine)   |   Generated: ${generatedAt}`,
    ]
  )

  const evDelta = Math.abs(a.ev.composite - b.ev.composite)
  const petrolDelta = Math.abs(a.petrol.composite - b.petrol.composite)

  // 1. Winner Summary Table
  y = drawSectionHeading(doc, y, 'Winner Summary', 'Top-performing candidate site by infrastructure category')
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    head: [['Category', 'Winner', 'Winning Score', 'Margin (Delta)']],
    body: [
      [
        'Best for EV Charging',
        `Site ${result.winner_ev}`,
        (result.winner_ev === 'A' ? a.ev.composite : b.ev.composite).toFixed(1),
        evDelta < 0.05 ? 'Tied (0.0)' : `+${evDelta.toFixed(1)} EV`,
      ],
      [
        'Best for Petrol Station',
        `Site ${result.winner_petrol}`,
        (result.winner_petrol === 'A' ? a.petrol.composite : b.petrol.composite).toFixed(1),
        petrolDelta < 0.05 ? 'Tied (0.0)' : `+${petrolDelta.toFixed(1)} Petrol`,
      ],
    ],
    styles: {
      fontSize: 8.8,
      cellPadding: 3,
      textColor: PALETTE.slate900,
      lineColor: PALETTE.slate200,
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = data.row.index === 0 ? PALETTE.teal : PALETTE.amber
      }
      if (data.section === 'body' && data.column.index === 1) {
        const isSiteA = String(data.cell.raw).endsWith('A')
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = isSiteA ? PALETTE.indigo : PALETTE.teal
      }
      if (data.section === 'body' && data.column.index >= 2) {
        data.cell.styles.font = 'courier'
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })
  y = getLastTableY(doc, y) + 7

  // 2. Side-by-Side Scorecards Table
  y = drawSectionHeading(doc, y, 'Side-by-Side Scorecards', 'Metric comparison across EV, Petrol, Decision Quadrant, and Constraint Alerts')
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'striped',
    head: [['Metric', 'Site A', 'Site B', 'Delta (A - B)']],
    body: [
      ['EV Composite Score', a.ev.composite.toFixed(1), b.ev.composite.toFixed(1), formatSigned(a.ev.composite - b.ev.composite, 1)],
      ['EV PU Viability (85%)', a.ev.viability.toFixed(1), b.ev.viability.toFixed(1), formatSigned(a.ev.viability - b.ev.viability, 1)],
      ['EV ACTI Throughput (15%)', a.ev.throughput.toFixed(1), b.ev.throughput.toFixed(1), formatSigned(a.ev.throughput - b.ev.throughput, 1)],
      ['Petrol Composite Score', a.petrol.composite.toFixed(1), b.petrol.composite.toFixed(1), formatSigned(a.petrol.composite - b.petrol.composite, 1)],
      ['Petrol PU Viability (85%)', a.petrol.viability.toFixed(1), b.petrol.viability.toFixed(1), formatSigned(a.petrol.viability - b.petrol.viability, 1)],
      ['Petrol ACTI Throughput (15%)', a.petrol.throughput.toFixed(1), b.petrol.throughput.toFixed(1), formatSigned(a.petrol.throughput - b.petrol.throughput, 1)],
      ['Decision Quadrant', a.quadrant, b.quadrant, a.quadrant === b.quadrant ? 'Same' : 'Different'],
      ['Constraint Warnings Count', String(a.warnings?.length ?? 0), String(b.warnings?.length ?? 0), formatSigned((a.warnings?.length ?? 0) - (b.warnings?.length ?? 0), 0)],
    ],
    styles: {
      fontSize: 8.3,
      cellPadding: 2.6,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: PALETTE.slate50,
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = PALETTE.slate900
      }
      if (data.section === 'body' && data.column.index >= 1) {
        data.cell.styles.font = 'courier'
      }
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.textColor = PALETTE.indigo
        data.cell.styles.fontStyle = 'bold'
      }
      if (data.section === 'body' && data.column.index === 2) {
        data.cell.styles.textColor = PALETTE.teal
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })
  y = getLastTableY(doc, y) + 7

  // 3. Top SHAP Driver Differences Table (Top 8 EV + Top 8 Petrol by |SHAP_A - SHAP_B|)
  const buildShapDiffRows = (modelLabel: string, shapA: ShapValue[], shapB: ShapValue[]) => {
    const mapA = new Map(shapA.map(s => [s.feature, s.shap_value]))
    const mapB = new Map(shapB.map(s => [s.feature, s.shap_value]))
    const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()]))
    return keys
      .map(key => {
        const va = mapA.get(key) ?? 0
        const vb = mapB.get(key) ?? 0
        return {
          key,
          va,
          vb,
          diff: Math.abs(va - vb),
        }
      })
      .sort((x, yItem) => yItem.diff - x.diff)
      .slice(0, 8)
      .map(item => [
        modelLabel,
        getFeatureLabel(item.key, false),
        formatSigned(item.va),
        formatSigned(item.vb),
        item.diff.toFixed(3),
      ])
  }

  y = drawSectionHeading(
    doc,
    y,
    'Top SHAP Driver Differences',
    'Top 8 EV and Top 8 Petrol features with largest |SHAP_A - SHAP_B| divergence'
  )
  const shapDiffRows = [
    ...buildShapDiffRows('EV Charging', a.shap.ev, b.shap.ev),
    ...buildShapDiffRows('Petrol Station', a.shap.petrol, b.shap.petrol),
  ]

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'striped',
    head: [['Model', 'Feature Driver', 'Site A SHAP', 'Site B SHAP', '|Diff|']],
    body: shapDiffRows,
    styles: {
      fontSize: 8.1,
      cellPadding: 2.4,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: PALETTE.slate50,
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        const isEv = String(data.cell.raw).startsWith('EV')
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = isEv ? PALETTE.teal : PALETTE.amber
      }
      if (data.section === 'body' && data.column.index >= 2) {
        data.cell.styles.font = 'courier'
      }
      if (data.section === 'body' && (data.column.index === 2 || data.column.index === 3)) {
        const str = String(data.cell.raw)
        if (str.startsWith('-')) {
          data.cell.styles.textColor = PALETTE.rose
        } else {
          data.cell.styles.textColor = data.column.index === 2 ? PALETTE.indigo : PALETTE.teal
        }
      }
    },
  })
  y = getLastTableY(doc, y) + 7

  // 4. Full 14-Feature Comparison Table
  y = drawSectionHeading(doc, y, 'Full 14-Feature Comparison', 'Raw KDTree spatial measurements across Site A and Site B')
  const fullFeatureRows: string[][] = []
  for (const group of FEATURE_GROUPS) {
    for (const key of group.keys) {
      fullFeatureRows.push([
        getFeatureLabel(key, false),
        group.title,
        formatSpatialValue(key, a.features[key]),
        formatSpatialValue(key, b.features[key]),
      ])
    }
  }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN_X, right: MARGIN_X },
    theme: 'grid',
    head: [['Feature', 'Category', 'Site A', 'Site B']],
    body: fullFeatureRows,
    styles: {
      fontSize: 8.1,
      cellPadding: 2.3,
      textColor: PALETTE.slate700,
      lineColor: PALETTE.slate200,
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: PALETTE.slate900,
      textColor: PALETTE.white,
      fontStyle: 'bold',
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 0) {
        data.cell.styles.fontStyle = 'bold'
        data.cell.styles.textColor = PALETTE.slate900
      }
      if (data.section === 'body' && data.column.index === 1) {
        data.cell.styles.textColor = PALETTE.slate500
      }
      if (data.section === 'body' && data.column.index >= 2) {
        data.cell.styles.font = 'courier'
        data.cell.styles.textColor = data.column.index === 2 ? PALETTE.indigo : PALETTE.teal
      }
    },
  })

  applyPageFooters(doc, 'DSSE - Comparative Site Suitability Report')
  doc.save(`dsse_compare_A_vs_B_${formatTimestampFile()}.pdf`)
}
