export default function renderPixelBugsEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  const colors = ['#ff5e83', '#8cff5b', '#ffd84e', '#79dfff', '#d59bff'];
  for (let index = 0; index < 5; index += 1) {
    const angle = progress * 8 + index * Math.PI * 2 / 5;
    const x = point.endX + Math.cos(angle) * (9 + progress * 20);
    const y = point.endY + Math.sin(angle) * (7 + progress * 14);
    ctx.fillStyle = colors[index];
    ctx.fillRect(Math.round(x / 3) * 3, Math.round(y / 3) * 3, 4, 4);
    ctx.fillRect(Math.round(x / 3) * 3 - 2, Math.round(y / 3) * 3 - 2, 2, 2);
  }
}