import { Block as B } from '../Blocks';
import { ink } from './shared';
export const luna = {
  coat: '#50399a',
  hat: '#a38aff',
  hair: '#30194c',
  skin: '#99543f',
  trim: '#fd92bd',
};
const { hat, trim, hair } = luna;
export function LunaSide({ s }: { s: number }) {
  return (
    <>
      <B
        at={[s * 0.52, 0.688, 0.14]}
        size={[0.3, 0.38, 0.255]}
        turn={[0, 0, s * 0.25]}
        color={hat}
        radius={0.055}
      />
      <B
        at={[s * 0.52, 0.682, 0.273]}
        size={[0.166, 0.23, 0.03]}
        turn={[0, 0, s * 0.25]}
        color={trim}
        radius={0.02}
      />
      <B at={[s * 0.563, -0.15, 0.4]} size={[0.14, 0.65, 0.23]} color={hair} radius={0.03} />
      <B at={[s * 0.424, -0.3, 0.46]} size={[0.12, 0.023, 0.024]} color={ink} turn={[0, 0, -s * 0.29]} />
    </>
  );
}
export function LunaHat() {
  return <B at={[0, 0.46, 0.424]} size={[1.33, 0.238, 0.282]} color={hat} radius={0.076} />;
}
