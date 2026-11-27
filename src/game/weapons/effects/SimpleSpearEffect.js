export default function renderSimpleSpearEffect(ctx, effect, progress, point) {
  const x = point.startX + (point.endX - point.startX) * progress;
  const y = point.startY + (point.endY - point.startY) * progress - Math.sin(progress * Math.PI) * 18;
  ctx.globalAlpha = Math.min(1, (1 - progress) * 2);
  ctx.fillStyle = '#9bfff2';
  ctx.fillRect(point.endX - 5, point.endY + 13, 10, 2);
  ctx.fillRect(point.endX - 2, point.endY + 10, 4, 2);
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔰', x, y);
}