export default function renderTeslaCoilEffect(ctx, effect, progress, point) {
  const count = Math.max(3, Math.min(5, Number(effect.projectileCount) || 3));
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#75eaff';
  ctx.lineWidth = 2;
  for (let index = 0; index < count; index += 1) {
    const ratio = (index + 1) / (count + 1);
    const x = point.startX + (point.endX - point.startX) * ratio;
    const y = point.startY + (point.endY - point.startY) * ratio;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 6);
    ctx.lineTo(x + 3, y);
    ctx.lineTo(x - 3, y + 6);
    ctx.stroke();
    if (index < count - 1) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(point.startX + (point.endX - point.startX) * (ratio + 1 / (count + 1)), point.startY + (point.endY - point.startY) * (ratio + 1 / (count + 1)));
      ctx.stroke();
    }
  }
}