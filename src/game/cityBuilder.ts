import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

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
  dirZ: number; // +1 ramps toward +Z
}

export interface CityBuildResult {
  group: THREE.Group;
  colliders: BoxCollider[];
  roadCoords: number[];
  workshopPos: THREE.Vector3;
  stuntRamp: StuntRamp;
  oceanMesh: THREE.Mesh;
  beaconLights: THREE.Mesh[];
  dispose: () => void;
}

export const ROAD_COORDS = [-120, -60, 0, 60, 120];
export const ROAD_WIDTH = 14;
export const WORLD_PLAY_LIMIT = 152;

export function getDistrictName(x: number, z: number): string {
  if (z > 122) return 'Clifton Seaview Beach';
  if (x > 75 && z > 45) return 'Keamari Harbor & Docks';
  if (x < -5 && z < -5 && x > -58 && z > -58) return 'Mazar Monument Park';
  if (x > 2 && z < -2 && x < 60 && z > -60) return 'Saddar Empress Bazaar';
  if (x < 0 && z > 0 && x > -60 && z < 60) return 'Ustad Auto Quarter';
  if (Math.abs(x) < 16 || Math.abs(z) < 16) return 'Shahrah-e-Faisal';
  if (x > 60) return 'Defence Phase 8';
  return 'Karachi Metro Grid';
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

  // 1. Vast Arabian Sea ocean extending far to the horizon (no rectangular box void!)
  const oceanGeo = trackGeo(new THREE.PlaneGeometry(1600, 1600, 32, 32));
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e6b7c,
      roughness: 0.22,
      metalness: 0.35,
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
    new THREE.MeshStandardMaterial({
      color: 0xd9bc8c,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const beachBase = new THREE.Mesh(beachGeo, beachMat);
  beachBase.position.set(-18, -0.26, -18);
  beachBase.receiveShadow = true;
  group.add(beachBase);

  // Elevated concrete city island deck (y = 0)
  const deckGeo = trackGeo(new THREE.BoxGeometry(282, 0.24, 282));
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3f4a,
      roughness: 0.88,
      metalness: 0.04,
    }),
  );
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, -0.12, 0);
  deck.receiveShadow = true;
  group.add(deck);

  // Distant Sindhi desert hills / Kirthar foothills in the far NW horizon
  const hillMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa68966,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );
  const hillSpecs = [
    [-250, -230, 85, 36],
    [-120, -265, 95, 42],
    [40, -270, 90, 32],
    [-275, -90, 80, 30],
    [-270, 60, 75, 24],
  ];
  for (const [hx, hz, radius, height] of hillSpecs) {
    const hillGeo = trackGeo(new THREE.ConeGeometry(radius, height, 7));
    const hill = new THREE.Mesh(hillGeo, hillMat);
    hill.position.set(hx, height / 2 - 1, hz);
    hill.rotation.y = hx * 0.03;
    group.add(hill);
  }

  // 3. Paved asphalt avenues (y = 0.025 to eliminate Z-fighting)
  const roadMatNS = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.road.clone(),
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  roadMatNS.map!.wrapS = THREE.RepeatWrapping;
  roadMatNS.map!.wrapT = THREE.RepeatWrapping;
  roadMatNS.map!.repeat.set(1, 20);
  roadMatNS.map!.colorSpace = THREE.SRGBColorSpace;

  const roadMatEW = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.road.clone(),
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  roadMatEW.map!.wrapS = THREE.RepeatWrapping;
  roadMatEW.map!.wrapT = THREE.RepeatWrapping;
  roadMatEW.map!.repeat.set(1, 20);
  roadMatEW.map!.colorSpace = THREE.SRGBColorSpace;

  const roadStripGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH, 272));
  const interGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH + 0.4, ROAD_WIDTH + 0.4));
  const interMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262932,
      roughness: 0.85,
      metalness: 0.04,
    }),
  );

  for (const coord of ROAD_COORDS) {
    // North-South avenue
    const ns = new THREE.Mesh(roadStripGeo, roadMatNS);
    ns.rotation.x = -Math.PI / 2;
    ns.position.set(coord, 0.025, 0);
    ns.receiveShadow = true;
    group.add(ns);

    // East-West avenue
    const ew = new THREE.Mesh(roadStripGeo, roadMatEW);
    ew.rotation.x = -Math.PI / 2;
    ew.rotation.z = Math.PI / 2;
    ew.position.set(0, 0.022, coord);
    ew.receiveShadow = true;
    group.add(ew);
  }

  // Intersections (y = 0.032)
  for (const rx of ROAD_COORDS) {
    for (const rz of ROAD_COORDS) {
      const box = new THREE.Mesh(interGeo, interMat);
      box.rotation.x = -Math.PI / 2;
      box.position.set(rx, 0.032, rz);
      box.receiveShadow = true;
      group.add(box);
    }
  }

  // 4. Shared materials for blocks & landmarks
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xbcb6aa, roughness: 0.88, metalness: 0.02 }),
  );
  const ajrakTileMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.ajrak,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );
  const sandstoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sandstoneFacade,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const modernMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.modernFacade,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  const coastalMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.coastalFacade,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const roofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.85, metalness: 0.15 }),
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.32, metalness: 0.08 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.28, metalness: 0.85 }),
  );
  const lawnMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9, metalness: 0.0 }),
  );
  const awningCrimson = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9b222a, roughness: 0.75, metalness: 0.05 }),
  );
  const awningEmerald = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x046a38, roughness: 0.72, metalness: 0.05 }),
  );
  const glowingGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    }),
  );

  // Helper to add a composite multi-part building with roof details & collider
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

    // Ground floor plinth
    const plinth = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.6, 2.4, d + 0.6)),
      style === 'modern' ? roofMat : sandstoneMat,
    );
    plinth.position.y = 1.2;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    bGroup.add(plinth);

    // Main shaft
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), facadeMat);
    body.position.y = h / 2 + 1.2;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    // Parapet crown
    const crown = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.5, 0.8, d + 0.5)),
      roofMat,
    );
    crown.position.y = h + 1.5;
    bGroup.add(crown);

    // Rooftop mechanical / water tank unit (classic Karachi rooftop silhouette)
    const unit = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w * 0.35, 2.1, d * 0.35)),
      roofMat,
    );
    unit.position.set(w * 0.14, h + 2.8, -d * 0.12);
    bGroup.add(unit);

    // Optional Ajrak bazaar awning around base
    if (hasAjrakAwning) {
      const awning = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w + 2.4, 0.35, d + 2.4)),
        ajrakTileMat,
      );
      awning.position.y = 3.1;
      bGroup.add(awning);
    }

    group.add(bGroup);
    colliders.push({
      minX: cx - w / 2 - 0.35,
      maxX: cx + w / 2 + 0.35,
      minZ: cz - d / 2 - 0.35,
      maxZ: cz + d / 2 + 0.35,
      height: h + 2,
    });
  };

  // 5. Build all 16 city blocks (4x4 interior grid between ROAD_COORDS)
  const blockCenters = [-90, -30, 30, 90];
  const sidewalkGeo = trackGeo(new THREE.BoxGeometry(44, 0.14, 44));
  const workshopPos = new THREE.Vector3(-30, 0, 30);

  for (let bx = 0; bx < 4; bx++) {
    for (let bz = 0; bz < 4; bz++) {
      const cx = blockCenters[bx];
      const cz = blockCenters[bz];

      // Raised sidewalk pad for every block (except open harbor bay)
      const pad = new THREE.Mesh(sidewalkGeo, sidewalkMat);
      pad.position.set(cx, 0.07, cz);
      pad.receiveShadow = true;
      group.add(pad);

      // SPECIAL LANDMARK 1: Mazar Monument Park (-30, -30)
      if (bx === 1 && bz === 1) {
        const lawn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(40, 0.16, 40)), lawnMat);
        lawn.position.set(cx, 0.1, cz);
        lawn.receiveShadow = true;
        group.add(lawn);

        // Ajrak ceremonial walkway
        const walkway = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(7, 0.19, 40)),
          ajrakTileMat,
        );
        walkway.position.set(cx, 0.11, cz);
        group.add(walkway);

        // White marble tiered plinth
        const mazarGroup = new THREE.Group();
        mazarGroup.position.set(cx, 0.14, cz);

        const base1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 1.4, 20)), marbleMat);
        base1.position.y = 0.7;
        base1.castShadow = true;
        base1.receiveShadow = true;
        mazarGroup.add(base1);

        const chamber = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.5, 8.2, 13.5)), marbleMat);
        chamber.position.y = 5.5;
        chamber.castShadow = true;
        mazarGroup.add(chamber);

        // Dark recessed Moorish entrance arch panels
        const archMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.2 }),
        );
        const archNS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 5.8, 13.7)), archMat);
        archNS.position.y = 4.5;
        mazarGroup.add(archNS);
        const archEW = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(13.7, 5.8, 4.4)), archMat);
        archEW.position.y = 4.5;
        mazarGroup.add(archEW);

        // Iconic white dome (Sphere half) + brass spire finial
        const dome = new THREE.Mesh(
          trackGeo(new THREE.SphereGeometry(6.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
          marbleMat,
        );
        dome.position.y = 9.4;
        dome.castShadow = true;
        mazarGroup.add(dome);

        const finial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.35, 3.2, 8)), brassMat);
        finial.position.y = 16.6;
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

      // SPECIAL LANDMARK 2: Saddar Empress Clock Tower & Chai Dhaba (30, -30)
      if (bx === 2 && bz === 1) {
        const plaza = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(40, 0.16, 40)), ajrakTileMat);
        plaza.position.set(cx, 0.1, cz);
        plaza.receiveShadow = true;
        group.add(plaza);

        const towerGroup = new THREE.Group();
        towerGroup.position.set(cx, 0.14, cz);

        const baseHall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(18, 6, 12)), sandstoneMat);
        baseHall.position.y = 3;
        baseHall.castShadow = true;
        towerGroup.add(baseHall);

        const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 22, 6.8)), sandstoneMat);
        shaft.position.y = 14;
        shaft.castShadow = true;
        towerGroup.add(shaft);

        // Glowing clock dials on 4 sides
        const clockDial = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(7.2, 3.6, 3.6)),
          glowingGoldMat,
        );
        clockDial.position.y = 21.5;
        towerGroup.add(clockDial);
        const clockDial2 = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(3.6, 3.6, 7.2)),
          glowingGoldMat,
        );
        clockDial2.position.y = 21.5;
        towerGroup.add(clockDial2);

        const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.8, 8.5, 4)), awningCrimson);
        spire.position.y = 29.2;
        spire.rotation.y = Math.PI / 4;
        towerGroup.add(spire);

        // Chai Dhaba canopy stall in front corner
        const dhabaRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9, 0.4, 6)), awningEmerald);
        dhabaRoof.position.set(11, 3.4, 12);
        towerGroup.add(dhabaRoof);
        const dhabaCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5, 1.2, 2)), ajrakTileMat);
        dhabaCounter.position.set(11, 0.7, 12);
        towerGroup.add(dhabaCounter);

        group.add(towerGroup);
        colliders.push({
          minX: cx - 9,
          maxX: cx + 9,
          minZ: cz - 6,
          maxZ: cz + 6,
          height: 33,
        });
        continue;
      }

      // SPECIAL LANDMARK 3: Ustad Auto Workshop (Pay 'n' Spray) (-30, 30)
      if (bx === 1 && bz === 2) {
        const wGroup = new THREE.Group();
        wGroup.position.set(cx, 0.14, cz);

        // Drive-through roof canopy supported by 4 corner pillars (car drives straight through center!)
        const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16, 1.2, 18)), awningEmerald);
        canopy.position.y = 6.2;
        canopy.castShadow = true;
        wGroup.add(canopy);

        // Ajrak trim band
        const trimBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(16.4, 0.8, 18.4)), ajrakTileMat);
        trimBand.position.y = 5.4;
        wGroup.add(trimBand);

        // Glowing golden service bay floor strip
        const bayGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8, 0.08, 16)), glowingGoldMat);
        bayGlow.position.y = 0.05;
        wGroup.add(bayGlow);
        beaconLights.push(bayGlow);

        const pillarGeo = trackGeo(new THREE.BoxGeometry(1.4, 6, 1.4));
        const pillarOffsets = [
          [-7, -8],
          [7, -8],
          [-7, 8],
          [7, 8],
        ];
        for (const [px, pz] of pillarOffsets) {
          const p = new THREE.Mesh(pillarGeo, marbleMat);
          p.position.set(px, 3, pz);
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

        // Side workshop office shed
        const shed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7, 4.5, 14)), sandstoneMat);
        shed.position.set(-14, 2.25, 0);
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
                roughness: 0.65,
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

        // Harbor crane gantry silhouette
        const craneMat = trackMat(
          new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5, metalness: 0.5 }),
        );
        const craneBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(30, 1.6, 2.2)), craneMat);
        craneBeam.position.set(cx + 8, 16, cz - 14);
        group.add(craneBeam);
        const craneLeg1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 16, 1.4)), craneMat);
        craneLeg1.position.set(cx - 2, 8, cz - 14);
        group.add(craneLeg1);
        const craneLeg2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 16, 1.4)), craneMat);
        craneLeg2.position.set(cx + 12, 8, cz - 14);
        group.add(craneLeg2);
        continue;
      }

      // Standard Karachi city blocks: 2-3 varied composite buildings per block
      const seed = bx * 7 + bz * 13;
      const styles: Array<'sandstone' | 'modern' | 'coastal'> = ['sandstone', 'modern', 'coastal'];
      const b1H = 14 + ((seed * 5) % 24);
      const b2H = 10 + ((seed * 11) % 18);

      addCompositeBuilding(
        cx - 10,
        cz - 9,
        15,
        15,
        b1H,
        styles[seed % 3],
        (seed % 2) === 0,
      );
      addCompositeBuilding(
        cx + 10,
        cz + 9,
        15,
        15,
        b2H,
        styles[(seed + 1) % 3],
        (seed % 3) === 0,
      );
      if ((bx + bz) % 2 === 0) {
        addCompositeBuilding(
          cx + 10,
          cz - 10,
          13,
          12,
          9 + (seed % 12),
          'sandstone',
          true,
        );
      }
    }
  }

  // 6. Shahrah-e-Faisal Overhead Pakistani Highway Gantries
  const gantryMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.6 }),
  );
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.highwaySign,
      roughness: 0.4,
      metalness: 0.1,
    }),
  );
  const addHighwayGantry = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const postL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9, 8)), gantryMat);
    postL.position.set(-8.5, 4.5, 0);
    g.add(postL);
    const postR = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9, 8)), gantryMat);
    postR.position.set(8.5, 4.5, 0);
    g.add(postR);
    const cross = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(17.8, 0.5, 0.5)), gantryMat);
    cross.position.set(0, 8.6, 0);
    g.add(cross);
    const board = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(12.5, 2.8, 0.3)), signMat);
    board.position.set(0, 8.2, 0);
    g.add(board);
    group.add(g);
  };
  addHighwayGantry(0, 32, 0);
  addHighwayGantry(0, -32, Math.PI);
  addHighwayGantry(32, 0, Math.PI / 2);

  // 7. Clifton Seaview Waterfront Promenade, Pier & Stunt Jump Ramp
  const pierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.85, metalness: 0.05 }),
  );
  const pier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 0.45, 36)), pierMat);
  pier.position.set(60, 0.28, 152);
  pier.receiveShadow = true;
  group.add(pier);

  // Beachfront Stunt Ramp at Clifton Seaview (x = 0, z = 128)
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
    new THREE.ExtrudeGeometry(rampShape, {
      depth: stuntRamp.width,
      bevelEnabled: false,
    }),
  );
  rampGeo.center();
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.ajrak,
      roughness: 0.6,
      metalness: 0.1,
    }),
  );
  const rampMesh = new THREE.Mesh(rampGeo, rampMat);
  rampMesh.rotation.y = -Math.PI / 2;
  rampMesh.position.set(stuntRamp.x, stuntRamp.maxHeight / 2, stuntRamp.z);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  group.add(rampMesh);

  // 8. InstancedMesh Palm Trees lining Clifton Seaview & avenues (scale ±15% + color tint)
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
  // Extra palms in Mazar Park
  palmPositions.push([-44, -44], [-16, -44], [-44, -16], [-16, -16]);

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.42, 7.5, 7));
  trunkGeo.translate(0, 3.75, 0);
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5b3e, roughness: 0.9, metalness: 0.0 }),
  );
  const crownGeo = trackGeo(new THREE.ConeGeometry(3.1, 2.2, 7));
  crownGeo.translate(0, 7.6, 0);
  const crownMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.78, metalness: 0.02 }),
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
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  group.add(trunkInst, crownInst);

  // 9. Streetlamps along Shahrah-e-Faisal (InstancedMesh)
  const lampPositions: Array<[number, number]> = [];
  for (let p = -110; p <= 110; p += 28) {
    if (ROAD_COORDS.some((r) => Math.abs(r - p) < 10)) continue;
    lampPositions.push([-8.5, p], [8.5, p], [p, -8.5], [p, 8.5]);
  }
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6));
  poleGeo.translate(0, 3.1, 0);
  const poleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 }),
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
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  group.add(poleInst, bulbInst);

  return {
    group,
    colliders,
    roadCoords: ROAD_COORDS,
    workshopPos,
    stuntRamp,
    oceanMesh,
    beaconLights,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
