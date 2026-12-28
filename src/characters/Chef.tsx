import { Block as B } from '../Blocks';
import { sides } from './shared';

export const chef = {
  coat: '#fffaf3',
  hat: '#ffffff',
  hair: '#26150f',
  skin: '#ffcb98',
  trim: '#ba2528',
};

export function Toque() {
  return (
    <group position={[0, 0.48, -0.025]}>
      <mesh castShadow receiveShadow position={[0, 0.19, 0]}>
        <cylinderGeometry args={[0.712, 0.68, 0.53, 48]} />
        <meshStandardMaterial color="#fffdf8" roughness={0.89} />
      </mesh>
      {Array.from({ length: 24 }, (_, i) => {
        const a = (i * Math.PI) / 12;
        return (
          <mesh
            castShadow
            receiveShadow
            key={i}
            position={[0.637 * Math.sin(a), 0.19, 0.637 * Math.cos(a)]}
            scale={[0.089, 0.3, 0.089]}
          >
            <sphereGeometry args={[1, 10, 8]} />
            <meshLambertMaterial color="#fffefa" />
          </mesh>
        );
      })}
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i * Math.PI * 2) / 7;
        return (
          <mesh
            key={i}
            castShadow
            receiveShadow
            position={[Math.sin(a) * 0.465, 0.75 + 0.045 * Math.cos(3 * a), Math.cos(a) * 0.46]}
            scale={[0.485, 0.436, 0.475]}
          >
            <sphereGeometry args={[1, 24, 16]} />
            <meshStandardMaterial color="#ffffff" roughness={0.96} />
          </mesh>
        );
      })}
      <mesh castShadow receiveShadow position={[0, 0.895, 0]} scale={[0.7, 0.43, 0.7]}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshLambertMaterial color="#fffefd" />
      </mesh>
    </group>
  );
}

export function ChefJacket() {
  return (
    <>
      <B at={[0, 0.846, 0.035]} size={[1.72, 0.22, 1.05]} color="#f6efe6" radius={0.05} />
      <B
        at={[0, 0.7, 0.55]}
        size={[0.25, 0.28, 0.13]}
        color={chef.trim}
        radius={0.045}
        turn={[0, 0, 0.69]}
      />
      {sides.map((s) => (
        <group key={s}>
          <B
            at={[s * 0.34, 0.81, 0.542]}
            size={[0.67, 0.145, 0.095]}
            color={chef.trim}
            turn={[0, 0, s * 0.27]}
            radius={0.035}
          />
          {[-0.22, 0.12, 0.46].map((y) => (
            <mesh key={y} position={[s * 0.43, y, 0.524]} scale={[1, 1, 0.48]}>
              <sphereGeometry args={[0.048, 12, 8]} />
              <meshStandardMaterial color="#392d33" />
            </mesh>
          ))}
        </group>
      ))}
      <B at={[0, -0.62, 0.515]} size={[0.86, 0.408, 0.025]} color="#d6d4cf" radius={0.01} />
      <B at={[0, -0.61, 0.533]} size={[0.823, 0.37, 0.024]} color="#fffdf6" />
      <B at={[0, -0.472, 0.551]} size={[0.833, 0.029, 0.02]} color="#dfd8cb" />
    </>
  );
}
