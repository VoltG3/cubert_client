export default function renderRayGunEffect(ctx, effect, progress, point) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, point.viewportWidth, point.viewportHeight);
  ctx.clip();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = effect.projectileColor || '#43ffbd';
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(point.startX, point.startY);
  ctx.lineTo(point.startX + (point.endX - point.startX) * progress, point.startY + (point.endY - point.startY) * progress);
  ctx.stroke();
  ctx.restore();
}