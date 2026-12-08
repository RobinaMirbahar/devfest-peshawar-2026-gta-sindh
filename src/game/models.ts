import * as THREE from 'three';
import type { VehicleKind } from '../types/game';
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
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  weaponMesh: THREE.Mesh;
  nameSprite?: THREE.Sprite;
}

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 14);
wheelGeo.rotateZ(Math.PI / 2);
const truckWheelGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.42, 14);
truckWheelGeo.rotateZ(Math.PI / 2);
const smallWheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
smallWheelGeo.rotateZ(Math.PI / 2);

const tireMat = new THREE.MeshStandardMaterial({
  color: 0x16181f,
  roughness: 0.9,
  metalness: 0.05,
});
const alloyMat = new THREE.MeshStandardMaterial({
  color: 0xd1d5db,
  roughness: 0.22,
  metalness: 0.88,
});
const darkGlassMat = new THREE.MeshStandardMaterial({
  color: 0x111827,
  roughness: 0.12,
  metalness: 0.82,
});
const chromeMat = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.15,
  metalness: 0.92,
});
const bumperMat = new THREE.MeshStandardMaterial({
  color: 0x1f2937,
  roughness: 0.72,
  metalness: 0.2,
});
const headlightMat = new THREE.MeshStandardMaterial({
  color: 0xfef9c3,
  emissive: 0xfef08a,
  emissiveIntensity: 1.5,
  roughness: 0.2,
});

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

function createWheel(geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.Mesh {
  const wheel = new THREE.Mesh(geo, tireMat);
  wheel.position.set(x, y, z);
  wheel.castShadow = true;

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.37, 10).rotateZ(Math.PI / 2),
    alloyMat,
  );
  wheel.add(hub);
  return wheel;
}

