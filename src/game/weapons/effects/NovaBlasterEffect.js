export default function renderNovaBlasterEffect(ctx, effect, progress, point) {
  ctx.globalAlpha = 1 - progress;
  for (let index = 0; index < 4; index += 1) {
    ctx.strokeStyle = ['#fff46a', '#ff84e8', '#79f7ff', '#b69bff'][index];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(point.endX, point.endY, 5 + progress * 30 + index * 5, 0, Math.PI * 2);
    ctx.stroke();
  }
}