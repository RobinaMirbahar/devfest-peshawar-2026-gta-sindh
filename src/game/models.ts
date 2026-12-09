import * as THREE from 'three';
import type { VehicleKind, WeaponId } from '../types/game';
import type { ProceduralTextureSet } from './textures';

export interface VehicleMeshBundle {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  wheels: THREE.Mesh[];
  sirenRed?: THREE.Mesh;
  sirenBlue?: THREE.Mesh;
  brakeLights: THREE.Mesh[];
  paintMaterial: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  halfWidth: number;
  halfLength: number;
}

export interface CharacterMeshBundle {
  group: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  weaponMesh: THREE.Object3D;
  weaponModels: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Mesh;
  nameSprite?: THREE.Sprite;
}

// Smooth high-segment wheels
const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 24);
wheelGeo.rotateZ(Math.PI / 2);
const truckWheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.42, 24);
truckWheelGeo.rotateZ(Math.PI / 2);
const smallWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 20);
smallWheelGeo.rotateZ(Math.PI / 2);
const bikeWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 24);
bikeWheelGeo.rotateZ(Math.PI / 2);

const tireMat = new THREE.MeshStandardMaterial({
  color: 0x151820,
  roughness: 0.88,
  metalness: 0.08,
});
const alloyMat = new THREE.MeshStandardMaterial({
  color: 0xdbeafe,
  roughness: 0.16,
  metalness: 0.92,
});
const darkGlassMat = new THREE.MeshPhysicalMaterial({
  color: 0x0b1220,
  roughness: 0.08,
  metalness: 0.2,
  clearcoat: 1.0,
  clearcoatRoughness: 0.06,
});
const chromeMat = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.12,
  metalness: 0.95,
});
const bumperMat = new THREE.MeshStandardMaterial({
  color: 0x1e293b,
  roughness: 0.58,
  metalness: 0.3,
});
const headlightMat = new THREE.MeshStandardMaterial({
  color: 0xfef9c3,
  emissive: 0xfef08a,
  emissiveIntensity: 1.8,
  roughness: 0.15,
});

function createBeveledProfile(
  points: Array<[number, number]>,
  width: number,
  bevel = 0.12,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.1, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 8,
  });
  // Extrude runs along +Z; rotate so profile X becomes vehicle +Z (forward) and depth becomes vehicle X (width)
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createClearcoatPaint(hex: string, roughness = 0.2, metalness = 0.55): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness,
    metalness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
}

function addContactShadow(
  parent: THREE.Group,
  w: number,
  l: number,
  textures: ProceduralTextureSet,
): void {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  parent.add(shadow);
}

function createWheel(
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  hubRadius = 0.24,
  hubWidth = 0.37,
): THREE.Mesh {
  const wheel = new THREE.Mesh(geo, tireMat);
  wheel.position.set(x, y, z);
  wheel.castShadow = true;

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(hubRadius, hubRadius, hubWidth, 16).rotateZ(Math.PI / 2),
    alloyMat,
  );
  wheel.add(hub);
  return wheel;
}