export function createVehicleMesh(
  kind: VehicleKind,
  colorHex: string,
  textures: ProceduralTextureSet,
): VehicleMeshBundle {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const brakeLights: THREE.Mesh[] = [];

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  if (kind === 'jingle_truck') {
    // Iconic Pakistani Bedford Truck Art "Jingle Truck" (10+ parts)
    const paintMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex || '#046a38'),
      roughness: 0.38,
      metalness: 0.35,
    });
    const cargoMat = new THREE.MeshStandardMaterial({
      map: textures.truckArt,
      roughness: 0.45,
      metalness: 0.18,
    });
    const crownWoodMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.42,
      metalness: 0.35,
    });

    // Lower steel chassis frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.55, 6.8), bumperMat);
    frame.position.set(0, 0.65, 0);
    frame.castShadow = true;
    group.add(frame);

    // Ornate Truck Art Cargo Box
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.35, 4.4), cargoMat);
    cargo.position.set(0, 2.05, -0.95);
    cargo.castShadow = true;
    cargo.receiveShadow = true;
    group.add(cargo);

    // Front Cab & Nose Hood
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.85, 1.75), paintMaterial);
    cab.position.set(0, 1.72, 1.95);
    cab.castShadow = true;
    group.add(cab);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.05, 1.25), paintMaterial);
    hood.position.set(0, 1.32, 3.1);
    hood.castShadow = true;
    group.add(hood);

    // Ornamental Taj / Wooden Crown above cab (signature Pakistani Truck Art silhouette!)
    const taj = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 1.25), crownWoodMat);
    taj.position.set(0, 2.95, 2.15);
    taj.castShadow = true;
    group.add(taj);

    const tajPeak = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.7, 4), crownWoodMat);
    tajPeak.position.set(0, 3.55, 2.15);
    tajPeak.rotation.y = Math.PI / 4;
    group.add(tajPeak);

    // Windshield
    const glass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 0.15), darkGlassMat);
    glass.position.set(0, 2.0, 2.82);
    group.add(glass);

    // Chrome Grille & Hanging Bumper Trim
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.75, 0.12), chromeMat);
    grille.position.set(0, 1.28, 3.74);
    group.add(grille);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.42, 0.35), chromeMat);
    bumper.position.set(0, 0.62, 3.7);
    group.add(bumper);

    // Headlights & Taillights
    for (const sx of [-0.95, 0.95]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.12), headlightMat);
      hl.position.set(sx, 1.15, 3.73);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.12), brakeMat);
      bl.position.set(sx, 0.9, -3.28);
      group.add(bl);
      brakeLights.push(bl);
    }

    const wheelPositions: Array<[number, number, number]> = [
      [-1.32, 0.56, 2.35],
      [1.32, 0.56, 2.35],
      [-1.32, 0.56, -1.85],
      [1.32, 0.56, -1.85],
    ];
    for (const [wx, wy, wz] of wheelPositions) {
      const w = createWheel(truckWheelGeo, wx, wy, wz);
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

  if (kind === 'rickshaw') {
    // Iconic Pakistani Chingchi / Yellow-Green Auto-Rickshaw (3-wheeler!)
    const paintMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex || '#15803d'),
      roughness: 0.35,
      metalness: 0.3,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.78,
      metalness: 0.05,
    });
    const ajrakTrim = new THREE.MeshStandardMaterial({
      map: textures.ajrak,
      roughness: 0.65,
      metalness: 0.05,
    });

    // Lower tub hull
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 2.85), paintMaterial);
    body.position.set(0, 0.68, -0.05);
    body.castShadow = true;
    group.add(body);

    // Curved front nose fairing
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.08, 0.72), paintMaterial);
    nose.position.set(0, 0.92, 1.38);
    nose.castShadow = true;
    group.add(nose);

    // Ajrak decorative back panel
    const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.78, 0.16), ajrakTrim);
    backPanel.position.set(0, 1.25, -1.42);
    group.add(backPanel);

    // Yellow canvas roof canopy & 4 support struts
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.24, 2.55), canopyMat);
    roof.position.set(0, 1.98, -0.05);
    roof.castShadow = true;
    group.add(roof);

    const strutGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6);
    for (const [sx, sz] of [
      [-0.68, 1.05],
      [0.68, 1.05],
      [-0.68, -1.25],
      [0.68, -1.25],
    ]) {
      const strut = new THREE.Mesh(strutGeo, chromeMat);
      strut.position.set(sx, 1.45, sz);
      group.add(strut);
    }

    // Windshield & center round headlamp
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 0.08), darkGlassMat);
    wind.position.set(0, 1.6, 1.32);
    group.add(wind);

    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12).rotateX(Math.PI / 2), headlightMat);
    hl.position.set(0, 0.98, 1.76);
    group.add(hl);

    for (const sx of [-0.52, 0.52]) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), brakeMat);
      bl.position.set(sx, 0.72, -1.5);
      group.add(bl);
      brakeLights.push(bl);
    }

    // Authentic 3 wheels (1 front center, 2 rear)
    const wFront = createWheel(smallWheelGeo, 0, 0.32, 1.42);
    const wRL = createWheel(smallWheelGeo, -0.78, 0.32, -0.95);
    const wRR = createWheel(smallWheelGeo, 0.78, 0.32, -0.95);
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

  if (kind === 'sindh_police') {
    // Authentic Sindh Police Mobile Pickup Cruiser (Navy + White + Roll Cage + Siren)
    const paintMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f1f3d,
      roughness: 0.34,
      metalness: 0.45,
    });
    const whiteStripeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
      metalness: 0.2,
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.82, 4.95), paintMaterial);
    chassis.position.set(0, 0.78, 0);
    chassis.castShadow = true;
    group.add(chassis);

    // Crisp white Sindh Police side door panels
    const sideWhite = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.56, 2.05), whiteStripeMat);
    sideWhite.position.set(0, 0.82, 0.55);
    group.add(sideWhite);

    // Cab & tinted glass
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.86, 1.95), whiteStripeMat);
    cab.position.set(0, 1.56, 0.55);
    cab.castShadow = true;
    group.add(cab);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.62, 2.02), darkGlassMat);
    glass.position.set(0, 1.56, 0.55);
    group.add(glass);

    // Rear Patrol Roll-Cage Bars
    const barGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6);
    for (const [bx, bz] of [
      [-0.86, -0.6],
      [0.86, -0.6],
      [-0.86, -2.15],
      [0.86, -2.15],
    ]) {
      const post = new THREE.Mesh(barGeo, bumperMat);
      post.position.set(bx, 1.58, bz);
      group.add(post);
    }
    const topRailL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.65), bumperMat);
    topRailL.position.set(-0.86, 2.1, -1.38);
    const topRailR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.65), bumperMat);
    topRailR.position.set(0.86, 2.1, -1.38);
    group.add(topRailL, topRailR);

    // Heavy front steel bullbar
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.55, 0.25), bumperMat);
    bullbar.position.set(0, 0.78, 2.58);
    group.add(bullbar);

    // Rooftop Red/Blue Flashing Lightbar
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.34), bumperMat);
    barBase.position.set(0, 2.05, 0.6);
    group.add(barBase);

    const sirenRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const sirenBlueMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.3), sirenRedMat);
    sirenRed.position.set(-0.34, 2.18, 0.6);
    const sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.3), sirenBlueMat);
    sirenBlue.position.set(0.34, 2.18, 0.6);
    group.add(sirenRed, sirenBlue);

    for (const sx of [-0.76, 0.76]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.1), headlightMat);
      hl.position.set(sx, 0.9, 2.48);
      group.add(hl);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.1), brakeMat);
      bl.position.set(sx, 0.9, -2.48);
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

  // Passenger & Sports cars: indus_gt, civic, mehran
  const isGT = kind === 'indus_gt';
  const isHatch = kind === 'mehran';
  const wBody = isGT ? 2.15 : isHatch ? 1.75 : 1.98;
  const lBody = isGT ? 4.65 : isHatch ? 3.55 : 4.45;
  const hBody = isGT ? 0.62 : isHatch ? 0.68 : 0.68;

  const paintMaterial = isGT
    ? new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(colorHex || '#059669'),
        roughness: 0.24,
        metalness: 0.72,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
      })
    : new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex || '#f1f5f9'),
        roughness: 0.32,
        metalness: 0.42,
      });

  const body = new THREE.Mesh(new THREE.BoxGeometry(wBody, hBody, lBody), paintMaterial);
  body.position.set(0, 0.64, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Cabin greenhouse
  const cabLen = isHatch ? lBody * 0.62 : isGT ? lBody * 0.44 : lBody * 0.5;
  const cabH = isGT ? 0.56 : 0.7;
  const cabZ = isHatch ? -0.25 : isGT ? -0.18 : -0.1;

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(wBody * 0.84, cabH, cabLen),
    paintMaterial,
  );
  cabin.position.set(0, 0.64 + hBody / 2 + cabH / 2 - 0.04, cabZ);
  cabin.castShadow = true;
  group.add(cabin);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(wBody * 0.86, cabH * 0.74, cabLen * 0.92),
    darkGlassMat,
  );
  glass.position.set(0, cabin.position.y + 0.02, cabZ);
  group.add(glass);

  // Front & rear bumpers
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(wBody + 0.06, 0.28, 0.24), bumperMat);
  fBump.position.set(0, 0.44, lBody / 2 + 0.04);
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(wBody + 0.06, 0.28, 0.24), bumperMat);
  rBump.position.set(0, 0.44, -lBody / 2 - 0.04);
  group.add(fBump, rBump);

  // GT Spoiler & twin exhausts
  if (isGT || kind === 'civic') {
    const wingH = isGT ? 0.42 : 0.16;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(wBody * 0.96, 0.08, 0.36), bumperMat);
    wing.position.set(0, 0.64 + hBody / 2 + wingH, -lBody / 2 + 0.35);
    group.add(wing);
    if (isGT) {
      for (const sx of [-0.65, 0.65]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, wingH, 0.22), bumperMat);
        strut.position.set(sx, 0.64 + hBody / 2 + wingH / 2, -lBody / 2 + 0.35);
        group.add(strut);
      }
    }
  }

  for (const sx of [-wBody * 0.34, wBody * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.1), headlightMat);
    hl.position.set(sx, 0.68, lBody / 2 + 0.02);
    group.add(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.1), brakeMat);
    bl.position.set(sx, 0.68, -lBody / 2 - 0.02);
    group.add(bl);
    brakeLights.push(bl);
  }

  const wzOff = lBody * 0.32;
  const wxOff = wBody * 0.51;
  const wGeo = isHatch ? smallWheelGeo : wheelGeo;
  const wy = isHatch ? 0.32 : 0.42;
  for (const [wx, wz] of [
    [-wxOff, wzOff],
    [wxOff, wzOff],
    [-wxOff, -wzOff],
    [wxOff, -wzOff],
  ]) {
    const w = createWheel(wGeo, wx, wy, wz);
    wheels.push(w);
    group.add(w);
  }

  addContactShadow(group, wBody + 0.7, lBody + 0.7, textures);
  return {
    group,
    bodyMesh: body,
    wheels,
    brakeLights,
    paintMaterial,
    halfWidth: wBody / 2 + 0.12,
    halfLength: lBody / 2 + 0.15,
  };
}

