interface HorizontalLabel {
  x: number;
  width: number;
  height: number;
}

/** Pack intersecting boxes in measured bands while retaining each input index. */
export function timingLabelBands(labels: readonly HorizontalLabel[], gap: number): { offsets: number[]; baselines: number[]; height: number } {
  const bands: { end: number; height: number }[] = [];
  const placed = Array.from(labels, () => 0);
  const sorted = labels.map((label, index) => ({ label, index }))
    .sort((a, b) => a.label.x - b.label.x || a.index - b.index);
  for (const { label, index } of sorted) {
    let band = bands.findIndex(item => item.end + gap <= label.x);
    if (band < 0) {
      band = bands.length;
      bands.push({ end: -Infinity, height: 0 });
    }
    const current = bands[band]!;
    current.end = label.x + label.width;
    current.height = Math.max(current.height, label.height);
    placed[index] = band;
  }
  let height = 0;
  const tops = bands.map(band => {
    const y = height;
    height += band.height + gap;
    return y;
  });
  return { offsets: placed.map(band => tops[band]!),
    baselines: placed.map(band => tops[band]! + bands[band]!.height), height };
}
