export default function renderBoomShotgunEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  const count = Math.max(4, Math.min(8, Number(effect.projectileCount) || 6));
  ctx.strokeStyle = '#ff974d';
  ctx.lineWidth = 2;
  for (let index = 0; index < count; index += 1) {
    const angle = index * Math.PI * 2 / count + progress;
    const radius = 5 + progress * 24;
    ctx.beginPath();
    ctx.arc(point.endX + Math.cos(angle) * radius, point.endY + Math.sin(angle) * radius, 3 + (index % 2), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd07a';
  ctx.fillRect(point.endX - 2, point.endY - 2, 4, 4);
}