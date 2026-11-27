export default function renderPulseTileEffect(ctx, effect, progress, point) {
  const size = 8 + progress * 30;
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#aaff6c';
  ctx.lineWidth = 3;
  ctx.strokeRect(point.endX - size / 2, point.endY - size / 2, size, size);
  ctx.fillStyle = '#d4ff9d';
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    const radius = size * 0.8;
    ctx.fillRect(point.endX + Math.cos(angle) * radius, point.endY + Math.sin(angle) * radius, 3, 3);
  }
}