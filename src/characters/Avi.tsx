import { Block as B } from '../Blocks';
import { sides } from './shared';
export const avi = {
  coat: '#de6326',
  hat: '#804032',
  hair: '#35212d',
  skin: '#ffaf75',
  trim: '#f5d585',
};
const { hat, trim } = avi;
export function AviSide({ s }: { s: number }) {
  return (
    <>
      <B at={[s * 0.585, 0.016, 0.025]} size={[0.19, 0.62, 0.72]} color={hat} radius={0.052} />
      <B at={[s * 0.662, -0.055, 0.025]} size={[0.14, 0.35, 0.45]} color={trim} radius={0.052} />
    </>
  );
}
export function AviHat() {
  return (
    <>
      <B at={[0, 0.498, -0.02]} size={[1.366, 0.13, 1.214]} color="#392537" />
      {sides.map((s) => (
        <group key={s} position={[s * 0.305, 0.512, 0.56]}>
          <B at={[0, 0, 0]} size={[0.49, 0.355, 0.185]} color={trim} radius={0.064} />
          <B at={[0, 0, 0.064]} size={[0.401, 0.272, 0.11]} color="#146484" radius={0.047} />
          <B at={[-0.062, 0, 0.128]} size={[0.062, 0.206, 0.016]} turn={[0, 0, -0.52]} color="#85dbec" />
        </group>
      ))}
    </>
  );
}
export const scarf = '#ba233c';