export function createVehicleMesh(
  kind: VehicleKind,
  colorHex: string,
  textures: ProceduralTextureSet,
  options?: { withSnatcherRider?: boolean },
): VehicleMeshBundle {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });

  // 1. KARACHI W-11 DECORATED MINIBUS
  if (kind === 'w11_bus') {
    const paintMaterial = createClearcoatPaint(colorHex || '#0c4a6e', 0.25, 0.4);
    const sideArtMat = new THREE.MeshStandardMaterial({
      map: textures.w11BusArt,
      roughness: 0.35,
      metalness: 0.22,
    });
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.3,
      metalness: 0.6,
    });

    // Smooth beveled minibus hull
    const busProfile = createBeveledProfile(
      [
        [-3.45, 0.52],
        [3.35, 0.52],
        [3.55, 1.35],
        [3.2, 2.75],
        [-3.25, 2.75],
        [-3.45, 2.45],
      ],
      2.35,
      0.16,
    );
    const body = new THREE.Mesh(busProfile, paintMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Ornate W-11 chamak-patti side art wraps
    const sideWrapL = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 1.95), sideArtMat);
    sideWrapL.position.set(-1.19, 1.66, -0.05);
    sideWrapL.rotation.y = -Math.PI / 2;
    const sideWrapR = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 1.95), sideArtMat);
    sideWrapR.position.set(1.19, 1.66, -0.05);
    sideWrapR.rotation.y = Math.PI / 2;
    group.add(sideWrapL, sideWrapR);

    // Curved front windshield
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.92, 0.14), darkGlassMat);
    frontGlass.position.set(0, 2.04, 3.38);
    frontGlass.rotation.x = -0.2;
    group.add(frontGlass);

    // Iconic decorated W-11 rooftop luggage crown
    const rack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 5.2), crownMat);
    rack.position.set(0, 2.98, -0.2);
    rack.castShadow = true;
    group.add(rack);

    const frontCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 0.42, 12), crownMat);
    frontCrown.position.set(0, 3.05, 2.65);
    group.add(frontCrown);

    // Chrome bumpers & lights
    const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.34, 0.28), chromeMat);
    fBump.position.set(0, 0.64, 3.55);
    const rBump = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.34, 0.28), chromeMat);
    rBump.position.set(0, 0.64, -3.55);
    group.add(fBump, rBump);

    for (const sx of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16).rotateX(Math.PI / 2), headlightMat);
      hl.position.set(sx, 1.05, 3.52);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.1), brakeMat);
      bl.position.set(sx, 1.05, -3.48);
      group.add(bl);
      brakeLights.push(bl);
    }

    for (const [wx, wz] of [
      [-1.16, 2.15],
      [1.16, 2.15],
      [-1.16, -2.0],
      [1.16, -2.0],
    ]) {
      const w = createWheel(truckWheelGeo, wx, 0.56, wz, 0.3, 0.45);
      wheels.push(w);
      group.add(w);
    }

    addContactShadow(group, 3.4, 7.9, textures);
    return {
      group,
      bodyMesh: body,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 1.32,
      halfLength: 3.7,
    };
  }

  // 2. KARACHI PEOPLES BUS SERVICE (RED BUS) & GREEN LINE BRT BUS
  if (kind === 'peoples_bus' || kind === 'green_line') {
    const isGreen = kind === 'green_line';
    const paintMaterial = createClearcoatPaint(isGreen ? '#047857' : '#dc2626', 0.18, 0.35);
    const liveryMat = new THREE.MeshStandardMaterial({
      map: isGreen ? textures.greenLineArt : textures.peoplesBusArt,
      roughness: 0.25,
      metalness: 0.2,
    });
    const acPodMat = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.35,
      metalness: 0.2,
    });

    const halfL = isGreen ? 4.4 : 3.9;
    const busProfile = createBeveledProfile(
      [
        [-halfL, 0.45],
        [halfL, 0.45],
        [halfL + 0.14, 1.4],
        [halfL - 0.12, 2.95],
        [-halfL + 0.1, 2.95],
        [-halfL, 2.65],
      ],
      2.48,
      0.16,
    );
    const body = new THREE.Mesh(busProfile, paintMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const wrapLen = halfL * 1.92;
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(wrapLen, 2.25), liveryMat);
    sideL.position.set(-1.26, 1.72, 0);
    sideL.rotation.y = -Math.PI / 2;
    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(wrapLen, 2.25), liveryMat);
    sideR.position.set(1.26, 1.72, 0);
    sideR.rotation.y = Math.PI / 2;
    group.add(sideL, sideR);

    // Panoramic curved front windshield + LED route display
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.55, 0.12), darkGlassMat);
    fGlass.position.set(0, 1.88, halfL + 0.06);
    fGlass.rotation.x = -0.08;
    group.add(fGlass);

    const ledSign = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.26, 0.1),
      new THREE.MeshStandardMaterial({
        color: isGreen ? 0x34d399 : 0xfbbf24,
        emissive: isGreen ? 0x10b981 : 0xf59e0b,
        emissiveIntensity: 1.5,
      }),
    );
    ledSign.position.set(0, 2.62, halfL + 0.04);
    group.add(ledSign);

    // Sleek rooftop AC pod(s)
    const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.34, halfL * 0.9), acPodMat);
    acPod.position.set(0, 3.16, 0);
    group.add(acPod);

    for (const sx of [-0.88, 0.88]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.1), headlightMat);
      hl.position.set(sx, 0.86, halfL + 0.1);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.1), brakeMat);
      bl.position.set(sx, 1.0, -halfL - 0.04);
      group.add(bl);
      brakeLights.push(bl);
    }

    const axleZ = halfL * 0.62;
    for (const [wx, wz] of [
      [-1.22, axleZ],
      [1.22, axleZ],
      [-1.22, -axleZ],
      [1.22, -axleZ],
    ]) {
      const w = createWheel(truckWheelGeo, wx, 0.56, wz, 0.3, 0.45);
      wheels.push(w);
      group.add(w);
    }

    addContactShadow(group, 3.5, halfL * 2 + 1.1, textures);
    return {
      group,
      bodyMesh: body,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 1.38,
      halfLength: halfL + 0.2,
    };
  }

  // 3. SUZUKI BOLAN ("CARRY DABBA") MICROVAN
  if (kind === 'bolan') {
    const paintMaterial = createClearcoatPaint(colorHex || '#f8fafc', 0.22, 0.25);
    const vanProfile = createBeveledProfile(
      [
        [-1.78, 0.36],
        [1.76, 0.36],
        [1.82, 0.98],
        [1.58, 1.88],
        [-1.68, 1.88],
        [-1.78, 1.68],
      ],
      1.58,
      0.12,
    );
    const body = new THREE.Mesh(vanProfile, paintMaterial);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.64, 2.7), darkGlassMat);
    glass.position.set(0, 1.44, -0.05);
    group.add(glass);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.66, 0.1), darkGlassMat);
    frontGlass.position.set(0, 1.44, 1.72);
    frontGlass.rotation.x = -0.22;
    group.add(frontGlass);

    const fBump = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.2), bumperMat);
    fBump.position.set(0, 0.44, 1.85);
    const rBump = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.2), bumperMat);
    rBump.position.set(0, 0.44, -1.85);
    group.add(fBump, rBump);

    for (const sx of [-0.55, 0.55]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.1), headlightMat);
      hl.position.set(sx, 0.78, 1.82);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.1), brakeMat);
      bl.position.set(sx, 0.78, -1.8);
      group.add(bl);
      brakeLights.push(bl);
    }

    for (const [wx, wz] of [
      [-0.82, 1.15],
      [0.82, 1.15],
      [-0.82, -1.12],
      [0.82, -1.12],
    ]) {
      const w = createWheel(smallWheelGeo, wx, 0.32, wz, 0.18, 0.27);
      wheels.push(w);
      group.add(w);
    }

    addContactShadow(group, 2.2, 4.2, textures);
    return {
      group,
      bodyMesh: body,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 0.92,
      halfLength: 1.95,
    };
  }

  // 4. HONDA CD-70 MOTORBIKE (Iconic Karachi Motorcycle & Snatcher Bike!)
  if (kind === 'cd70') {
    const paintMaterial = createClearcoatPaint(colorHex || '#dc2626', 0.16, 0.65);

    // Sculpted glossy teardrop fuel tank
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 8, 16), paintMaterial);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.96, 0.18);
    tank.castShadow = true;
    group.add(tank);

    // Lower black engine block & tubular frame
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.56), bumperMat);
    engine.position.set(0, 0.56, 0.04);
    engine.castShadow = true;
    group.add(engine);

    // Long padded black seat
    const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.58, 6, 12), tireMat);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(0, 0.88, -0.34);
    group.add(seat);

    // Twin chrome front fork tubes
    const forkGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.85, 10);
    for (const fx of [-0.11, 0.11]) {
      const fork = new THREE.Mesh(forkGeo, chromeMat);
      fork.position.set(fx, 0.78, 0.62);
      fork.rotation.x = -0.32;
      group.add(fork);
    }

    // Handlebars & grips
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 10).rotateZ(Math.PI / 2), chromeMat);
    bar.position.set(0, 1.18, 0.52);
    group.add(bar);

    // Chrome exhaust silencer on right side
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.95, 12).rotateX(Math.PI / 2), chromeMat);
    exhaust.position.set(0.18, 0.42, -0.35);
    group.add(exhaust);

    // Round CD-70 headlight & square taillight
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16).rotateX(Math.PI / 2), headlightMat);
    hl.position.set(0, 1.02, 0.74);
    group.add(hl);

    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), brakeMat);
    bl.position.set(0, 0.84, -0.78);
    group.add(bl);
    brakeLights.push(bl);

    // Twin spoked wheels (front & rear)
    const wF = createWheel(bikeWheelGeo, 0, 0.36, 0.74, 0.2, 0.16);
    const wR = createWheel(bikeWheelGeo, 0, 0.36, -0.68, 0.2, 0.16);
    wheels.push(wF, wR);
    group.add(wF, wR);

    // Optional seated Karachi Mobile/Bike Snatcher rider in dark Shalwar Kameez!
    if (options?.withSnatcherRider) {
      const rider = createCharacterMesh('#18181b', textures, { isSnatcher: true });
      rider.group.position.set(0, 0.32, -0.18);
      rider.group.scale.set(0.86, 0.86, 0.86);
      rider.leftArm.rotation.x = -1.05;
      rider.rightArm.rotation.x = -1.05;
      group.add(rider.group);
    }

    addContactShadow(group, 1.15, 2.35, textures);
    return {
      group,
      bodyMesh: tank,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 0.55,
      halfLength: 1.15,
    };
  }

  // 5. BEDFORD JINGLE TRUCK (Smooth Beveled Cab + Truck Art Cargo + Taj Crown)
  if (kind === 'jingle_truck') {
    const paintMaterial = createClearcoatPaint(colorHex || '#046a38', 0.26, 0.4);
    const cargoMat = new THREE.MeshStandardMaterial({
      map: textures.truckArt,
      roughness: 0.4,
      metalness: 0.2,
    });
    const crownWoodMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.36,
      metalness: 0.45,
    });

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.55, 6.8), bumperMat);
    frame.position.set(0, 0.65, 0);
    frame.castShadow = true;
    group.add(frame);

    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.35, 4.4), cargoMat);
    cargo.position.set(0, 2.05, -0.95);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    group.add(cargo);

    // Smooth beveled Bedford nose & cab profile
    const cabProfile = createBeveledProfile(
      [
        [1.1, 0.78],
        [3.72, 0.78],
        [3.66, 1.72],
        [2.75, 1.85],
        [2.58, 2.65],
        [1.1, 2.65],
      ],
      2.4,
      0.14,
    );
    const cab = new THREE.Mesh(cabProfile, paintMaterial);
    cab.castShadow = true;
    group.add(cab);

    // Ornamental Taj / Wooden Crown above cab
    const taj = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.72, 1.25), crownWoodMat);
    taj.position.set(0, 2.98, 2.0);
    taj.castShadow = true;
    group.add(taj);

    const tajPeak = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.75, 8), crownWoodMat);
    tajPeak.position.set(0, 3.6, 2.0);
    group.add(tajPeak);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.72, 0.14), darkGlassMat);
    glass.position.set(0, 2.15, 2.75);
    glass.rotation.x = -0.18;
    group.add(glass);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.75, 0.14), chromeMat);
    grille.position.set(0, 1.28, 3.74);
    group.add(grille);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.42, 0.35), chromeMat);
    bumper.position.set(0, 0.62, 3.72);
    group.add(bumper);

    for (const sx of [-0.95, 0.95]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14).rotateX(Math.PI / 2), headlightMat);
      hl.position.set(sx, 1.15, 3.74);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.12), brakeMat);
      bl.position.set(sx, 0.9, -3.28);
      group.add(bl);
      brakeLights.push(bl);
    }

    for (const [wx, wz] of [
      [-1.32, 2.35],
      [1.32, 2.35],
      [-1.32, -1.85],
      [1.32, -1.85],
    ]) {
      const w = createWheel(truckWheelGeo, wx, 0.56, wz, 0.3, 0.45);
      wheels.push(w);
      group.add(w);
    }

    addContactShadow(group, 3.6, 7.8, textures);
    return {
      group,
      bodyMesh: cab,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 1.45,
      halfLength: 3.75,
    };
  }

  // 6. CHINGCHI AUTO-RICKSHAW (Smooth Curved Fairing & Yellow Canopy)
  if (kind === 'rickshaw') {
    const paintMaterial = createClearcoatPaint(colorHex || '#15803d', 0.25, 0.35);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.72,
      metalness: 0.05,
    });
    const ajrakTrim = new THREE.MeshStandardMaterial({
      map: textures.ajrak,
      roughness: 0.65,
      metalness: 0.05,
    });

    const rickProfile = createBeveledProfile(
      [
        [-1.45, 0.32],
        [1.55, 0.32],
        [1.72, 0.96],
        [1.22, 1.45],
        [0.85, 1.02],
        [-1.45, 1.02],
      ],
      1.54,
      0.1,
    );
    const body = new THREE.Mesh(rickProfile, paintMaterial);
    body.castShadow = true;
    group.add(body);

    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.78, 0.16), ajrakTrim);
    backPanel.position.set(0, 1.25, -1.4);
    group.add(backPanel);

    // Smooth curved yellow canopy roof
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 2.55, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
      canopyMat,
    );
    roof.scale.set(1, 0.28, 1);
    roof.position.set(0, 1.94, -0.05);
    roof.castShadow = true;
    group.add(roof);

    const strutGeo = new THREE.CylinderGeometry(0.038, 0.038, 1.05, 8);
    for (const [sx, sz] of [
      [-0.68, 1.0],
      [0.68, 1.0],
      [-0.68, -1.24],
      [0.68, -1.24],
    ]) {
      const strut = new THREE.Mesh(strutGeo, chromeMat);
      strut.position.set(sx, 1.45, sz);
      group.add(strut);
    }

    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.56, 0.08), darkGlassMat);
    wind.position.set(0, 1.62, 1.26);
    wind.rotation.x = -0.18;
    group.add(wind);

    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16).rotateX(Math.PI / 2), headlightMat);
    hl.position.set(0, 0.96, 1.74);
    group.add(hl);

    for (const sx of [-0.52, 0.52]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), brakeMat);
      bl.position.set(sx, 0.72, -1.48);
      group.add(bl);
      brakeLights.push(bl);
    }

    const wFront = createWheel(smallWheelGeo, 0, 0.32, 1.38, 0.18, 0.27);
    const wRL = createWheel(smallWheelGeo, -0.78, 0.32, -0.95, 0.18, 0.27);
    const wRR = createWheel(smallWheelGeo, 0.78, 0.32, -0.95, 0.18, 0.27);
    wheels.push(wFront, wRL, wRR);
    group.add(wFront, wRL, wRR);

    addContactShadow(group, 2.1, 3.6, textures);
    return {
      group,
      bodyMesh: body,
      wheels,
      brakeLights,
      paintMaterial,
      halfWidth: 0.9,
      halfLength: 1.78,
    };
  }

  // 7. SINDH POLICE HILUX/VIGO MOBILE CRUISER (Smooth Beveled Double-Cab Pickup)
  if (kind === 'sindh_police') {
    const paintMaterial = createClearcoatPaint('#0f1f3d', 0.22, 0.5);
    const whiteStripeMat = createClearcoatPaint('#f8fafc', 0.22, 0.2);

    const pickupProfile = createBeveledProfile(
      [
        [-2.48, 0.42],
        [2.48, 0.42],
        [2.54, 1.02],
        [1.56, 1.2],
        [1.15, 1.98],
        [-0.45, 1.98],
        [-0.55, 1.2],
        [-2.45, 1.2],
      ],
      2.08,
      0.12,
    );
    const chassis = new THREE.Mesh(pickupProfile, paintMaterial);
    chassis.castShadow = true;
    group.add(chassis);

    const sideWhite = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.52, 1.85), whiteStripeMat);
    sideWhite.position.set(0, 0.86, 0.48);
    group.add(sideWhite);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.62, 1.62), darkGlassMat);
    glass.position.set(0, 1.56, 0.38);
    group.add(glass);

    const barGeo = new THREE.CylinderGeometry(0.048, 0.048, 1.05, 10);
    for (const [bx, bz] of [
      [-0.86, -0.68],
      [0.86, -0.68],
      [-0.86, -2.18],
      [0.86, -2.18],
    ]) {
      const post = new THREE.Mesh(barGeo, bumperMat);
      post.position.set(bx, 1.62, bz);
      group.add(post);
    }
    const topRailL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.6), bumperMat);
    topRailL.position.set(-0.86, 2.12, -1.43);
    const topRailR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.6), bumperMat);
    topRailR.position.set(0.86, 2.12, -1.43);
    group.add(topRailL, topRailR);

    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.52, 0.24), bumperMat);
    bullbar.position.set(0, 0.78, 2.58);
    group.add(bullbar);

    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.32), bumperMat);
    barBase.position.set(0, 2.05, 0.45);
    group.add(barBase);

    const sirenRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.2, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.4,
        roughness: 0.15,
      }),
    );
    sirenRed.position.set(-0.34, 2.18, 0.45);
    const sirenBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.2, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x3b82f6,
        emissiveIntensity: 2.4,
        roughness: 0.15,
      }),
    );
    sirenBlue.position.set(0.34, 2.18, 0.45);
    group.add(sirenRed, sirenBlue);

    for (const sx of [-0.74, 0.74]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.1), headlightMat);
      hl.position.set(sx, 0.88, 2.52);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.1), brakeMat);
      bl.position.set(sx, 0.9, -2.5);
      group.add(bl);
      brakeLights.push(bl);
    }

    for (const [wx, wz] of [
      [-1.08, 1.5],
      [1.08, 1.5],
      [-1.08, -1.45],
      [1.08, -1.45],
    ]) {
      const w = createWheel(wheelGeo, wx, 0.44, wz);
      wheels.push(w);
      group.add(w);
    }

    addContactShadow(group, 2.8, 5.7, textures);
    return {
      group,
      bodyMesh: chassis,
      wheels,
      sirenRed,
      sirenBlue,
      brakeLights,
      paintMaterial,
      halfWidth: 1.15,
      halfLength: 2.58,
    };
  }

  // 8. SMOOTH BEVELED GTA-7 PASSENGER & SPORTS CARS (Indus GT, Civic Turbo RS, Mehran)
  const isGT = kind === 'indus_gt';
  const isHatch = kind === 'mehran';
  const wBody = isGT ? 2.12 : isHatch ? 1.72 : 1.98;
  const lBody = isGT ? 4.65 : isHatch ? 3.55 : 4.45;
  const halfL = lBody / 2;

  const paintMaterial = createClearcoatPaint(
    colorHex || (isGT ? '#059669' : '#f1f5f9'),
    isGT ? 0.14 : 0.2,
    isGT ? 0.78 : 0.48,
  );

  const carProfilePoints: Array<[number, number]> = isGT
    ? [
        [-halfL, 0.34],
        [halfL, 0.34],
        [halfL + 0.08, 0.72],
        [halfL - 0.75, 0.92],
        [0.42, 1.38],
        [-0.95, 1.36],
        [-halfL + 0.35, 0.96],
        [-halfL, 0.85],
      ]
    : isHatch
      ? [
          [-halfL, 0.32],
          [halfL, 0.32],
          [halfL + 0.04, 0.82],
          [halfL - 0.55, 0.96],
          [0.45, 1.54],
          [-halfL + 0.28, 1.54],
          [-halfL, 0.92],
        ]
      : [
          [-halfL, 0.35],
          [halfL, 0.35],
          [halfL + 0.06, 0.84],
          [halfL - 0.82, 0.98],
          [0.52, 1.52],
          [-0.92, 1.5],
          [-halfL + 0.42, 1.02],
          [-halfL, 0.9],
        ];

  const bodyGeo = createBeveledProfile(carProfilePoints, wBody, 0.14);
  const body = new THREE.Mesh(bodyGeo, paintMaterial);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Curved smoked greenhouse wrap
  const glassProfile: Array<[number, number]> = isGT
    ? [
        [-0.9, 0.95],
        [0.75, 0.95],
        [0.36, 1.34],
        [-0.86, 1.32],
      ]
    : isHatch
      ? [
          [-halfL + 0.36, 0.98],
          [0.92, 0.98],
          [0.44, 1.48],
          [-halfL + 0.32, 1.48],
        ]
      : [
          [-1.08, 1.0],
          [0.98, 1.0],
          [0.48, 1.46],
          [-0.86, 1.44],
        ];
  const glassMesh = new THREE.Mesh(
    createBeveledProfile(glassProfile, wBody * 0.92, 0.05),
    darkGlassMat,
  );
  group.add(glassMesh);

  // Sleek side mirrors
  for (const mx of [-wBody * 0.55, wBody * 0.55]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.18), paintMaterial);
    mirror.position.set(mx, 1.02, 0.65);
    group.add(mirror);
  }

  // Front & rear sculpted bumpers / diffuser
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(wBody + 0.04, 0.22, 0.22), bumperMat);
  fBump.position.set(0, 0.4, halfL + 0.03);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(wBody + 0.04, 0.22, 0.22), bumperMat);
  rBump.position.set(0, 0.4, -halfL - 0.03);
  group.add(fBump, rBump);

  if (isGT || kind === 'civic') {
    const wingH = isGT ? 0.34 : 0.16;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wBody * 0.96, 0.07, 0.32), bumperMat);
    wing.position.set(0, 0.96 + wingH, -halfL + 0.32);
    group.add(wing);
    if (isGT) {
      for (const sx of [-0.62, 0.62]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, wingH, 0.2), bumperMat);
        strut.position.set(sx, 0.96 + wingH / 2, -halfL + 0.32);
        group.add(strut);
      }
    }
  }

  for (const sx of [-wBody * 0.34, wBody * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), headlightMat);
    hl.position.set(sx, 0.68, halfL + 0.04);
    group.add(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.1), brakeMat);
    bl.position.set(sx, 0.72, -halfL - 0.04);
    group.add(bl);
    brakeLights.push(bl);
  }

  const wzOff = lBody * 0.32;
  const wxOff = wBody * 0.5;
  const wGeo = isHatch ? smallWheelGeo : wheelGeo;
  const wy = isHatch ? 0.32 : 0.42;
  for (const [wx, wz] of [
    [-wxOff, wzOff],
    [wxOff, wzOff],
    [-wxOff, -wzOff],
    [wxOff, -wzOff],
  ]) {
    const w = createWheel(wGeo, wx, wy, wz, isHatch ? 0.18 : 0.24, isHatch ? 0.27 : 0.37);
    wheels.push(w);
    group.add(w);
  }

  addContactShadow(group, wBody + 0.75, lBody + 0.75, textures);
  return {
    group,
    bodyMesh: body,
    wheels,
    brakeLights,
    paintMaterial,
    halfWidth: wBody / 2 + 0.12,
    halfLength: halfL + 0.15,
  };
}

