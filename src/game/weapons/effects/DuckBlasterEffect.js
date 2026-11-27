export default function renderDuckBlasterEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  const count = Math.max(2, Math.min(5, Number(effect.projectileCount) || 3));
  ctx.font = '14px sans-serif';
  ctx.textAlign = 'center';
  for (let index = 0; index < count; index += 1) {
    const offset = (index - (count - 1) / 2) * 13;
    const y = point.startY + (point.endY - point.startY) * progress - Math.sin(progress * Math.PI) * 14 + offset;
    ctx.fillText('🦆', point.startX + (point.endX - point.startX) * progress, y);
  }
  ctx.fillStyle = '#ffe34d';
  for (let index = 0; index < 8; index += 1) ctx.fillRect(point.endX + (index % 4) * 5 - 9, point.endY + Math.floor(index / 4) * 6 - 4, 2, 2);
}