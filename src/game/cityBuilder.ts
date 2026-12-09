import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import {
  KARACHI_SIGNAL_INTERSECTIONS,
  type IntersectionLightState,
  type SignalColor,
} from './trafficSignals';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface StuntRamp {
  x: number;
  z: number;
  width: number;
  length: number;
  maxHeight: number;
  dirZ: number;
}

export interface CityBuildResult {
  group: THREE.Group;
  colliders: BoxCollider[];
  roadCoords: number[];
  workshopPos: THREE.Vector3;
  stuntRamp: StuntRamp;
  oceanMesh: THREE.Mesh;
  beaconLights: THREE.Mesh[];
  updateTrafficSignals: (states: IntersectionLightState[]) => void;
  dispose: () => void;
}

export const ROAD_COORDS = [-120, -60, 0, 60, 120];
export const ROAD_WIDTH = 14;
export const WORLD_PLAY_LIMIT = 152;

export function getDistrictName(x: number, z: number): string {
  if (x < -62 && z < -62) return 'Peshawar · Qissa Khwani & Bala Hisar';
  if (x < -62 && z < -30) return 'Peshawar · Bab-e-Khyber Gate';
  if (z > 122) return 'Clifton Seaview Beach';
  if (Math.hypot(x, z - 60) < 28) return 'Teen Talwar · Clifton';
  if (x > 75 && z > 45) return 'Keamari Harbor & Docks';
  if (x < -5 && z < -5 && x > -58 && z > -58) return 'Mazar-e-Quaid & Numaish';
  if (x > 2 && z < -2 && x < 60 && z > -60) return 'Saddar & Empress Market';
  if (x < -45 && Math.abs(z) < 24) return 'Green Line / Zu BRT Station';
  if (x < 0 && z > 0 && x > -60 && z < 60) return 'Ustad Auto Quarter';
  if (Math.abs(x) < 16 || Math.abs(z) < 16) return 'Shahrah-e-Faisal · GT Road';
  if (x > 60) return 'Defence Phase 8';
  return 'Sindh & Peshawar Metro';
}