export function createNameTagSprite(callsign: string, accentColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 23, 0.86)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 40, 8);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(callsign.slice(0, 18), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.8, 1);
  sprite.position.set(0, 2.85, 0);
  return sprite;
}

// Smooth Rounded GTA-Style Characters in Authentic Shalwar Kameez, Sindhi Ajrak & Sindhi Topi!
export function createCharacterMesh(
  accentColor: string,
  textures: ProceduralTextureSet,
  options?: {
    isPolice?: boolean;
    isRival?: boolean;
    isPlayer?: boolean;
    isSnatcher?: boolean;
    hasAjrak?: boolean;
    hasSindhiTopi?: boolean;
    callsign?: string;
  },
): CharacterMeshBundle {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc88f64, roughness: 0.65 });
  const kameezColor = options?.isPolice
    ? 0x1e3a5f
    : options?.isSnatcher
      ? 0x18181b
      : options?.isRival
        ? 0x881337
        : new THREE.Color(accentColor);

  const kameezMat = new THREE.MeshStandardMaterial({
    color: kameezColor,
    roughness: 0.68,
    metalness: 0.04,
  });

  // Authentic Pakistani Shalwar (matching or off-white/slate loose tapered trousers)
  const shalwarColor = options?.isPolice
    ? 0x0f172a
    : options?.isSnatcher
      ? 0x111827
      : options?.isPlayer
        ? 0xf1ede4
        : 0xe7e2d8;
  const shalwarMat = new THREE.MeshStandardMaterial({
    color: shalwarColor,
    roughness: 0.78,
  });

  const ajrakMat = new THREE.MeshStandardMaterial({
    map: textures.ajrak,
    roughness: 0.62,
  });
  const topiMat = new THREE.MeshStandardMaterial({
    map: textures.sindhiTopi,
    roughness: 0.55,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x2b1d14,
    roughness: 0.82,
  });

  // Smooth rounded Shalwar legs (pivoted at hip)
  const makeLeg = (x: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.84, 0);

    const trouser = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.54, 8, 14), shalwarMat);
    trouser.position.y = -0.36;
    trouser.castShadow = true;
    legPivot.add(trouser);

    // Peshawari chappal / sandal foot
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.14, 6, 10), shoeMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.set(0, -0.76, 0.05);
    legPivot.add(foot);

    return legPivot;
  };
  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  group.add(leftLeg, rightLeg);

  // Smooth Rounded Kameez Torso + Knee-Length Flowing Tunic Skirt!
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.44, 10, 18), kameezMat);
  torso.scale.set(1.15, 1, 0.76);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;
  group.add(torso);

  // Traditional Pakistani Kameez lower tunic skirt (flared cylinder down over thighs)
  if (!options?.isPolice) {
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.31, 0.52, 18),
      kameezMat,
    );
    skirt.scale.set(1.12, 1, 0.78);
    skirt.position.set(0, 0.86, 0);
    skirt.castShadow = true;
    group.add(skirt);
  }

  // Draped Sindhi Ajrak Shawl across shoulders & chest (for players & Sindhi citizens!)
  const wearAjrak = options?.isPlayer || options?.hasAjrak;
  if (wearAjrak) {
    const shoulderDrape = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.29, 0.24, 18),
      ajrakMat,
    );
    shoulderDrape.scale.set(1.14, 1, 0.82);
    shoulderDrape.position.set(0, 1.44, 0);
    group.add(shoulderDrape);

    // Hanging front & back Ajrak sash panels
    const frontSash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.05), ajrakMat);
    frontSash.position.set(-0.16, 1.12, 0.21);
    frontSash.rotation.z = 0.08;
    const backSash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.58, 0.05), ajrakMat);
    backSash.position.set(0.14, 1.14, -0.2);
    group.add(frontSash, backSash);
  }

  // Smooth rounded neck & head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 12), skinMat);
  neck.position.set(0, 1.6, 0);
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 16), skinMat);
  head.position.set(0, 1.77, 0);
  head.castShadow = true;
  group.add(head);

  // Sindhi Topi (traditional embroidered cap) OR Hair/Police Cap OR Snatcher Mask
  if (options?.isSnatcher) {
    // Black face bandana mask on Karachi mobile/bike snatchers
    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.198, 0.185, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.85 }),
    );
    mask.position.set(0, 1.71, 0.03);
    group.add(mask);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.65 }),
    );
    cap.position.set(0, 1.81, 0);
    group.add(cap);
  } else if (options?.hasSindhiTopi || options?.isPlayer) {
    // Traditional Sindhi Topi cylinder cap with classic arch silhouette!
    const topi = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.202, 0.14, 18), topiMat);
    topi.position.set(0, 1.92, 0);
    group.add(topi);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.202, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({
        color: options?.isPolice ? 0x0f172a : 0x18181b,
        roughness: 0.7,
      }),
    );
    hair.position.set(0, 1.8, -0.01);
    group.add(hair);
  }

  // Sunglasses
  if (options?.isPlayer || options?.isPolice || options?.isRival) {
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.06), darkGlassMat);
    shades.position.set(0, 1.79, 0.175);
    group.add(shades);
  }

  // Smooth rounded Kameez sleeves & hands
  const makeArm = (x: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(x, 1.48, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.42, 8, 12), kameezMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), skinMat);
    hand.position.y = -0.52;
    armPivot.add(hand);

    return armPivot;
  };
  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  group.add(leftArm, rightArm);

  // Distinct 3D Handheld Weapons attached to right hand (aligned along local -Y so raising arm points barrel straight forward!)
  const gunSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.24,
    metalness: 0.82,
  });
  const gunAccentMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });
  const woodStockMat = new THREE.MeshStandardMaterial({
    color: 0x9a4d1e,
    roughness: 0.6,
    metalness: 0.08,
  });

  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.03, -0.52, 0.04);
  weaponGroup.scale.setScalar(1.24);
  weaponGroup.visible = Boolean(
    options?.isPlayer || options?.isPolice || options?.isRival || options?.isSnatcher,
  );

  // 1) 9mm Pistol: metallic slide, silver tip, angled dark grip
  const pistolGroup = new THREE.Group();
  const pistolSlide = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.36, 0.11), gunSteelMat);
  pistolSlide.position.set(0, -0.14, 0.07);
  const pistolTip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.07), gunAccentMat);
  pistolTip.position.set(0, -0.34, 0.08);
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.17), bumperMat);
  pistolGrip.position.set(0, -0.02, -0.03);
  pistolGroup.add(pistolSlide, pistolTip, pistolGrip);

  // 2) MP5 Compact SMG: compact receiver, curved vertical mag, front grip, long suppressor/barrel
  const smgGroup = new THREE.Group();
  const smgBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.14), gunSteelMat);
  smgBody.position.set(0, -0.22, 0.08);
  const smgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 8), gunAccentMat);
  smgBarrel.position.set(0, -0.58, 0.09);
  const smgMag = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.09, 0.28), bumperMat);
  smgMag.position.set(0, -0.3, -0.08);
  smgMag.rotation.x = 0.18;
  const smgStock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.2, 0.12), bumperMat);
  smgStock.position.set(0, 0.11, 0.05);
  const smgGrip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.16), bumperMat);
  smgGrip.position.set(0, -0.04, -0.03);
  smgGroup.add(smgBody, smgBarrel, smgMag, smgStock, smgGrip);
  smgGroup.visible = false;

  // 3) Pump Shotgun: twin long steel tubes, warm wood pump forend & wood buttstock
  const shotgunGroup = new THREE.Group();
  const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.86, 10), gunSteelMat);
  sgBarrel.position.set(0, -0.42, 0.1);
  const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.7, 8), gunAccentMat);
  sgTube.position.set(0, -0.34, 0.055);
  const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.26, 0.11), woodStockMat);
  sgPump.position.set(0, -0.44, 0.045);
  const sgReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.13), gunSteelMat);
  sgReceiver.position.set(0, -0.08, 0.08);
  const sgStock = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.34, 0.15), woodStockMat);
  sgStock.position.set(0, 0.17, 0.04);
  shotgunGroup.add(sgBarrel, sgTube, sgPump, sgReceiver, sgStock);
  shotgunGroup.visible = false;

  // Bright golden-orange 3D Muzzle Flash at barrel tip
  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.19, 0),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.95,
    }),
  );
  muzzleFlash.position.set(0, -0.44, 0.09);
  muzzleFlash.visible = false;

  weaponGroup.add(pistolGroup, smgGroup, shotgunGroup, muzzleFlash);
  rightArm.add(weaponGroup);

  const weaponModels: Record<WeaponId, THREE.Group> = {
    pistol: pistolGroup,
    smg: smgGroup,
    shotgun: shotgunGroup,
  };

  addContactShadow(group, 1.15, 1.15, textures);

  let nameSprite: THREE.Sprite | undefined;
  if (options?.callsign) {
    nameSprite = createNameTagSprite(options.callsign, accentColor);
    group.add(nameSprite);
  }

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponMesh: weaponGroup,
    weaponModels,
    muzzleFlash,
    nameSprite,
  };
}

