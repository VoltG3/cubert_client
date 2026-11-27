export default function renderLaserSpotEffect(ctx, effect, progress, point) {
  const alpha = (1 - progress) * 0.22;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#f3fbff';
  for (let index = 0; index < 6; index += 1) {
    const x = point.endX + Math.cos(index * Math.PI / 3) * (5 + progress * 9);
    const y = point.endY + Math.sin(index * Math.PI / 3) * (4 + progress * 7);
    ctx.beginPath();
    ctx.arc(x, y, 7 + (index % 2) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}