function createRoundedBoxGeometry(w: number, h: number, d: number, r = 0.75): THREE.BufferGeometry {
  const rr = Math.min(r, w * 0.25, d * 0.25);
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  shape.moveTo(-hw + rr, -hd);
  shape.lineTo(hw - rr, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  shape.lineTo(hw, hd - rr);
  shape.quadraticCurveTo(hw, hd, hw - rr, hd);
  shape.lineTo(-hw + rr, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  shape.lineTo(-hw, -hd + rr);
  shape.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelThickness: 0.22,
    bevelSize: 0.22,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildSindhCity(textures: ProceduralTextureSet): CityBuildResult {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const beaconLights: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Vast Arabian Sea ocean
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(1600, 1600, 32, 32));
  const oceanMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e6b7c,
      roughness: 0.16,
      metalness: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(80, -0.42, 80);
  oceanMesh.receiveShadow = true;
  group.add(oceanMesh);

  // 2. Mainland terrain base + sandy Clifton Beach shoreline
  const beachGeo = trackGeo(new THREE.BoxGeometry(360, 0.5, 360));
  const beachMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd9bc8c, roughness: 0.92, metalness: 0.0 }),
  );
  const beachBase = new THREE.Mesh(beachGeo, beachMat);
  beachBase.position.set(-18, -0.26, -18);
  beachBase.receiveShadow = true;
  group.add(beachBase);

  const deckGeo = trackGeo(new THREE.BoxGeometry(282, 0.24, 282));
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b3f4a, roughness: 0.86, metalness: 0.05 }),
  );
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, -0.12, 0);
  deck.receiveShadow = true;
  group.add(deck);

  // Distant smooth Kirthar foothills
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa68966, roughness: 0.95, metalness: 0.0 }),
  );
  const hillSpecs = [
    [-250, -230, 88, 36],
    [-120, -265, 98, 42],
    [40, -270, 92, 32],
    [-275, -90, 82, 30],
    [-270, 60, 78, 24],
  ];
  for (const [hx, hz, radius, height] of hillSpecs) {
    const hillGeo = trackGeo(new THREE.ConeGeometry(radius, height, 18));
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(hx, height / 2 - 1, hz);
    group.add(hill);
  }

  // 3. Paved Karachi asphalt avenues
  const roadMatNS = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.road.clone(),
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  roadMatNS.map!.wrapS = THREE.RepeatWrapping;
  roadMatNS.map!.wrapT = THREE.RepeatWrapping;
  roadMatNS.map!.repeat.set(1, 20);
  roadMatNS.map!.colorSpace = THREE.SRGBColorSpace;

  const roadMatEW = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.road.clone(),
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  roadMatEW.map!.wrapS = THREE.RepeatWrapping;
  roadMatEW.map!.wrapT = THREE.RepeatWrapping;
  roadMatEW.map!.repeat.set(1, 20);
  roadMatEW.map!.colorSpace = THREE.SRGBColorSpace;

  const roadStripGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH, 272));
  const interGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4));
  const interMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.84, metalness: 0.05 }),
  );

  for (const coord of ROAD_COORDS) {
    const ns = new THREE.Mesh(roadStripGeo, roadMatNS);
    ns.rotation.x = -Math.PI / 2;
    ns.position.set(coord, 0.025, 0);
    ns.receiveShadow = true;
    group.add(ns);

    const ew = new THREE.Mesh(roadStripGeo, roadMatEW);
    ew.rotation.x = -Math.PI / 2;
    ew.rotation.z = Math.PI / 2;
    ew.position.set(0, 0.022, coord);
    ew.receiveShadow = true;
    group.add(ew);
  }

  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const box = new THREE.Mesh(interGeo, interMat);
      box.rotation.x = -Math.PI / 2;
      box.position.set(rx, 0.032, rz);
      box.receiveShadow = true;
      group.add(box);
    }
  }

  // 4. Shared Smooth PBR Materials
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.86, metalness: 0.02 }),
  );
  const ajrakTileMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.ajrak, roughness: 0.62, metalness: 0.05 }),
  );
  const sandstoneMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sandstoneFacade, roughness: 0.72, metalness: 0.06 }),
  );
  const modernMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: textures.modernFacade,
      roughness: 0.22,
      metalness: 0.55,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
    }),
  );
  const coastalMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.coastalFacade, roughness: 0.68, metalness: 0.1 }),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.18 }),
  );
  const marbleMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf6f3ec,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.55,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.22, metalness: 0.9 }),
  );
  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.88, metalness: 0.0 }),
  );
  const awningCrimson = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b222a, roughness: 0.7, metalness: 0.05 }),
  );
  const awningEmerald = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x046a38, roughness: 0.65, metalness: 0.1 }),
  );
  const glowingGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    }),
  );

  // Smooth Rounded GTA-7 Architectural Building Builder
  const addCompositeBuilding = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    style: 'sandstone' | 'modern' | 'coastal',
    hasAjrakAwning = false,
  ) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(cx, 0.12, cz);

    const facadeMat =
      style === 'sandstone' ? sandstoneMat : style === 'modern' ? modernMat : coastalMat;

    // Smooth beveled plinth
    const plinth = new THREE.Mesh(
      trackGeo(createRoundedBoxGeometry(w + 0.6, 2.3, d + 0.6, 1.1)),
      style === 'modern' ? roofMat : sandstoneMat,
    );
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    // Smooth rounded tower shaft (no harsh 90-degree edges!)
    const shaft = new THREE.Mesh(
      trackGeo(createRoundedBoxGeometry(w, h, d, style === 'modern' ? 1.8 : 0.9)),
      facadeMat,
    );
    shaft.position.y = 2.2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    bGroup.add(shaft);

    // Smooth curved balcony slabs every 7m for GTA-grade depth
    if (style === 'coastal' || style === 'modern') {
      const slabGeo = trackGeo(createRoundedBoxGeometry(w + 0.7, 0.28, d + 0.7, 1.4));
      for (let ly = 6.5; ly < h + 1; ly += 7) {
        const slab = new THREE.Mesh(slabGeo, marbleMat);
        slab.position.y = ly;
        bGroup.add(slab);
      }
    }

    // Parapet crown & rooftop cupola/water tank
    const crown = new THREE.Mesh(
      trackGeo(createRoundedBoxGeometry(w + 0.4, 0.75, d + 0.4, 1.0)),
      roofMat,
    );
    crown.position.y = h + 2.15;
    bGroup.add(crown);

    if (style === 'sandstone') {
      const miniDome = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(Math.min(w, d) * 0.22, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)),
        marbleMat,
      );
      miniDome.position.set(0, h + 2.85, 0);
      bGroup.add(miniDome);
    } else {
      const tank = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(w * 0.14, w * 0.14, 2.2, 16)),
        roofMat,
      );
      tank.position.set(w * 0.16, h + 3.8, -d * 0.14);
      bGroup.add(tank);
    }

    if (hasAjrakAwning) {
      const awning = new THREE.Mesh(
        trackGeo(createRoundedBoxGeometry(w + 2.1, 0.32, d + 2.1, 1.1)),
        ajrakTileMat,
      );
      awning.position.y = 3.0;
      bGroup.add(awning);
    }

    group.add(bGroup);
    colliders.push({
      minX: cx - w / 2 - 0.55,
      maxX: cx + w / 2 + 0.55,
      minZ: cz - d / 2 - 0.55,
      maxZ: cz + d / 2 + 0.55,
      height: h + 2.8,
    });
  };

  // 5. Build all 16 Karachi City Blocks
  const blockCenters = [-90, -30, 30, 90];
  const sidewalkGeo = trackGeo(createRoundedBoxGeometry(43.5, 0.16, 43.5, 2.2));
  const workshopPos = new THREE.Vector3(-30, 0, 30);

  for (let bx = 0; bx < 4; bx++) {
    for (let bz = 0; bz < 4; bz++) {
      const cx = blockCenters[bx];
      const cz = blockCenters[bz];

      const pad = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      pad.position.set(cx, 0.0, cz);
      pad.receiveShadow = true;
      group.add(pad);

      // SPECIAL LANDMARK 0: Peshawar Qissa Khwani Bazaar & Bala Hisar Brick Citadel (-90, -90)
      if (bx === 0 && bz === 0) {
        const brickMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xa45a3d, roughness: 0.78, metalness: 0.06 }),
        );
        const fortGroup = new THREE.Group();
        fortGroup.position.set(cx, 0.16, cz);

        const fortBase = new THREE.Mesh(
          trackGeo(createRoundedBoxGeometry(24, 7.5, 22, 1.4)),
          brickMat,
        );
        fortBase.castShadow = true;
        fortBase.receiveShadow = true;
        fortGroup.add(fortBase);

        const upperCitadel = new THREE.Mesh(
          trackGeo(createRoundedBoxGeometry(15, 6.2, 14, 1.2)),
          sandstoneMat,
        );
        upperCitadel.position.y = 7.4;
        upperCitadel.castShadow = true;
        fortGroup.add(upperCitadel);

        // 4 Rounded Bala Hisar corner bastions
        const bastionGeo = trackGeo(new THREE.CylinderGeometry(2.6, 3.0, 9.4, 20));
        for (const [ox, oz] of [
          [-11.5, -10.5],
          [11.5, -10.5],
          [-11.5, 10.5],
          [11.5, 10.5],
        ]) {
          const b = new THREE.Mesh(bastionGeo, brickMat);
          b.position.set(ox, 4.7, oz);
          b.castShadow = true;
          fortGroup.add(b);
        }

        // Qissa Khwani Kahwa & Chapli Kabab corner pavilion
        const kahwaRoof = new THREE.Mesh(
          trackGeo(createRoundedBoxGeometry(9.5, 0.45, 6.5, 0.7)),
          awningCrimson,
        );
        kahwaRoof.position.set(12, 3.4, 14);
        fortGroup.add(kahwaRoof);

        group.add(fortGroup);
        colliders.push({
          minX: cx - 12.4,
          maxX: cx + 12.4,
          minZ: cz - 11.4,
          maxZ: cz + 11.4,
          height: 14,
        });
        for (const [ox, oz] of [
          [-11.5, -10.5],
          [11.5, -10.5],
          [-11.5, 10.5],
          [11.5, 10.5],
        ]) {
          colliders.push({
            minX: cx + ox - 3.0,
            maxX: cx + ox + 3.0,
            minZ: cz + oz - 3.0,
            maxZ: cz + oz + 3.0,
            height: 9.5,
          });
        }
        continue;
      }

      // SPECIAL LANDMARK 1: Smooth White Marble Mazar-e-Quaid (-30, -30)
      if (bx === 1 && bz === 1) {
        const lawn = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(39, 0.14, 39, 1.8)), lawnMat);
        lawn.position.set(cx, 0.12, cz);
        lawn.receiveShadow = true;
        group.add(lawn);

        const walkway = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7, 0.18, 39)), ajrakTileMat);
        walkway.position.set(cx, 0.14, cz);
        group.add(walkway);

        const mazarGroup = new THREE.Group();
        mazarGroup.position.set(cx, 0.18, cz);

        const base1 = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(20, 1.4, 20, 1.2)), marbleMat);
        base1.castShadow = true;
        base1.receiveShadow = true;
        mazarGroup.add(base1);

        const chamber = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(13.5, 8.2, 13.5, 1.0)), marbleMat);
        chamber.position.y = 1.4;
        chamber.castShadow = true;
        mazarGroup.add(chamber);

        const archMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.2 }),
        );
        const archNS = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 2.2, 13.8, 20).rotateX(Math.PI / 2)), archMat);
        archNS.position.y = 5.4;
        mazarGroup.add(archNS);
        const archEW = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.2, 2.2, 13.8, 20).rotateZ(Math.PI / 2)), archMat);
        archEW.position.y = 5.4;
        mazarGroup.add(archEW);

        // Smooth 32-segment white marble dome + golden finial
        const dome = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(6.3, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.56)),
          marbleMat,
        );
        dome.position.y = 9.4;
        dome.castShadow = true;
        mazarGroup.add(dome);

        const finial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.34, 3.4, 16)), brassMat);
        finial.position.y = 16.8;
        mazarGroup.add(finial);

        group.add(mazarGroup);
        colliders.push({
          minX: cx - 10,
          maxX: cx + 10,
          minZ: cz - 10,
          maxZ: cz + 10,
          height: 17,
        });
        continue;
      }

      // SPECIAL LANDMARK 2: Saddar Empress Market Clock Tower & Burns Road Food Plaza (30, -30)
      if (bx === 2 && bz === 1) {
        const plaza = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(39, 0.14, 39, 1.8)), ajrakTileMat);
        plaza.position.set(cx, 0.12, cz);
        plaza.receiveShadow = true;
        group.add(plaza);

        const towerGroup = new THREE.Group();
        towerGroup.position.set(cx, 0.18, cz);

        const baseHall = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(18, 6, 12, 1.2)), sandstoneMat);
        baseHall.castShadow = true;
        towerGroup.add(baseHall);

        const shaft = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(6.8, 21, 6.8, 0.8)), sandstoneMat);
        shaft.position.y = 5.8;
        shaft.castShadow = true;
        towerGroup.add(shaft);

        // Smooth circular glowing clock faces on all 4 sides
        const clockGeo = trackGeo(new THREE.CylinderGeometry(1.9, 1.9, 7.2, 24));
        const clockNS = new THREE.Mesh(clockGeo, glowingGoldMat);
        clockNS.rotation.x = Math.PI / 2;
        clockNS.position.y = 22;
        const clockEW = new THREE.Mesh(clockGeo, glowingGoldMat);
        clockEW.rotation.z = Math.PI / 2;
        clockEW.position.y = 22;
        towerGroup.add(clockNS, clockEW);

        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.6, 8.8, 12)), awningCrimson);
        spire.position.y = 30.8;
        towerGroup.add(spire);

        // Burns Road Biryani & Chai Dhaba Stall
        const dhabaRoof = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(9, 0.4, 6, 0.6)), awningEmerald);
        dhabaRoof.position.set(11, 3.2, 12);
        towerGroup.add(dhabaRoof);
        const dhabaCounter = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(5, 1.1, 2, 0.3)), ajrakTileMat);
        dhabaCounter.position.set(11, 0.1, 12);
        towerGroup.add(dhabaCounter);

        group.add(towerGroup);
        colliders.push({
          minX: cx - 9.3,
          maxX: cx + 9.3,
          minZ: cz - 6.3,
          maxZ: cz + 6.3,
          height: 33,
        });
        // Burns Road Dhaba counter collider
        colliders.push({
          minX: cx + 11 - 2.75,
          maxX: cx + 11 + 2.75,
          minZ: cz + 12 - 1.25,
          maxZ: cz + 12 + 1.25,
          height: 1.5,
        });
        continue;
      }

      // SPECIAL LANDMARK 3: Ustad Auto Workshop (Pay 'n' Spray) (-30, 30)
      if (bx === 1 && bz === 2) {
        const wGroup = new THREE.Group();
        wGroup.position.set(cx, 0.16, cz);

        const canopy = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(16, 1.1, 18, 1.2)), awningEmerald);
        canopy.position.y = 5.6;
        canopy.castShadow = true;
        wGroup.add(canopy);

        const trimBand = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(16.4, 0.7, 18.4, 1.2)), ajrakTileMat);
        trimBand.position.y = 5.0;
        wGroup.add(trimBand);

        const bayGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 0.08, 16)), glowingGoldMat);
        bayGlow.position.y = 0.05;
        wGroup.add(bayGlow);
        beaconLights.push(bayGlow);

        const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.72, 5.6, 16));
        for (const [px, pz] of [
          [-7, -8],
          [7, -8],
          [-7, 8],
          [7, 8],
        ]) {
          const p = new THREE.Mesh(pillarGeo, marbleMat);
          p.position.set(px, 2.8, pz);
          p.castShadow = true;
          wGroup.add(p);
          colliders.push({
            minX: cx + px - 0.8,
            maxX: cx + px + 0.8,
            minZ: cz + pz - 0.8,
            maxZ: cz + pz + 0.8,
            height: 6,
          });
        }

        const shed = new THREE.Mesh(trackGeo(createRoundedBoxGeometry(7, 4.4, 14, 0.8)), sandstoneMat);
        shed.position.set(-14, 0, 0);
        shed.castShadow = true;
        wGroup.add(shed);
        colliders.push({
          minX: cx - 17.6,
          maxX: cx - 10.4,
          minZ: cz - 7.1,
          maxZ: cz + 7.1,
          height: 5,
        });

        group.add(wGroup);
        continue;
      }

      // SPECIAL LANDMARK 4: Keamari Harbor Container Yard (90, 90)
      if (bx === 3 && bz === 3) {
        const containerPalette = [0x046a38, 0x9b222a, 0xd97706, 0x1d4ed8];
        const stacks = [
          [-10, -10, 2],
          [-10, 8, 1],
          [8, -8, 2],
          [10, 10, 1],
        ];
        stacks.forEach(([ox, oz, layers], idx) => {
          for (let l = 0; l < layers; l++) {
            const cMat = trackMat(
              new THREE.MeshStandardMaterial({
                color: containerPalette[(idx + l) % containerPalette.length],
                roughness: 0.6,
                metalness: 0.35,
              }),
            );
            const box = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 3.1, 4.2)), cMat);
            box.position.set(cx + ox, 1.7 + l * 3.15, cz + oz);
            box.castShadow = true;
            box.receiveShadow = true;
            group.add(box);
          }
          colliders.push({
            minX: cx + ox - 5.6,
            maxX: cx + ox + 5.6,
            minZ: cz + oz - 2.2,
            maxZ: cz + oz + 2.2,
            height: layers * 3.2,
          });
        });

        const craneMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.55 }),
        );
        const craneBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 1.6, 2.2)), craneMat);
        craneBeam.position.set(cx + 8, 16, cz - 14);
        group.add(craneBeam);
        const craneLeg1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 16, 1.4)), craneMat);
        craneLeg1.position.set(cx - 2, 8, cz - 14);
        group.add(craneLeg1);
        colliders.push({
          minX: cx - 2 - 0.85,
          maxX: cx - 2 + 0.85,
          minZ: cz - 14 - 0.85,
          maxZ: cz - 14 + 0.85,
          height: 16,
        });
        const craneLeg2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 16, 1.4)), craneMat);
        craneLeg2.position.set(cx + 12, 8, cz - 14);
        group.add(craneLeg2);
        colliders.push({
          minX: cx + 12 - 0.85,
          maxX: cx + 12 + 0.85,
          minZ: cz - 14 - 0.85,
          maxZ: cz - 14 + 0.85,
          height: 16,
        });
        continue;
      }

      // Standard Karachi city blocks with smooth rounded towers
      const seed = bx * 7 + bz * 13;
      const styles: Array<'sandstone' | 'modern' | 'coastal'> = ['sandstone', 'modern', 'coastal'];
      const b1H = 14 + ((seed * 5) % 24);
      const b2H = 10 + ((seed * 11) % 18);

      addCompositeBuilding(cx - 10, cz - 9, 15, 15, b1H, styles[seed % 3], seed % 2 === 0);
      addCompositeBuilding(cx + 10, cz + 9, 15, 15, b2H, styles[(seed + 1) % 3], seed % 3 === 0);
      if ((bx + bz) % 2 === 0) {
        addCompositeBuilding(cx + 10, cz - 10, 13, 12, 9 + (seed % 12), 'sandstone', true);
      }
    }
  }

  // 6. ICONIC KARACHI TEEN TALWAR (THREE SWORDS MONUMENT) at Clifton Intersection (0, 60)
  const talwarGroup = new THREE.Group();
  talwarGroup.position.set(0, 0.04, 60);

  const roundabout = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(5.2, 5.6, 0.55, 28)),
    marbleMat,
  );
  roundabout.position.y = 0.28;
  roundabout.receiveShadow = true;
  talwarGroup.add(roundabout);

  const fountainRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(4.2, 4.2, 0.62, 24)),
    lawnMat,
  );
  fountainRing.position.y = 0.32;
  talwarGroup.add(fountainRing);

  // Smooth curved white marble sword blade shape
  const swordShape = new THREE.Shape();
  swordShape.moveTo(-0.55, 0);
  swordShape.lineTo(0.55, 0);
  swordShape.quadraticCurveTo(0.7, 7, 0.35, 13.5);
  swordShape.lineTo(0, 15.8);
  swordShape.lineTo(-0.35, 13.5);
  swordShape.quadraticCurveTo(-0.7, 7, -0.55, 0);
  const swordGeo = trackGeo(
    new THREE.ExtrudeGeometry(swordShape, {
      depth: 0.4,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 3,
    }),
  );
  swordGeo.translate(0, 0, -0.2);

  for (let s = 0; s < 3; s++) {
    const angle = (s / 3) * Math.PI * 2;
    const blade = new THREE.Mesh(swordGeo, marbleMat);
    blade.position.set(Math.cos(angle) * 1.9, 0.5, Math.sin(angle) * 1.9);
    blade.rotation.y = -angle + Math.PI / 2;
    blade.castShadow = true;
    talwarGroup.add(blade);

    const band = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.3, 0.35, 0.65)), brassMat);
    band.position.set(Math.cos(angle) * 1.9, 3.6, Math.sin(angle) * 1.9);
    band.rotation.y = -angle + Math.PI / 2;
    talwarGroup.add(band);
  }
  group.add(talwarGroup);
  colliders.push({ minX: -5.4, maxX: 5.4, minZ: 54.6, maxZ: 65.4, height: 16 });

  // 7. GREEN LINE / ZU PESHAWAR BRT STATION CANOPY (-60, 0)
  const brtGroup = new THREE.Group();
  brtGroup.position.set(-60, 0.04, 0);
  const brtRoof = new THREE.Mesh(
    trackGeo(createRoundedBoxGeometry(7.2, 0.65, 22, 1.4)),
    awningEmerald,
  );
  brtRoof.position.y = 5.4;
  brtRoof.castShadow = true;
  brtGroup.add(brtRoof);
  for (const bz of [-8, 0, 8]) {
    const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 5.4, 14)), marbleMat);
    col.position.set(-3.0, 2.7, bz);
    brtGroup.add(col);
    colliders.push({
      minX: -63.0 - 0.5,
      maxX: -63.0 + 0.5,
      minZ: bz - 0.5,
      maxZ: bz + 0.5,
      height: 5.5,
    });
  }
  group.add(brtGroup);

  // 7b. ICONIC PESHAWAR BAB-E-KHYBER GATEWAY ARCH spanning northwest road (-90, -60)
  const khyberGroup = new THREE.Group();
  khyberGroup.position.set(-90, 0.04, -60);
  const khyberStoneMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc29e70, roughness: 0.74, metalness: 0.06 }),
  );
  for (const px of [-8.8, 8.8]) {
    const tower = new THREE.Mesh(
      trackGeo(createRoundedBoxGeometry(3.2, 11.5, 4.2, 0.6)),
      khyberStoneMat,
    );
    tower.position.set(px, 0, 0);
    tower.castShadow = true;
    khyberGroup.add(tower);
    colliders.push({
      minX: -90 + px - 1.7,
      maxX: -90 + px + 1.7,
      minZ: -60 - 2.2,
      maxZ: -60 + 2.2,
      height: 11.5,
    });
  }
  const archSpan = new THREE.Mesh(
    trackGeo(createRoundedBoxGeometry(19.4, 3.1, 3.8, 0.6)),
    khyberStoneMat,
  );
  archSpan.position.set(0, 8.2, 0);
  archSpan.castShadow = true;
  khyberGroup.add(archSpan);
  const khyberTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(19.6, 0.55, 4.0)), brassMat);
  khyberTrim.position.set(0, 11.4, 0);
  khyberGroup.add(khyberTrim);
  group.add(khyberGroup);

  // 8. Shahrah-e-Faisal Overhead Pakistani Highway Gantries
  const gantryMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.65 }),
  );
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.highwaySign, roughness: 0.35, metalness: 0.1 }),
  );
  const addHighwayGantry = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const postL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9, 12)), gantryMat);
    postL.position.set(-8.5, 4.5, 0);
    g.add(postL);
    const postR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9, 12)), gantryMat);
    postR.position.set(8.5, 4.5, 0);
    g.add(postR);
    const cross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.8, 0.5, 0.5)), gantryMat);
    cross.position.set(0, 8.6, 0);
    g.add(cross);
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 2.8, 0.3)), signMat);
    board.position.set(0, 8.2, 0);
    g.add(board);
    group.add(g);

    // Solid colliders for left & right overhead gantry steel posts
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    for (const lx of [-8.5, 8.5]) {
      const wx = x + lx * cosR;
      const wz = z - lx * sinR;
      colliders.push({
        minX: wx - 0.5,
        maxX: wx + 0.5,
        minZ: wz - 0.5,
        maxZ: wz + 0.5,
        height: 9,
      });
    }
  };
  addHighwayGantry(0, 32, 0);
  addHighwayGantry(0, -32, Math.PI);
  addHighwayGantry(32, 0, Math.PI / 2);

  // 9. Clifton Seaview Waterfront Promenade, Pier & Stunt Jump Ramp
  const pierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.82, metalness: 0.05 }),
  );
  const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 0.45, 36)), pierMat);
  pier.position.set(60, 0.28, 152);
  pier.receiveShadow = true;
  group.add(pier);

  const stuntRamp: StuntRamp = {
    x: 0,
    z: 129,
    width: 9,
    length: 12,
    maxHeight: 2.8,
    dirZ: 1,
  };
  const rampShape = new THREE.Shape();
  rampShape.moveTo(0, 0);
  rampShape.lineTo(stuntRamp.length, 0);
  rampShape.lineTo(stuntRamp.length, stuntRamp.maxHeight);
  rampShape.closePath();
  const rampGeo = trackGeo(
    new THREE.ExtrudeGeometry(rampShape, { depth: stuntRamp.width, bevelEnabled: false }),
  );
  rampGeo.center();
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.ajrak, roughness: 0.6, metalness: 0.1 }),
  );
  const rampMesh = new THREE.Mesh(rampGeo, rampMat);
  rampMesh.rotation.y = -Math.PI / 2;
  rampMesh.position.set(stuntRamp.x, stuntRamp.maxHeight / 2, stuntRamp.z);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // 10. InstancedMesh Smooth Palm Trees
  const palmPositions: Array<[number, number]> = [];
  for (let x = -132; x <= 132; x += 18) {
    if (Math.abs(x) < 10) continue;
    palmPositions.push([x, 134]);
    palmPositions.push([x, -134]);
  }
  for (let z = -110; z <= 110; z += 24) {
    palmPositions.push([135, z]);
    palmPositions.push([-135, z]);
  }
  palmPositions.push([-44, -44], [-16, -44], [-44, -16], [-16, -16]);

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.42, 7.5, 10));
  trunkGeo.translate(0, 3.75, 0);
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5b3e, roughness: 0.88, metalness: 0.0 }),
  );
  const crownGeo = trackGeo(new THREE.ConeGeometry(3.2, 2.3, 12));
  crownGeo.translate(0, 7.6, 0);
  const crownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.75, metalness: 0.02 }),
  );

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);
  trunkInst.castShadow = true;
  crownInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  palmPositions.forEach(([px, pz], i) => {
    const scale = 0.85 + ((i * 37) % 30) / 100;
    dummy.position.set(px, 0.02, pz);
    dummy.rotation.set(0.05 * Math.sin(i), i * 1.1, 0.04 * Math.cos(i));
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    crownInst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.36 + ((i % 5) - 2) * 0.015, 0.52, 0.34 + (i % 3) * 0.04);
    crownInst.setColorAt(i, tint);

    colliders.push({
      minX: px - 0.45,
      maxX: px + 0.45,
      minZ: pz - 0.45,
      maxZ: pz + 0.45,
      height: 7.5,
    });
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, crownInst);

  // 11. Streetlamps along Shahrah-e-Faisal
  const lampPositions: Array<[number, number]> = [];
  for (let p = -110; p <= 110; p += 28) {
    if (ROAD_COORDS.some((r) => Math.abs(r - p) < 10)) continue;
    lampPositions.push([-8.5, p], [8.5, p], [p, -8.5], [p, 8.5]);
  }
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 8));
  poleGeo.translate(0, 3.1, 0);
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }),
  );
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.25, 0.45));
  bulbGeo.translate(0, 6.2, 0);
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
  lampPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0.05, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    bulbInst.setMatrixAt(i, dummy.matrix);
    colliders.push({
      minX: lx - 0.28,
      maxX: lx + 0.28,
      minZ: lz - 0.28,
      maxZ: lz + 0.28,
      height: 6.2,
    });
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  group.add(poleInst, bulbInst);

  // 12. SYNCHRONIZED KARACHI 3D TRAFFIC SIGNAL GANTRIES, STOP LINES & ZEBRA CROSSWALKS
  type LampMaterialTrio = {
    red: THREE.MeshStandardMaterial;
    amber: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
  };

  const makeLampTrio = (): LampMaterialTrio => ({
    red: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b0a0a,
        emissive: 0xff1e2d,
        emissiveIntensity: 0.08,
        roughness: 0.22,
        metalness: 0.1,
      }),
    ),
    amber: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b2608,
        emissive: 0xffb703,
        emissiveIntensity: 0.08,
        roughness: 0.22,
        metalness: 0.1,
      }),
    ),
    green: trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x07331e,
        emissive: 0x10e87a,
        emissiveIntensity: 0.08,
        roughness: 0.22,
        metalness: 0.1,
      }),
    ),
  });

  // Group signal materials by synchronized phase offset (0s vs 4s green wave)
  const signalPhaseMats = new Map<number, { ns: LampMaterialTrio; ew: LampMaterialTrio }>();
  for (const inter of KARACHI_SIGNAL_INTERSECTIONS) {
    if (!signalPhaseMats.has(inter.phaseOffset)) {
      signalPhaseMats.set(inter.phaseOffset, {
        ns: makeLampTrio(),
        ew: makeLampTrio(),
      });
    }
  }

  const signalBaseMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.05 }),
  );
  const signalCollarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.18 }),
  );
  const signalMastMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.78 }),
  );
  const signalBoxMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.62, metalness: 0.25 }),
  );
  const stopLineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );

  // Shared geometries for all 32 composite traffic signal gantries
  const sigBaseGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.52, 0.55, 8));
  const sigCollarGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.27, 1.35, 10));
  const sigMastGeo = trackGeo(new THREE.CylinderGeometry(0.15, 0.2, 6.4, 10));
  const sigArmGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 5.2, 10));
  const sigHeadGeo = trackGeo(new THREE.BoxGeometry(0.68, 1.88, 0.54));
  const sigVisorGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.34));
  const sigLensGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 16));
  const sigTopBeaconGeo = trackGeo(new THREE.BoxGeometry(0.72, 0.14, 0.58));
  const stopBarGeo = trackGeo(new THREE.PlaneGeometry(13.2, 0.72));
  const zebraStripeGeo = trackGeo(new THREE.PlaneGeometry(1.15, 2.35));

  const addSignalGantry = (
    px: number,
    pz: number,
    rotY: number,
    lamps: LampMaterialTrio,
  ) => {
    const g = new THREE.Group();
    g.position.set(px, 0.04, pz);
    g.rotation.y = rotY;

    // 1. Concrete octagonal plinth
    const base = new THREE.Mesh(sigBaseGeo, signalBaseMat);
    base.position.y = 0.275;
    base.castShadow = true;
    g.add(base);

    // 2. Karachi high-visibility yellow safety collar
    const collar = new THREE.Mesh(sigCollarGeo, signalCollarMat);
    collar.position.y = 1.22;
    g.add(collar);

    // 3. Galvanized steel mast
    const mast = new THREE.Mesh(sigMastGeo, signalMastMat);
    mast.position.y = 3.2;
    mast.castShadow = true;
    g.add(mast);

    // 4. Cantilever boom arm extending over the oncoming traffic lane (+X local)
    const arm = new THREE.Mesh(sigArmGeo, signalMastMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(2.55, 6.18, 0);
    g.add(arm);

    // 5. Overhead signal head housing (faces +Z local toward oncoming traffic)
    const buildHead = (hx: number, hy: number, hz: number, scale = 1.0) => {
      const hGroup = new THREE.Group();
      hGroup.position.set(hx, hy, hz);
      hGroup.scale.setScalar(scale);

      const box = new THREE.Mesh(sigHeadGeo, signalBoxMat);
      hGroup.add(box);

      const lensSpecs: Array<{ y: number; mat: THREE.MeshStandardMaterial }> = [
        { y: 0.54, mat: lamps.red },
        { y: 0.0, mat: lamps.amber },
        { y: -0.54, mat: lamps.green },
      ];

      for (const spec of lensSpecs) {
        // Front-facing LED lens (+Z)
        const lensFront = new THREE.Mesh(sigLensGeo, spec.mat);
        lensFront.rotation.x = Math.PI / 2;
        lensFront.position.set(0, spec.y, 0.25);
        hGroup.add(lensFront);

        // Sun-visor hood above each lens
        const visor = new THREE.Mesh(sigVisorGeo, signalBoxMat);
        visor.position.set(0, spec.y + 0.22, 0.34);
        hGroup.add(visor);
      }

      // Top-down visibility bar on top of the housing (lights up Red when active)
      const topRed = new THREE.Mesh(sigTopBeaconGeo, lamps.red);
      topRed.position.set(0, 0.98, 0);
      hGroup.add(topRed);

      return hGroup;
    };

    // Primary overhead signal head hanging over the lane + secondary eye-level pole signal head
    g.add(buildHead(3.9, 5.55, 0, 1.0));
    g.add(buildHead(0.0, 3.65, 0.28, 0.72));

    group.add(g);
    colliders.push({
      minX: px - 0.55,
      maxX: px + 0.55,
      minZ: pz - 0.55,
      maxZ: pz + 0.55,
      height: 6.4,
    });
  };

  for (const inter of KARACHI_SIGNAL_INTERSECTIONS) {
    const matPair = signalPhaseMats.get(inter.phaseOffset)!;
    const { x: ix, z: iz } = inter;

    // 4 Corner cantilever gantries facing each oncoming lane clearly:
    // Northbound traffic (heading -Z, approaching from z > iz) sees far-left pole at (ix - 8.3, iz - 8.3)
    addSignalGantry(ix - 8.3, iz - 8.3, 0, matPair.ns);
    // Southbound traffic (heading +Z, approaching from z < iz) sees far-left pole at (ix + 8.3, iz + 8.3)
    addSignalGantry(ix + 8.3, iz + 8.3, Math.PI, matPair.ns);
    // Eastbound traffic (heading +X, approaching from x < ix) sees far-left pole at (ix + 8.3, iz - 8.3)
    addSignalGantry(ix + 8.3, iz - 8.3, -Math.PI / 2, matPair.ew);
    // Westbound traffic (heading -X, approaching from x > ix) sees far-left pole at (ix - 8.3, iz + 8.3)
    addSignalGantry(ix - 8.3, iz + 8.3, Math.PI / 2, matPair.ew);

    // Crisp White Painted Stop Lines & Zebra Crosswalks on all 4 approaches
    const approaches: Array<{ sx: number; sz: number; rotZ: number; zx: number; zz: number }> = [
      { sx: ix, sz: iz + 10.2, rotZ: 0, zx: ix, zz: iz + 8.2 },
      { sx: ix, sz: iz - 10.2, rotZ: 0, zx: ix, zz: iz - 8.2 },
      { sx: ix + 10.2, sz: iz, rotZ: Math.PI / 2, zx: ix + 8.2, zz: iz },
      { sx: ix - 10.2, sz: iz, rotZ: Math.PI / 2, zx: ix - 8.2, zz: iz },
    ];

    for (const ap of approaches) {
      const bar = new THREE.Mesh(stopBarGeo, stopLineMat);
      bar.rotation.x = -Math.PI / 2;
      bar.rotation.z = ap.rotZ;
      bar.position.set(ap.sx, 0.044, ap.sz);
      group.add(bar);

      for (let s = -2; s <= 2; s++) {
        const stripe = new THREE.Mesh(zebraStripeGeo, stopLineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.rotation.z = ap.rotZ;
        const offset = s * 2.35;
        stripe.position.set(
          ap.zx + (ap.rotZ === 0 ? offset : 0),
          0.043,
          ap.zz + (ap.rotZ === 0 ? 0 : offset),
        );
        group.add(stripe);
      }
    }
  }

  const applyTrioColor = (trio: LampMaterialTrio, active: SignalColor) => {
    const isRed = active === 'red';
    const isAmber = active === 'amber';
    const isGreen = active === 'green';

    trio.red.emissiveIntensity = isRed ? 3.8 : 0.06;
    trio.red.color.setHex(isRed ? 0xff4d5a : 0x2a080a);

    trio.amber.emissiveIntensity = isAmber ? 3.6 : 0.06;
    trio.amber.color.setHex(isAmber ? 0xfcd34d : 0x2b1d06);

    trio.green.emissiveIntensity = isGreen ? 3.8 : 0.06;
    trio.green.color.setHex(isGreen ? 0x34d399 : 0x062417);
  };

  const updateTrafficSignals = (states: IntersectionLightState[]) => {
    for (let i = 0; i < states.length; i++) {
      const def = KARACHI_SIGNAL_INTERSECTIONS[i];
      if (!def) continue;
      const matPair = signalPhaseMats.get(def.phaseOffset);
      if (!matPair) continue;
      applyTrioColor(matPair.ns, states[i].ns);
      applyTrioColor(matPair.ew, states[i].ew);
    }
  };

  return {
    group,
    colliders,
    roadCoords: ROAD_COORDS,
    workshopPos,
    stuntRamp,
    oceanMesh,
    beaconLights,
    updateTrafficSignals,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
