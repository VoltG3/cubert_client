export default function renderDeathRayEffect(ctx, effect, progress, point) {
  const size = 22 * (1 - progress * 0.35);
  ctx.globalAlpha = (1 - progress) * 0.7;
  ctx.fillStyle = '#a96cff';
  ctx.font = `${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('💀', point.endX, point.endY + size / 3);
  ctx.fillStyle = '#d7aaff';
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4 + progress * 5;
    const radius = size * (0.7 + progress);
    ctx.fillRect(point.endX + Math.cos(angle) * radius, point.endY + Math.sin(angle) * radius, 3, 3);
  }
}