export function createNameTagSprite(callsign: string, accentColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 23, 0.85)';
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

export function createCharacterMesh(
  accentColor: string,
  textures: ProceduralTextureSet,
  options?: { isPolice?: boolean; isRival?: boolean; isPlayer?: boolean; callsign?: string },
): CharacterMeshBundle {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68e62, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: options?.isPolice
      ? 0x1e3a5f
      : options?.isRival
        ? 0x991b1b
        : new THREE.Color(accentColor),
    roughness: 0.72,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: options?.isPolice ? 0x0f172a : 0x1f2937,
    roughness: 0.85,
  });
  const ajrakScarfMat = new THREE.MeshStandardMaterial({
    map: textures.ajrak,
    roughness: 0.7,
  });

  // Legs (pivoted near hip)
  const legGeo = new THREE.BoxGeometry(0.24, 0.78, 0.24);
  legGeo.translate(0, -0.39, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.15, 0.78, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.15, 0.78, 0);
  rightLeg.castShadow = true;
  group.add(leftLeg, rightLeg);

  // Torso (kurta / jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.34), shirtMat);
  torso.position.set(0, 1.15, 0);
  torso.castShadow = true;
  group.add(torso);

  // Sindhi Ajrak shoulder drape for players!
  if (options?.isPlayer) {
    const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.22, 0.38), ajrakScarfMat);
    scarf.position.set(0, 1.44, 0);
    group.add(scarf);
  }

  // Head + Hair/Cap + Sunglasses
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  group.add(head);

  const capMat = new THREE.MeshStandardMaterial({
    color: options?.isPolice ? 0x0f172a : 0x18181b,
    roughness: 0.6,
  });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.14, 0.4), capMat);
  cap.position.set(0, 1.92, 0.02);
  group.add(cap);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.06), darkGlassMat);
  shades.position.set(0, 1.74, 0.18);
  group.add(shades);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.18, 0.66, 0.18);
  armGeo.translate(0, -0.33, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.38, 1.48, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.38, 1.48, 0);
  rightArm.castShadow = true;
  group.add(leftArm, rightArm);

  // Handheld weapon attached to right arm
  const weaponMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.14, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.8 }),
  );
  weaponMesh.position.set(0, -0.52, 0.28);
  weaponMesh.visible = Boolean(options?.isPlayer || options?.isPolice || options?.isRival);
  rightArm.add(weaponMesh);

  addContactShadow(group, 1.15, 1.15, textures);

  let nameSprite: THREE.Sprite | undefined;
  if (options?.callsign) {
    nameSprite = createNameTagSprite(options.callsign, accentColor);
    group.add(nameSprite);
  }

  return { group, leftLeg, rightLeg, leftArm, rightArm, weaponMesh, nameSprite };
}
