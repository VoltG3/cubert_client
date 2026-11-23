import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import styled from 'styled-components';

const Canvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
`;

const GameCanvas = forwardRef(function GameCanvas({ onResize, ...props }, ref) {
  const canvasRef = useRef(null);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;
  useImperativeHandle(ref, () => canvasRef.current, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (onResizeRef.current) onResizeRef.current({ width, height, canvas });
    }
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  return <Canvas ref={canvasRef} aria-label="Game canvas" {...props} />;
});

export default GameCanvas;