export function setCharacterWeapon(bundle: CharacterMeshBundle, weapon: WeaponId): void {
  bundle.weaponModels.pistol.visible = weapon === 'pistol';
  bundle.weaponModels.smg.visible = weapon === 'smg';
  bundle.weaponModels.shotgun.visible = weapon === 'shotgun';
  // Position muzzle flash right at the active barrel tip
  const tipY = weapon === 'shotgun' ? -0.9 : weapon === 'smg' ? -0.74 : -0.44;
  bundle.muzzleFlash.position.set(0, tipY, 0.09);
}

export function createSpeechBubbleSprite(
  text: string,
  tone: 'danger' | 'warn' = 'warn',
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const accent = tone === 'danger' ? '#ef4444' : '#f59e0b';
  ctx.fillStyle = 'rgba(11, 15, 25, 0.92)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;

  // Cross-browser rounded speech bubble body
  const bx = 16;
  const by = 12;
  const bw = 480;
  const bh = 78;
  const r = 16;
  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.lineTo(bx + bw - r, by);
  ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
  ctx.lineTo(bx + bw, by + bh - r);
  ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
  ctx.lineTo(bx + r, by + bh);
  ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
  ctx.lineTo(bx, by + r);
  ctx.quadraticCurveTo(bx, by, bx + r, by);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pointer tail
  ctx.beginPath();
  ctx.moveTo(240, 90);
  ctx.lineTo(256, 114);
  ctx.lineTo(272, 90);
  ctx.closePath();
  ctx.fillStyle = 'rgba(11, 15, 25, 0.92)';
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const clipped = text.length > 34 ? `${text.slice(0, 33)}…` : text;
  ctx.fillText(clipped, 256, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.4, 0.85, 1);
  sprite.position.set(0, 2.65, 0);
  return sprite;
}
