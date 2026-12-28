import { Component, type ReactNode } from 'react';
import { getRemotionEnvironment } from 'remotion';

// A model file can be missing when a project comes from another computer. The
// editor shows a plain block of the same size instead of closing. An export
// still fails, because a finished video must not contain the block.
export class ModelGuard extends Component<{ size: [number, number, number]; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError(error: unknown) {
    if (getRemotionEnvironment().isRendering) throw error;
    return { broken: true };
  }
  render() {
    const { size, children } = this.props;
    if (!this.state.broken) return children;
    return (
      <mesh castShadow position={[0, size[1] / 2, 0]}>
        <boxGeometry args={size} />
        <meshLambertMaterial color="#9a94a8" />
      </mesh>
    );
  }
}
