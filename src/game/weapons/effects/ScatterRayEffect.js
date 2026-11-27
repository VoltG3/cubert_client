export default function renderScatterRayEffect(ctx, effect, progress, point) {
  const count = Math.max(3, Math.min(7, Number(effect.projectileCount) || 5));
  ctx.globalAlpha = (1 - progress) * 0.8;
  for (let index = 0; index < count; index += 1) {
    const offset = (index - (count - 1) / 2) * (4 + progress * 7);
    ctx.strokeStyle = ['#ff4fb7', '#57eaff', '#ffe65b', '#a97aff', '#65ffab'][index % 5];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(point.startX, point.startY);
    ctx.lineTo(point.startX + (point.endX - point.startX) * progress, point.startY + (point.endY - point.startY) * progress + offset);
    ctx.stroke();
  }
}